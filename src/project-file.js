import {validate} from './model.js'
export const limit=128*1024*1024
export const suffix='.swarmfx.json'
export const fileName=p=>p.name.replace(/[<>:"/\\|?*]/g,'-').slice(0,110)+suffix
export const portable=(p,files={})=>({...p,swarmfx:{version:1,files}})
export const encodeProject=(p,files={})=>{
 const text=JSON.stringify(portable(p,files),null,2)+'\n'
 if(text.length>limit||new TextEncoder().encode(text).length>limit)throw Error('工程文件超过 128 MiB，请使用含资源的工程包')
 return text
}
export function decodeProject(text){
 if(text.length>limit)throw Error('工程文件超过 128 MiB')
 const raw=JSON.parse(text.replace(/^\uFEFF/,''))
 if(raw?.swarmfx!==undefined&&raw.swarmfx?.version!==1)throw Error('当前版本无法读取这个 SwarmFX 文件')
 const project=validate(raw),files=raw.swarmfx?.files??{}
 if(!files||Array.isArray(files)||typeof files!=='object')throw Error('资源表格式错误')
 let count=0
 for(const [id,bundle] of Object.entries(files)){
  const meta=project.production.assets.find(a=>a.id===id)
  if(!meta||!bundle||typeof bundle!=='object'||Array.isArray(bundle)||!Object.hasOwn(bundle,meta.file))throw Error('资源表缺少条目或文件 '+id)
  for(const [name,data] of Object.entries(bundle)){
   if(++count>800||!name||name.length>260||name.includes('\\')||name.includes(':')||name.startsWith('/')||name.split('/').some(n=>['..','__proto__','prototype','constructor'].includes(n)))throw Error('资源文件名无效或文件数量超过 800')
   if(typeof data!=='string'||data.length%4||/[^A-Za-z0-9+/=]/.test(data)||data.slice(0,-2).includes('='))throw Error('资源数据无效 '+name)
  }
 }
 if(raw.swarmfx)for(const a of project.production.assets)if(!Object.hasOwn(files,a.id))throw Error('缺少内嵌资源 '+a.name)
 return {project,files}
}
export function toBase64(bytes){
 let result=''
 for(let i=0;i<bytes.length;i+=24576)result+=btoa(String.fromCharCode(...bytes.subarray(i,i+24576)))
 return result
}
export function fromBase64(s){
 const out=new Uint8Array(s.length/4*3-(s.endsWith('==')?2:s.endsWith('=')?1:0))
 for(let i=0;i<s.length;i+=32768){
  const part=atob(s.slice(i,i+32768))
  for(let j=0;j<part.length;j++)out[i/4*3+j]=part.charCodeAt(j)
 }
 return out
}
export async function revisionOf(text){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
 return Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('')
}
