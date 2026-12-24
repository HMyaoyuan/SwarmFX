import test from 'node:test'
import assert from 'node:assert/strict'
import 'fake-indexeddb/auto'
import {Studio} from '../src/actions.js'
import {preset,validate} from '../src/model.js'
import {productionExample} from '../src/example.js'
import {encodeProject} from '../src/project-file.js'

// Exercise the browser's file controller without creating a WebGPU surface.
globalThis.LUCIDE={}
globalThis.window={}
globalThis.document={querySelectorAll:()=>[]}
const {localFiles}=await import('../src/local-files.js')
function editor(key){
 const st=new Studio(productionExample())
 const api={st,toast(){},newProject(p,fromFile){
  if(!fromFile)api.files.disconnect()
  st.p=validate(p);st.selected=st.p.emitters[0].id;st.record('打开工程','open')
  api.files.changed()
 }}
 api.files=localFiles(api,key,()=>false)
 return api
}

test('a fresh browser project matches CLI basic and swaps the previous draft including its last edit',async()=>{
 const {st,files}=editor('fresh')
 assert.equal(files.menuItems()[0][0],'newDefaultProject')
 assert.equal(files.menuItems().some(a=>a[0]==='previousDraft'),false)
 st.apply([{op:'level',name:'L_保留'},{op:'set',id:st.selected,values:{rate:1879}}])
 const old=structuredClone(st.p)
 await assert.rejects(files.switchDraft({name:'  '}),/名称/)
 assert.deepEqual(st.p,old)
 await files.switchDraft({name:'  新工程  '})
 assert.deepEqual(st.p,validate({...preset('basic'),name:'新工程'}))
 assert.equal(files.status().temporaryBackup,false)
 assert.ok(files.menuItems().some(a=>a[0]==='previousDraft'))
 const fresh=structuredClone(st.p)
 await files.switchDraft({restore:true})
 assert.deepEqual(st.p,old)
 await files.switchDraft({restore:true})
 assert.deepEqual(st.p,fresh)
 await assert.rejects(editor('other').files.switchDraft({restore:true}),/找不到/)
})

test('a pending draft swap rejects competing edits without replacing the current project',async()=>{
 const {st,files}=editor('concurrent')
 const first=files.switchDraft({name:'New'})
 const second=files.switchDraft({name:'Another'})
 st.apply([{op:'system',values:{name:'来自另一窗格'}}])
 await assert.rejects(second,/读写/)
 await assert.rejects(first,/刚刚发生变化/)
 assert.equal(st.p.name,'来自另一窗格')
})

test('creating a default project protects dirty files and disconnects saved files before editing',async()=>{
 const handle={name:'Saved.swarmfx.json',text:encodeProject(validate(preset('fire'))),
  async getFile(){return new File([this.text],this.name)},
  async createWritable(){
   let staged
   return {write:async t=>{staged=t},close:async()=>{this.text=staged},abort:async()=>{}}
  }}
 window.showOpenFilePicker=async()=>[handle]
 window.showSaveFilePicker=async()=>handle
 const {st,files}=editor('file')
 await files.action('openProject')
 assert.equal(files.status().name,handle.name)
 st.apply([{op:'system',values:{name:'Human edit'}}])
 files.changed()
 await assert.rejects(files.switchDraft({name:'New'}),/未保存/)
 assert.equal(st.p.name,'Human edit')
 await files.flush()
 const saved=handle.text
 await files.switchDraft({name:'New'})
 assert.equal(st.p.name,'New')
 assert.equal(files.status().name,'')
 assert.equal(files.status().dirty,false)
 assert.equal(files.status().previous,handle.name)
 files.changed()
 await assert.rejects(async()=>files.flush(),/文件菜单/)
 assert.equal(handle.text,saved)
})
