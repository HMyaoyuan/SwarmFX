import {unzipSync} from 'fflate'
import {textureByKey,folders} from './vfx-catalog.js'
import {editorURL} from './editor-url.js'

const groups=new Map(),pending=new Map()
let source,embedded
export function provideVfx(reader){source=reader;groups.clear();pending.clear()}
async function readGroup(folder){
 if(source)return source(folder)
 const tag=globalThis.document?.getElementById('vfx-bundles')
 if(tag){
  embedded??=JSON.parse(tag.textContent)
  return Uint8Array.from(atob(embedded[folder]),c=>c.charCodeAt(0))
 }
 const r=await fetch(new URL('assets/vfx-'+folder+'.zip',editorURL))
 if(!r.ok)throw Error('特效资源下载失败 '+r.status)
 return new Uint8Array(await r.arrayBuffer())
}
export async function loadGroup(folder){
 if(!Object.hasOwn(folders,folder))throw Error('未知资源组')
 if(groups.has(folder))return groups.get(folder)
 if(!pending.has(folder))pending.set(folder,readGroup(folder).then(bytes=>{
  const pack=unzipSync(bytes)
  for(const t of textureByKey.values())if(t.folder===folder){
   if(pack[t.key+'.rgba']?.length!==96*96*4||pack[t.key+'.png']?.[0]!==137)throw Error('特效资源包损坏 '+t.name)
  }
  groups.set(folder,pack)
  return pack
 }).finally(()=>pending.delete(folder)))
 return pending.get(folder)
}
export async function bytesFor(key){
 const t=textureByKey.get(key)
 if(!t)throw Error('未知特效贴图 '+key)
 return (await loadGroup(t.folder))[key+'.png']
}
export function spriteFor(key){
 const bytes=groups.get(textureByKey.get(key)?.folder)?.[key+'.rgba']
 if(!bytes)throw Error('特效贴图尚未载入 '+key)
 return btoa(String.fromCharCode(...bytes))
}
export function isLibraryTexture(a){
 return a.kind==='texture'&&textureByKey.has(a.library)&&a.file===a.library+'.png'
}
