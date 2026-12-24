import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Studio,catalog} from '../src/actions.js'
import {renderOptions,metrics,videoOptions,inspectOptions} from '../src/render-options.js'
import {decodeProject} from '../src/project-file.js'
import {models} from './fixtures.mjs'
const run=(args,ok=true)=>{
 const r=spawnSync(process.execPath,[process.env.SWARMFX_TEST_CLI||'cli.mjs',...args],{windowsHide:true,encoding:'utf8',maxBuffer:4*1024*1024})
 assert.equal(r.status,ok?0:1,(r.stderr||r.error?.message||'').slice(-600))
 return ok?JSON.parse(r.stdout):r.stderr
}
test('agent can discover the correct workflow and real limits without reading a bundled script',()=>{
 const index=run(['catalog']),all=run(['catalog','--all'])
 assert.ok(index.sections.includes('limits')&&index.sections.includes('workflow'))
 assert.deepEqual(all,catalog())
 assert.equal(all.limits.emitters,24)
 assert.equal(all.production.actorRanges.sx[0],.001)
 assert.ok(all.workflow.sequenceExample.some(a=>a.op==='cameraCut'))
 assert.deepEqual(run(['catalog','/workflow/sequenceExample']),all.workflow.sequenceExample)
 const st=new Studio()
 assert.throws(()=>st.apply(Array.from({length:all.limits.emitters},(_,i)=>({op:'add',id:'new'+i}))),/24/)
 assert.throws(()=>st.apply(Array(all.limits.actionsPerBatch+1).fill({op:'select'})),/100/)
})
test('CLI preserves and restores a mixed stage order through revision-guarded edits',t=>{
 const dir=fs.mkdtempSync(join(tmpdir(),'swarmfx-order-')),file=join(dir,'stack.swarmfx.json')
 t.after(()=>{for(const name of fs.readdirSync(dir))fs.unlinkSync(join(dir,name));fs.rmdirSync(dir)})
 const start=run(['init',file,'--preset','stack'])
 const read=()=>run(['stack',file,'--emitter','em1']).hosts[0].order.particleUpdate
 const order=read()
 assert.deepEqual(order.slice(0,5),['vortex','script-roll','size','script-grain','color'])
 const edits=[{op:'stackMove',id:'em1',instance:'grain',after:'solve'}]
 const args=['apply',file,'--revision',start.revision,'--json',JSON.stringify(edits)]
 assert.deepEqual(run([...args,'--dry-run']).review.afterSolve.layers,['em1/grain'])
 assert.deepEqual(read(),order)
 const edit=run(args)
 assert.equal(read().at(-1),'script-grain')
 assert.match(run(args,false),/conflict/)
 run(['undo',file,'--revision',edit.revision])
 assert.deepEqual(read(),order)
})
test('CLI starts a basic project, applies the documented sequence and embeds a GLB without touching a browser',t=>{
 const dir=fs.mkdtempSync(join(tmpdir(),'swarmfx-agent-')),file=join(dir,'我的关卡.swarmfx.json')
 t.after(()=>{for(const name of fs.readdirSync(dir))fs.unlinkSync(join(dir,name));fs.rmdirSync(dir)})
 const init=run(['init',file,'--preset','basic'])
 assert.equal(init.emitters[0].id,'em1');assert.ok(init.actors.some(a=>a.id==='fx'))
 assert.match(run(['init',file],false),/EEXIST/)
 const {revision}=run(['read',file,'--summary'])
 const actions=run(['catalog','/workflow/sequenceExample'])
 const args=['apply',file,'--revision',revision,'--json',JSON.stringify(actions)]
 assert.ok(run([...args,'--dry-run']).dryRun);assert.equal(run(['check',file]).revision,revision)
 const next=run(args)
 assert.ok(next.changed);assert.equal(run(['read',file,'--summary']).data.sequencer.cuts[0].id,'cine')
 const model=join(dir,'model.glb')
 fs.writeFileSync(model,models.glb)
 const load=['import',file,'--revision',next.revision,'--file',model,'--id','projectile']
 assert.ok(run([...load,'--dry-run']).dryRun)
 assert.equal(run(['read',file,'--summary']).revision,next.revision)
 const imported=run(load)
 assert.match(run(load,false),/Revision conflict/)
 const {files}=decodeProject(fs.readFileSync(file,'utf8'))
 assert.deepEqual(Buffer.from(files.projectile['model.glb'],'base64'),Buffer.from(models.glb))
 assert.match(run(['import',file,'--revision',imported.revision,'--file',file,'--id','forbidden'],false),/assetFormats/)
 const info=run(['check',file]);assert.equal(info.embeddedAssets,1);assert.match(info.visualCheck,/render/)
 assert.match(run(['render',file,'--time','1','--out',file],false),/png/)
 assert.equal(run(['check',file]).revision,imported.revision)
})
test('render sampling and diagnostics distinguish time, frames and channels',()=>{
 const p=new Studio().p
 assert.deepEqual(renderOptions(p,{frames:[0,30,60]}).times,[0,.5,1])
 assert.deepEqual(renderOptions(p,{times:[2.5,0,2.5]}).times,[2.5,0,2.5])
 for(const opts of [{camera:'missing'},{times:[-1]},{frames:[1.2]},{times:[1],frames:[1]},{times:[]},{times:Array(13).fill(1)},{times:[p.duration+.01]},{view:'particles',camera:'cine'},{width:12},{height:4000},{width:1920,height:1920,times:[1,2,3,4,5,6]}])assert.throws(()=>renderOptions(p,opts))
 assert.deepEqual(metrics([255,255,255,255,0,0,0,255]),{nearWhitePct:50,nearBlackPct:50,meanLuma:127.5})
})
test('video ranges, inspection and the editable shockwave template reject invalid requests',()=>{
 const st=new Studio(),p=st.p
 const movie=videoOptions(p,{range:[0,6],fps:60})
 assert.equal(movie.times.length,360);assert.equal(movie.times.at(-1),359/60)
 assert.equal(videoOptions(p,{range:[.1,.11],fps:24}).times.length,1)
 for(const a of [{range:[-1,3]},{range:[1,1]},{range:[0,61]},{range:[0,2],times:[1]},{range:[0,1],fps:0},{range:[0,1],fps:241},{range:[0,1],width:303}])assert.throws(()=>videoOptions(p,a))
 for(const a of [{time:null},{time:0,frame:1},{frame:.5},{particles:'yes'},{emitter:'missing'},{samples:9},{particles:false,performance:false}])assert.throws(()=>inspectOptions(p,a))
 assert.equal(inspectOptions(p,{frame:30}).times[0],.5)
 const [example]=catalog().workflow.shockwaveExample
 for(const bad of [{radius:0},{time:60},{duration:0},{id:'fx'},{strength:2.5}])assert.throws(()=>st.apply([{...example,...bad}]))
 st.apply([example])
 const w=st.p.production,level=w.levels[0]
 assert.ok(level.actors.some(a=>a.id===example.id&&a.material==='M_impact'))
 assert.equal(level.tracks.filter(t=>t.id===example.id).length,3)
 const m=w.materials.find(m=>m.id==='M_impact')
 assert.equal(m.nodes.find(n=>n.type==='Output').inputs.refraction,'ior')
 const a=level.actors.find(o=>o.id===example.id)
 const expanded=[{op:'materialGraph',material:m},{op:'actor',id:a.id,kind:'sphere',values:{name:a.name,material:a.material,shadow:false,x:a.x,y:a.y,z:a.z}},...level.tracks.filter(t=>t.id===a.id).map(t=>({op:'levelTrack',...t}))]
 const full=new Studio()
 full.apply(expanded)
 assert.deepEqual(st.p.production,full.p.production)
 assert.ok(Buffer.byteLength(JSON.stringify([example]))*10<Buffer.byteLength(JSON.stringify(expanded)))
 assert.throws(()=>st.apply([example]),/new actor/)
 st.apply([{op:'materialValue',id:m.id,node:'strength',value:-.24}])
 assert.equal(st.p.production.materials.at(-1).nodes.find(n=>n.id==='strength').value,-.24)
})
test('impact preset creates an editable two-camera six-second Level from the CLI',t=>{
 const dir=fs.mkdtempSync(join(tmpdir(),'swarmfx-ion-')),file=join(dir,'shot.swarmfx.json')
 t.after(()=>{fs.unlinkSync(file);fs.rmdirSync(dir)})
 const info=run(['init',file,'--preset','impact'])
 assert.equal(info.duration,6);assert.equal(info.emitters.length,6)
 assert.deepEqual(info.sequencer.cuts.map(c=>[c.id,c.time]),[['detail',0],['cine',2.5]])
 assert.ok(info.materials.some(m=>m.id==='M_impact'))
 assert.equal(run(['check',file]).revision,info.revision)
})
test('agent-facing instructions and the executable example are shipped together',()=>{
 const guide=fs.readFileSync('public/guide.html','utf8'),instructions=fs.readFileSync('public/llms.txt','utf8')
 for(const text of [guide,instructions]){
  for(const word of ['--preset basic','--dry-run','render shot.swarmfx.json','--summary','/workflow','/limits','swarmfx_render','swarmfx_inspect','--range 0:6','shockwaveExample','--preset impact'])assert.ok(text.includes(word),word)
 }
 assert.ok(guide.indexOf('/llms.txt')<guide.indexOf('id="review"'))
 assert.deepEqual(JSON.parse(fs.readFileSync('examples/commands.json','utf8')),catalog())
})
