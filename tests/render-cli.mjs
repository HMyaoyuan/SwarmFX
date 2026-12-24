// End-to-end PNG and MCP test. Run under test:gpu because it needs a real adapter.
import fs from 'node:fs'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
import {models} from './fixtures.mjs'
import {encoderPath} from '../src/video-node.js'
const tool=resolve(process.env.SWARMFX_TEST_CLI||'cli.mjs')
const cwd=fs.mkdtempSync(join(tmpdir(),'swarmfx-render-')),file='preview.swarmfx.json'
function run(args,input='',success=true){
 const r=spawnSync(process.execPath,[tool,...args],{input,encoding:'utf8',windowsHide:true,cwd,timeout:90000,maxBuffer:24*1024*1024})
 assert.equal(r.status,success?0:1,(r.stderr||r.error?.message||'').slice(-700))
 if(!success)return r.stderr
 const results=r.stdout.trim().split('\n').map(line=>JSON.parse(line))
 return args[0]==='mcp'?results:results[0]
}
async function verifyImage(bytes,w,h){
 assert.equal(bytes.subarray(1,4).toString(),'PNG')
 const img=await loadImage(bytes)
 assert.equal(img.width,w);assert.equal(img.height,h)
 const ctx=createCanvas(w,h).getContext('2d');ctx.drawImage(img,0,0)
 const data=ctx.getImageData(0,0,w,h).data
 assert.ok(new Set(new Uint32Array(data.buffer)).size>50,'blank PNG')
}
try{
 const tide='tide.swarmfx.json',init=run(['init',tide,'--preset','layered'])
 const original=fs.readFileSync(join(cwd,tide)),stack=run(['stack',tide,'--emitter','em1'])
 assert.equal(init.emitters.length,1)
 assert.equal(stack.hosts[0].layers.length,6)
 assert.equal(stack.review.sharedCurveUsers['User.Energy.Curve'].length,3)
 const stackRPC={jsonrpc:'2.0',id:1,method:'tools/call',params:{name:'swarmfx_stack',arguments:{emitter:'em1'}}}
 const renderRPC={jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'swarmfx_render',arguments:{revision:init.revision,compare:'em1/grain',around:108,width:256,height:144}}}
 const reports=run(['mcp',tide],[stackRPC,renderRPC].map(x=>JSON.stringify(x)).join('\n')+'\n')
 assert.deepEqual(JSON.parse(reports[0].result.content[0].text),stack)
 await verifyImage(Buffer.from(reports[1].result.content.find(c=>c.type==='image').data,'base64'),512,840)
 const pair=run(['render',tide,'--compare','em1/light','--around','108','--out','pair.png','--width','320','--height','180'])
 await verifyImage(fs.readFileSync(join(cwd,'pair.png')),640,1020)
 assert.deepEqual(pair.samples.map(s=>s.frame),[106,107,108,109,110])
 assert.ok(pair.samples[2].meanRgbDifference>pair.samples[1].meanRgbDifference)
 assert.ok(pair.samples[2].meanRgbDifference>pair.samples[3].meanRgbDifference)
 assert.match(run(['render',tide,'--compare','em1/missing','--frame','108','--out','bad.png'],'',false),/Unknown module/)
 assert.deepEqual(fs.readFileSync(join(cwd,tide)),original)
 console.log('Verified single emitter, CLI/MCP stack, 5-frame A/B, keyed peak and read-only project.')
 const start=run(['init',file,'--preset','production'])
 fs.writeFileSync(join(cwd,'model.glb'),models.glb)
 const asset=run(['import',file,'--file','model.glb','--id','mesh','--revision',start.revision])
 const actions=[{op:'actor',kind:'model',id:'sample',values:{asset:'mesh',x:-100,z:175}},{op:'vfx',target:'material',key:'BlueFire',actor:'fx'},{op:'vfx',target:'sprite',emitter:'em1',key:'spark_03'}]
 const edit=run(['apply',file,'--json',JSON.stringify(actions),'--revision',asset.revision])
 const before=fs.readFileSync(join(cwd,file))
 const preview=run(['render',file,'--time','0.5,3.3,5.9','--width','353','--height','201','--output','sequence.png'])
 assert.deepEqual(preview.samples.map(s=>s.camera),['cine','close','cine'])
 assert.ok(preview.samples.every(s=>s.actorOrigins.some(a=>a.id==='sample')&&s.meanLuma>0))
 assert.equal(preview.revision,edit.revision)
 await verifyImage(fs.readFileSync(preview.file),353*3,201+24)
 assert.match(run(['render',file,'--time','55','--out','oops.png'],'',false),/duration/)
 assert.ok(!fs.existsSync(join(cwd,'oops.png')))
 const calls=[{times:[3.3],camera:'cine',width:354,height:199},{frames:[30],view:'particles',width:322,height:180},{times:[1],revision:'stale'},{times:[1],out:'forbidden.png'}]
 const input=calls.map((a,id)=>JSON.stringify({jsonrpc:'2.0',id,method:'tools/call',params:{name:'swarmfx_render',arguments:a}})).join('\n')+'\n'
 const result=run(['mcp',file],input)
 for(let i=0;i<2;i++){
  const {content,isError}=result[i].result
  assert.ok(!isError,content[0].text)
  const report=JSON.parse(content[0].text)
  assert.equal(report.samples[0].camera,i?null:'cine')
  if(i)assert.equal(report.samples[0].time,.5)
  assert.equal(content[1].mimeType,'image/png')
  await verifyImage(Buffer.from(content[1].data,'base64'),calls[i].width,calls[i].height)
 }
 assert.equal(result[2].result.isError,true)
 assert.equal(result[3].error.code,-32602)
 assert.ok(!fs.existsSync(join(cwd,'forbidden.png')))
 const inspect=run(['inspect',file,'--time','1','--emitter','em1','--particles','--performance','--samples','2'])
 assert.equal(inspect.frame,60);assert.equal(inspect.particles.emitters.length,1)
 assert.ok(inspect.particles.alive>0&&inspect.particles.alive<=inspect.particles.slots)
 assert.ok(inspect.particles.emitters[0].samples.length===2&&inspect.performance.simulateAndDrawMs>=0)
 if(inspect.performance.gpu){
  assert.ok(inspect.performance.gpu.particleDrawMs>=0&&inspect.performance.gpu.computeMs>=0)
  assert.ok(inspect.performance.gpu.emitters.some(e=>e.id==='em1'))
 }
 const request={jsonrpc:'2.0',id:9,method:'tools/call',params:{name:'swarmfx_inspect',arguments:{frame:60,emitter:'em1',samples:2,revision:edit.revision}}}
 const response=run(['mcp',file],JSON.stringify(request)+'\n')[0].result
 assert.deepEqual(JSON.parse(response.content[0].text).particles,inspect.particles)
 const movieArgs=['render',file,'--range','0:4','--fps','4','--width','320','--height','180','--output','demo.mp4']
 assert.match(run([...movieArgs,'--time','1'],'',false),/range/)
 assert.match(run([...movieArgs,'--out','demo.png'],'',false),/single/)
 const ffmpeg=await encoderPath().catch(()=>null)
 if(ffmpeg){
  const clip=run(movieArgs)
  assert.equal(clip.frames,16);assert.equal(clip.duration,4)
  assert.deepEqual(clip.cuts.map(c=>c.camera),['cine','close'])
  const decoded=spawnSync(ffmpeg,['-v','error','-i',clip.file,'-map','0:v:0','-pix_fmt','rgb24','-f','rawvideo','pipe:1'],{cwd,windowsHide:true,maxBuffer:5*1024*1024})
  assert.equal(decoded.status,0,decoded.stderr.toString().slice(-240))
  const n=320*180*3
  assert.equal(decoded.stdout.length,16*n)
  assert.notDeepEqual(decoded.stdout.subarray(0,n),decoded.stdout.subarray(-n))
  assert.match(run(movieArgs,'',false),/already exists/)
  assert.equal(fs.statSync(clip.file).size,clip.bytes)
  console.log('Verified H.264 MP4, 16 decoded frames, two camera cuts, and no clobber.')
 }else console.log('Skipped movie decoding because FFmpeg was not installed.')
 assert.deepEqual(before,fs.readFileSync(join(cwd,file)))
 console.log('Verified headless Level, cuts, imported GLB, VFX, nonaligned PNG rows and two inline MCP renders. Project unchanged.')
}finally{
 for(const name of fs.readdirSync(cwd))fs.unlinkSync(join(cwd,name));fs.rmdirSync(cwd)
}
