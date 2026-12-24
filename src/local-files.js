import {FileSession} from './file-session.js'
import {fileName,limit} from './project-file.js'
import {readProject,serializeProject} from './content.js'
import {preset,validate} from './model.js'
import {esc,icon} from './ui.js'
let db
function record(key,value,exists=false){
 db??=new Promise((resolve,reject)=>{
  const r=indexedDB.open('swarmfx-files',1)
  r.onupgradeneeded=()=>r.result.createObjectStore('local')
  r.onerror=()=>reject(r.error);r.onsuccess=()=>resolve(r.result)
 })
 return db.then(conn=>new Promise((ok,no)=>{
  const tx=conn.transaction('local',value===undefined?'readonly':'readwrite'),store=tx.objectStore('local')
  const r=exists?store.getKey(key):value===undefined?store.get(key):store.put(value,key)
  tx.oncomplete=()=>ok(r.result);tx.onabort=()=>no(tx.error);tx.onerror=()=>no(tx.error)
 }))
}
export function archiveDraft(key,p){return record('draft:'+key,p)}
const opts={id:'swarmfx-projects',types:[{description:'SwarmFX 工程',accept:{'application/json':['.json']}}]}
function writePermission(h){return h.requestPermission?.({mode:'readwrite'})??Promise.resolve('granted')}
export function localFiles(api,key,busy){
 const {st,toast}=api
 let applying=false,timer,previous=null,lastMessage='',saving=false,draftError='',waiting=false
 const backupKey='previous-draft:'+key
 let backup=false,memoryBackup=null,restoring=false
 const native=typeof window.showSaveFilePicker==='function'&&typeof window.showOpenFilePicker==='function'
 const s=new FileSession({
  busy,
  encode:()=>serializeProject(st.p),decode:readProject,
  receive(p,external){
   applying=true
   try{
    if(external){
     if(st.commit(p,st.selected,'从本机文件同步'))api.changed()
    }else api.newProject(p,true)
   }finally{applying=false}
  },
  notify(status){
   if(['error','conflict'].includes(status.state)&&status.message!==lastMessage)toast(status.message)
   lastMessage=status.message
   paint()
  }
 })
 function status(){return {...s.status(),native,previous:previous?.name||'',draftError,backup,temporaryBackup:!!memoryBackup}}
 function paint(doc=document){
  const {name,state,message,dirty}=status()
  const label=state==='conflict'?'文件冲突':state==='error'?'文件异常':name?(dirty?'待保存':'已保存'):draftError?'草稿异常':'本机草稿'
  const caption=label+(name?' · '+name:'')
  for(const el of doc.querySelectorAll('#saved,#wdFileState')){
   if(el.textContent!==caption)el.innerHTML=icon(state==='saved'?'check':'hard-drive',13)+esc(caption)
   el.dataset.state=draftError&&!name?'error':state
   el.title=[name,message,draftError,'点击管理本机工程文件'].filter(Boolean).join(' · ')
  }
 }
 const remember=h=>{previous=h;record('file:'+key,h).catch(()=>{})}
 function schedule(){
  clearTimeout(timer)
  timer=setTimeout(async()=>{
   if(!s.dirty||s.conflict)return
   if(busy()||saving||waiting){schedule();return}
   saving=true
   try{await s.save()}catch{}finally{saving=false}
  },650)
 }
 function changed(){
  if(applying)return
  s.changed()
  if(s.dirty)schedule()
 }
 async function connect(h,reload=false){
  const permission=await writePermission(h)
  if(permission!=='granted')throw Error('没有写入权限。可用「导入副本」打开并下载编辑后的文件。')
  await s.load(h,{reload});remember(h);toast('已连接 '+h.name+'，更改会自动写入此文件')
 }
 async function download(){
  const text=await serializeProject(st.p)
  api.download(fileName(st.p),new Blob([text],{type:'application/json;charset=utf-8'}))
  toast('已下载本机工程副本。副本不会自动同步。')
 }
 function importCopy(){
  const input=document.createElement('input');input.type='file';input.accept='.json'
  input.onchange=async()=>{
   const f=input.files?.[0];if(!f)return
   try{if(f.size>limit)throw Error('工程超过 128 MiB');api.newProject(await readProject(await f.text()));toast('已导入为本机草稿')}
   catch(e){toast(e.message)}
  }
  input.click()
 }
 function disconnect(){
  if(s.dirty||saving)throw Error('仍有未保存的更改，请先保存或另存为副本')
  clearTimeout(timer);s.disconnect()
 }
 // All docked editors use the owner's file session. Never replace its project
 // while a write, a pending local edit or an initial draft restore is in flight.
 async function switchDraft({name,restore=false}){
  if(waiting||restoring||saving)throw Error('正在读写工程，请稍后再试')
  if(s.dirty)throw Error('仍有未保存的更改，请先保存或另存为副本')
  if(!restore&&!name?.trim())throw Error('请填写工程名称')
  const rev=st.rev,current=st.p
  waiting=true
  try{
   const next=restore?(memoryBackup||await record(backupKey)):{...preset('basic'),name:name.trim()}
   if(!next)throw Error('找不到上个草稿')
   const project=restore?validate(next):next
   if(!s.handle){
    // Keep one swap slot, including the most recent edits before debounce.
    try{await record(backupKey,current);memoryBackup=null}
    catch{memoryBackup=current}
    backup=true
   }
   if(st.rev!==rev||st.p!==current)throw Error('工程刚刚发生变化，请重试')
   api.newProject(project)
  }finally{waiting=false}
 }
 async function action(op){
  if(waiting)return
  waiting=true
  try{
   if(op==='download')return await download()
   if(op==='importCopy'||op==='openProject'&&!native)return importCopy()
   if(op==='openProject')return await connect((await window.showOpenFilePicker({...opts,multiple:false}))[0])
   if(op==='reconnect'&&previous)return await connect(previous)
   if(op==='fileReload'&&s.handle){
    if(s.dirty&&!window.confirm('重新载入会替换编辑器中尚未写入的内容。建议先另存副本。确定使用磁盘版本？'))return
    return await connect(s.handle,true)
   }
   if(op==='fileDetach'){disconnect();toast('已断开文件，继续编辑本机草稿');return}
   if(op==='save'||op==='saveAs'){
    if(!native)return await download()
    if(op==='save'&&s.handle){
     if(await writePermission(s.handle)!=='granted')throw Error('写入权限已失效，请另存为')
     await s.save()
    }else{
     const handle=await window.showSaveFilePicker({...opts,suggestedName:fileName(st.p)})
     if(!handle.name.toLowerCase().endsWith('.json'))throw Error('请选择 .swarmfx.json 工程文件')
     await s.save(handle);remember(handle)
    }
    if(s.dirty)schedule()
    toast(s.dirty?'还有新改动，正在继续保存':'已写入 '+s.handle.name)
   }
  }catch(e){if(e.name!=='AbortError')toast(e.message)}finally{waiting=false;paint()}
 }
 function menuItems(){
  return [['newDefaultProject','file-plus-2','新建默认工程…'],
   ...(backup?[['previousDraft','history','切换到上个草稿…']]:[]),
   ['openProject','folder-open',native?'打开本机工程…':'导入工程文件…'],['save','save',native?'保存工程　Ctrl+S':'下载工程　Ctrl+S'],
   ...(native?[['saveAs','save-all','工程另存为…　Ctrl+Shift+S'],...(!s.handle&&previous?[['reconnect','link','重新连接 '+previous.name]]:[]),
    ...(s.handle?[['fileReload','refresh-ccw','重新载入磁盘版本'],['fileDetach','unlink','断开本机文件']]:[]),
    ['importCopy','file-up','导入副本…'],['download','file-down','下载独立副本']]:[])]
 }
 async function start(){
  window.addEventListener('beforeunload',e=>{if(s.dirty||saving){e.preventDefault();e.returnValue=true}})
  try{
   if(localStorage.getItem(key)==='large-draft'){
    restoring=true
    const original=st.rev,p=await record('draft:'+key)
    if(p&&st.rev===original&&!s.handle){applying=true;try{api.newProject(validate(p),true)}finally{applying=false}}
   }
  }catch(e){toast('恢复本机草稿失败 · '+e.message)}finally{restoring=false}
  try{if(await record(backupKey,undefined,true))backup=true}catch{}
  try{const recent=await record('file:'+key);previous??=recent}catch{}
  const poll=async(force=false)=>{
   if(waiting||saving||!s.handle||s.conflict||busy())return
   try{await s.poll(force)}catch{}
  }
  setInterval(()=>poll(),1200)
  window.addEventListener('focus',()=>poll(true))
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)poll(true)})
  paint()
 }
 return {changed,start,action,menuItems,disconnect,status,paint,switchDraft,draft(message){draftError=message;paint()},flush:()=>{
  if(!s.handle)throw Error('请先在文件菜单打开本机工程或另存为')
  return s.save()
 }}
}
