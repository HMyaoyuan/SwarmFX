import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {iconBindings,iconPaths,iconCss} from '../src/icon-map.js'
import {readIconFiles} from '../src/local-icons.js'
import {Studio} from '../src/actions.js'
import {FileSession} from '../src/file-session.js'
import {decodeProject,encodeProject,revisionOf} from '../src/project-file.js'
import {importFiles,serializeProject,readProject} from '../src/content.js'
import {validate} from '../src/model.js'
import {models} from './fixtures.mjs'
import 'fake-indexeddb/auto'

test('instances inherit unmodified values, propagate changes and reject cycles atomically',()=>{
 const st=new Studio()
 const get=(id,node='gain')=>st.p.production.materials.find(m=>m.id===id).nodes.find(n=>n.id===node).value
 st.apply([{op:'materialInstance',id:'warm',name:'MI_Warm',parent:'rim',overrides:{gain:8}},{op:'materialInstance',id:'hot',name:'MI_Hot',parent:'warm'}])
 st.apply([{op:'materialValue',id:'rim',node:'gain',value:3},{op:'materialValue',id:'rim',node:'tint',value:'#ff4400'}])
 assert.equal(get('hot'),8);assert.equal(get('hot','tint'),'#ff4400')
 st.apply([{op:'materialOverride',id:'warm',node:'gain',reset:true}])
 assert.equal(get('hot'),3)
 const rev=st.rev
 assert.throws(()=>st.apply([{op:'materialInstance',id:'warm',parent:'hot'}]),/循环/)
 assert.throws(()=>st.apply([{op:'materialOverride',id:'warm',node:'notAParameter',value:4}]))
 assert.equal(st.rev,rev)
 assert.equal(decodeProject(encodeProject(st.p)).project.production.materials.at(-1).parent,'warm')
 assert.ok(st.history());assert.equal(get('hot'),8)
})

test('child emitter event sources and ranges are checked, detachable and persisted',()=>{
 const st=new Studio()
 st.apply([{op:'eventHandler',id:'sparks',source:'em1',create:true,event:'hit',minimum:2,values:{eventCount:4}}])
 assert.equal(st.e.event,'hit')
 assert.ok(st.p.emitters[0].modules.includes('collision'))
 assert.deepEqual(decodeProject(encodeProject(st.p)).project.emitters.at(-1).receiver,{source:'em1',minimum:2,random:true})
 st.apply([{op:'eventHandler',id:'sparks',random:false}])
 assert.equal(st.e.receiver.random,false)
 assert.equal(st.e.receiver.minimum,2)
 assert.throws(()=>st.apply([{op:'eventHandler',id:'sparks',random:'true'}]),/布尔值/)
 assert.throws(()=>st.apply([{op:'remove',id:'em1'}]),/事件源/)
 assert.throws(()=>st.apply([{op:'eventHandler',id:'sparks',source:'sparks'}]),/事件源/)
 assert.throws(()=>st.apply([{op:'eventHandler',id:'sparks',minimum:5}]),/生成数量/)
 st.apply([{op:'eventHandler',id:'sparks',remove:true}])
 assert.equal(st.e.receiver,undefined)
})

test('embedded asset survives JSON round trip and mismatched or missing content is rejected',async()=>{
 const st=new Studio()
 const {asset}=await importFiles([new File([models.glb],'preview.glb')],validate)
 st.apply([{op:'assetFile',asset}])
 const text=await serializeProject(st.p),raw=JSON.parse(text)
 assert.deepEqual(Buffer.from(raw.swarmfx.files[asset.id][asset.file],'base64'),Buffer.from(models.glb))
 assert.equal(await serializeProject(await readProject(text)),text)
 raw.swarmfx.files[asset.id][asset.file]='AA=='
 await assert.rejects(readProject(JSON.stringify(raw)),/另一份内容/)
 delete raw.swarmfx.files[asset.id]
 assert.throws(()=>decodeProject(JSON.stringify(raw)),/内嵌资源/)
})

test('icon import reads allowlisted Slate images only and preserves the app brand',async()=>{
 const paths=[]
 const folder=(parts=[])=>({name:'Engine',getDirectoryHandle:name=>folder([...parts,name]),getFileHandle:name=>{
  paths.push([...parts,name].join('/'))
  return {getFile:()=>new File(['<svg xmlns="http://www.w3.org/2000/svg"></svg>'],name)}
 }})
 const images=await readIconFiles(folder())
 assert.deepEqual(paths,iconPaths)
 assert.ok(paths.length>=100)
 assert.ok(paths.every(p=>!p.includes('..')&&!p.includes('UELogo')))
 const css=iconCss(images)
 assert.ok(!css.includes('appMark')&&!css.includes('i-brand'))
 assert.ok(css.includes('wdGizmo:translate')&&css.includes('wdSnap:move'))
 assert.ok(iconBindings.length>=paths.length)
 assert.equal(iconCss({[paths[0]]:'url(https://invalid.example/)'}),'')
})

function memoryHandle(initial){
 return {text:initial,name:'memory.swarmfx.json',async getFile(){return new File([this.text],this.name)},
  async createWritable(){
   let temp
   return {write:async data=>{temp=data;this.onwrite?.()},close:async()=>{this.text=temp},abort:async()=>{this.aborted=true}}
  }}
}
test('concurrent external write during browser staging is retained, conflict can be saved as a copy',async()=>{
 const h=memoryHandle('original'),copy=memoryHandle('')
 let value
 const s=new FileSession({encode:()=>value,decode:x=>x,receive:x=>{value=x}})
 await s.load(h);value='human';s.changed()
 h.onwrite=()=>{h.text='external'}
 await assert.rejects(s.save(),/磁盘和编辑器/)
 assert.equal(h.text,'external');assert.ok(h.aborted);assert.ok(s.conflict)
 await assert.rejects(s.save(h))
 await s.save(copy)
 assert.equal(copy.text,'human');assert.equal(h.text,'external');assert.equal(s.conflict,false)
})

const cli=(args,input='',expected=0)=>{
 const r=spawnSync(process.execPath,[process.env.SWARMFX_TEST_CLI||'cli.mjs',...args],{encoding:'utf8',input,windowsHide:true})
 assert.equal(r.status,expected,r.stderr||r.error?.message)
 return expected?r.stderr:r.stdout.trim().split('\n').map(line=>JSON.parse(line))
}
test('web file session, CLI, revision guards, backup and MCP tools work on one disk file',async t=>{
 const dir=await fs.mkdtemp(join(tmpdir(),'swarmfx-')),file=join(dir,'光 翼.swarmfx.json')
 t.after(async()=>{for(const f of [file,file+'.bak'])await fs.unlink(f).catch(()=>{});await fs.rmdir(dir)})
 const [first]=cli(['init',file])
 assert.equal(first.revision,await revisionOf(await fs.readFile(file,'utf8')))
 let scene,pulls=0,busy=false
 const s=new FileSession({encode:()=>serializeProject(scene),decode:readProject,busy:()=>busy,receive:(p,external)=>{scene=p;if(external)pulls++}})
 const h={name:'光 翼.swarmfx.json',getFile:async()=>new File([await fs.readFile(file)],'scene'),async createWritable(){
  let buf
  return {write:async v=>{buf=v},close:()=>fs.writeFile(file,buf),abort:async()=>{}}
 }}
 await s.load(h)
 const args=['apply',file,'--revision',first.revision],input=JSON.stringify([{op:'set',id:'em1',values:{rate:1800}}])
 assert.ok(cli([...args,'--dry-run'],input)[0].dryRun)
 assert.equal(cli(['check',file])[0].revision,first.revision)
 const [{revision}]=cli(args,input)
 assert.notEqual(first.revision,revision)
 assert.match(cli(args,input,1),/Revision conflict/)
 busy=true;await s.poll(true);assert.equal(pulls,0)
 busy=false;await s.poll(true);assert.equal(scene.emitters[0].rate,1800);assert.equal(pulls,1)
 assert.equal(cli(['undo',file,'--revision',revision])[0].revision,first.revision)
 await s.poll(true)
 scene.name='human';s.changed();await s.save()
 const [read]=cli(['read',file,'--summary'])
 assert.equal(read.data.name,'human')
 assert.equal(read.revision,s.status().revision)
 const call=(name,a={})=>['tools/call',{name:'swarmfx_'+name,arguments:a}]
 const actions=[{op:'materialInstance',id:'mi1',parent:'rim',name:'MI_From_MCP',overrides:{gain:8}}]
 const requests=[['initialize',{protocolVersion:'2025-06-18'}],['tools/list'],call('read',{summary:true}),call('catalog',{path:'/fields'}),call('details',{id:'peach'}),call('apply',{actions,revision:read.revision}),call('check'),call('apply',{actions,revision:read.revision})]
 const result=cli(['mcp',file],requests.map(([method,params],id)=>JSON.stringify({jsonrpc:'2.0',id,method,params})).join('\n')+'\n').map(r=>r.result)
 assert.equal(result[0].protocolVersion,'2025-06-18')
 assert.deepEqual(result[1].tools.map(t=>t.name).sort(),['apply','catalog','check','details','inspect','read','render','stack','undo'].map(k=>'swarmfx_'+k))
 for(const item of result.slice(2,-1))assert.ok(!item.isError,item.content[0].text)
 assert.ok(result.at(-1).isError)
 const check=JSON.parse(result[6].content[0].text)
 assert.ok(check.valid);assert.equal(check.materials.at(-1).id,'mi1')
 await s.poll(true);assert.equal(scene.production.materials.at(-1).overrides.gain,8)
 const [undo]=cli(['mcp',file],JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:call('undo',{revision:check.revision})[1]})+'\n')
 assert.equal(JSON.parse(undo.result.content[0].text).revision,read.revision)
})
