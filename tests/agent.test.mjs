import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Studio,catalog} from '../src/actions.js'
import {renderOptions,metrics} from '../src/render-options.js'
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
test('agent-facing instructions and the executable example are shipped together',()=>{
 const guide=fs.readFileSync('public/guide.html','utf8'),instructions=fs.readFileSync('public/llms.txt','utf8')
 for(const text of [guide,instructions]){
  for(const word of ['--preset basic','--dry-run','render shot.swarmfx.json','--summary','/workflow','/limits','swarmfx_render'])assert.ok(text.includes(word),word)
 }
 assert.ok(guide.indexOf('/llms.txt')<guide.indexOf('id="review"'))
 assert.deepEqual(JSON.parse(fs.readFileSync('examples/commands.json','utf8')),catalog())
})
