// End-to-end PNG and MCP test. Run under test:gpu because it needs a real adapter.
import fs from 'node:fs'
import {join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import assert from 'node:assert/strict'
import {models} from './fixtures.mjs'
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
 const start=run(['init',file,'--preset','production'])
 fs.writeFileSync(join(cwd,'model.glb'),models.glb)
 const asset=run(['import',file,'--file','model.glb','--id','mesh','--revision',start.revision])
 const actions=[{op:'actor',kind:'model',id:'sample',values:{asset:'mesh',x:-100,z:175}},{op:'vfx',target:'material',key:'BlueFire',actor:'fx'},{op:'vfx',target:'sprite',emitter:'em1',key:'spark_03'}]
 const edit=run(['apply',file,'--json',JSON.stringify(actions),'--revision',asset.revision])
 const before=fs.readFileSync(join(cwd,file))
 const preview=run(['render',file,'--time','0.5,3.3,5.9','--width','353','--height','201','--out','sequence.png'])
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
 assert.deepEqual(before,fs.readFileSync(join(cwd,file)))
 console.log('Verified headless Level, cuts, imported GLB, VFX, nonaligned PNG rows and two inline MCP renders. Project unchanged.')
}finally{
 for(const name of fs.readdirSync(cwd))fs.unlinkSync(join(cwd,name));fs.rmdirSync(cwd)
}
