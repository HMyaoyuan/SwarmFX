import {iconPaths,iconCss} from './icon-map.js'
import {toBase64} from './project-file.js'
let channel
function cache(images){
 return new Promise((resolve,reject)=>{
  const req=indexedDB.open('swarmfx-appearance',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('resources')
  req.onerror=()=>reject(req.error)
  req.onsuccess=()=>{
   const db=req.result,tx=db.transaction('resources',images===undefined?'readonly':'readwrite'),store=tx.objectStore('resources')
   const result=images===undefined?store.get('icons'):images===null?store.delete('icons'):store.put(images,'icons')
   tx.oncomplete=()=>{db.close();resolve(result.result)}
   tx.onabort=()=>{db.close();reject(tx.error)}
  }
 })
}
function apply(images){
 let style=document.getElementById('localIcons')
 if(!style){style=document.createElement('style');style.id='localIcons';document.head.append(style)}
 style.textContent=iconCss(images||{})
}
export function initIcons(){
 const reload=()=>cache().then(apply).catch(()=>{})
 if(typeof BroadcastChannel!=='undefined'){
  channel=new BroadcastChannel('swarmfx-ui-resources')
  channel.onmessage=reload
 }
 reload()
}
export async function readIconFiles(root){
 // Resolve only fixed asset paths. Do not enumerate the directory, or store
 // the directory handle. SVGs are isolated CSS images, never HTML fragments.
 if(root.name.toLowerCase()!=='engine'){
  try{root=await root.getDirectoryHandle('Engine')}catch{throw Error('请选择 Unreal Engine 安装目录下的 Engine 文件夹')}
 }
 const dirs=new Map(),images=Object.create(null)
 for(const path of iconPaths){
  const parts=path.split('/'),name=parts.pop()
  let handle=root,key=''
  try{
   for(const segment of parts){
    key+='/'+segment
    if(!dirs.has(key))dirs.set(key,await handle.getDirectoryHandle(segment))
    handle=dirs.get(key)
   }
   const file=await (await handle.getFileHandle(name)).getFile()
   if(!file.size||file.size>192*1024)continue
   const data=new Uint8Array(await file.arrayBuffer()),png=path.endsWith('.png')
   if(png?data[0]!==137:!/<svg[\s>]/i.test(new TextDecoder().decode(data.subarray(0,2048))))continue
   images[path]='data:image/'+(png?'png':'svg+xml')+';base64,'+toBase64(data)
  }catch(e){if(e.name!=='NotFoundError'&&e.name!=='TypeMismatchError')throw e}
 }
 if(!Object.keys(images).length)throw Error('在所选目录未找到 Slate 图标，请检查安装内容')
 return images
}
export async function chooseIcons(reset,toast){
 try{
  if(!reset&&!window.showDirectoryPicker)throw Error('此浏览器无法选择文件夹，请使用桌面 Chrome 或 Edge')
  const data=reset?null:await readIconFiles(await window.showDirectoryPicker({mode:'read',id:'swarmfx-engine'}))
  await cache(data);apply(data);channel?.postMessage('changed')
  toast(reset?'已清除本机图标缓存':'已加载 '+Object.keys(data).length+' 个本机图标，仅保存在此浏览器')
 }catch(e){if(e.name!=='AbortError')toast(e.message)}
}
