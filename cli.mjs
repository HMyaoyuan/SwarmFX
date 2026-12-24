import fs from 'node:fs/promises'
import {createInterface} from 'node:readline'
import {resolve,basename} from 'node:path'
import {randomUUID} from 'node:crypto'
import {Studio,catalog} from './src/actions.js'
import {preset} from './src/model.js'
import {productionExample} from './src/example.js'
import {describeDetails} from './src/detail-rules.js'
import {prepareVfx} from './src/vfx-materials.js'
import {provideVfx,bytesFor,isLibraryTexture} from './src/vfx-media.js'
import {revisionOf,decodeProject,encodeProject,toBase64,limit} from './src/project-file.js'
provideVfx(folder=>typeof SWARMFX_PACKS==='undefined'?fs.readFile(new URL('./resources/vfx/'+folder+'.zip',import.meta.url)):Buffer.from(SWARMFX_PACKS[folder],'base64'))

const version='1.0.0'
const [cmd,path,...flags]=process.argv.slice(2)
const arg=k=>flags.includes('--'+k)?flags[flags.indexOf('--'+k)+1]:undefined
const send=v=>process.stdout.write(JSON.stringify(v)+'\n')
const help=`SwarmFX ${version}  |  Node.js 22+  |  Local files only
  swarmfx init scene.swarmfx.json [--preset production|galaxy|orb|fire|smoke|shards|ribbons|basic]
  swarmfx read scene.swarmfx.json [--path /emitters/0 | --summary]
  swarmfx check scene.swarmfx.json
  swarmfx catalog [/production/actions]
  swarmfx details scene.swarmfx.json [--id <actor>] [--material <id>] [--query <term>]
  swarmfx apply scene.swarmfx.json --revision <sha256> [--actions edits.json | --json '[...]'] [--dry-run]
  swarmfx undo scene.swarmfx.json --revision <sha256>
  swarmfx mcp scene.swarmfx.json
Without --actions/--json, apply reads a JSON array or {revision,actions} from stdin.
The server accepts only this project. It never starts an HTTP listener.
Read a fresh revision before each write. The previous version is saved as .bak.`
function pointer(data,p){
 if(!p)return data
 if(typeof p!=='string'||!p.startsWith('/'))throw Error('Use a JSON Pointer such as /emitters/0')
 for(const name of p.slice(1).split('/')){
  const k=name.replaceAll('~1','/').replaceAll('~0','~')
  if(!data||!Object.hasOwn(data,k))throw Error('Unknown path: '+p)
  data=data[k]
 }
 return data
}
async function snapshot(f){
 const stat=await fs.lstat(f)
 if(stat.isSymbolicLink()||!stat.isFile()||stat.size>limit)throw Error('Expected a regular project file up to 128 MiB')
 const text=await fs.readFile(f,'utf8')
 return {...decodeProject(text),revision:await revisionOf(text),text,mode:stat.mode&0o777}
}
async function stage(f,text,mode){
 const tmp=f+'.'+randomUUID()+'.swarmfx-tmp',fd=await fs.open(tmp,'wx',mode)
 try{await fd.writeFile(text);await fd.sync()}catch(e){await fd.close();await fs.unlink(tmp).catch(()=>{});throw e}
 await fd.close();return tmp
}
async function replace(f,before,next){
 const lock=f+'.swarmfx-lock'
 let fd,temp,backup
 try{
  fd=await fs.open(lock,'wx',0o600)
  const verify=async()=>{if((await snapshot(f)).revision!==before.revision)throw Error('Revision conflict. Read the project again.')}
  await verify()
  temp=await stage(f,next,before.mode)
  backup=await stage(f,before.text,0o600)
  await fs.rename(backup,f+'.bak');backup=null
  await verify()
  await fs.rename(temp,f);temp=null
 }finally{
  for(const name of [backup,temp])if(name)await fs.unlink(name).catch(()=>{})
  if(fd){await fd.close();await fs.unlink(lock).catch(()=>{})}
 }
}
const summary=p=>({name:p.name,duration:p.duration,emitters:p.emitters.map(({id,name,receiver})=>({id,name,receiver})),level:p.production.level,materials:p.production.materials.map(({id,name,parent})=>({id,name,parent})),assets:p.production.assets.map(({id,name,kind})=>({id,name,kind}))})
async function tool(name,a={}){
 if(name==='catalog'){
  const c=catalog()
  return a.path?pointer(c,a.path):{sections:Object.keys(c),examples:c.examples,eventHandler:c.eventHandler}
 }
 if(!path||!/\.json$/i.test(path))throw Error('Select one .swarmfx.json file')
 const f=resolve(path)
 if(name==='init'){
  const k=arg('preset')||'production'
  if(k!=='production'&&!catalog().presets.includes(k))throw Error('Unknown preset')
  const project=k==='production'?productionExample():preset(k)
  const data=encodeProject(new Studio(project).p)
  await fs.writeFile(f,data,{flag:'wx',mode:0o600})
  return {file:basename(f),revision:await revisionOf(data),...summary(project)}
 }
 const before=await snapshot(f),{project,revision,files}=before
 if(name==='read')return {revision,data:a.summary?summary(project):pointer(project,a.path)}
 if(name==='check')return {valid:true,revision,...summary(project),embeddedAssets:Object.keys(files).length}
 if(name==='details')return {revision,data:describeDetails(project.production,a)}
 if(!['apply','undo'].includes(name))throw Error('Unknown command. Use --help')
 if(a.revision!==revision)throw Error('Revision conflict. Read the project again.')
 let text
 if(name==='undo')text=(await snapshot(f+'.bak')).text
 else{
  const studio=new Studio(project)
  await prepareVfx(a.actions)
  studio.apply(a.actions,'CLI')
  for(const asset of studio.p.production.assets)if(isLibraryTexture(asset)&&!Object.hasOwn(files,asset.id)){
   files[asset.id]={[asset.file]:toBase64(await bytesFor(asset.library))}
  }
  text=encodeProject(studio.p,files)
  decodeProject(text)
 }
 const changed=text!==before.text
 if(changed&&!a.dryRun)await replace(f,before,text)
 return {ok:true,changed,dryRun:!!a.dryRun,revision:a.dryRun?revision:await revisionOf(text)}
}
const str={type:'string'},bool={type:'boolean'}
const def=(name,description,properties,required=[])=>({name:'swarmfx_'+name,description,inputSchema:{type:'object',properties,required,additionalProperties:false},annotations:{readOnlyHint:!['apply','undo'].includes(name)}})
const defs=[
 def('read','Read a fresh file revision and project, summary or JSON Pointer. Opaque asset bytes are omitted.',{path:str,summary:bool}),
 def('catalog','List sections or get a JSON Pointer such as /fields, /production/actions or /pipeline.',{path:str}),
 def('details','Inspect properties, conditions and preview support for one actor or material.',{id:str,material:str,node:str,scope:str,query:str}),
 def('check','Validate the bound local project and list resources.',{}),
 def('apply','Validate 1–100 actions. Use explicit emitter ids and the last file revision. Set dryRun to preview.',{revision:str,actions:{type:'array',items:{type:'object'},minItems:1,maxItems:100},dryRun:bool},['actions','revision']),
 def('undo','Restore the previous CLI backup after checking the current revision.',{revision:str},['revision'])
]
async function serve(){
 await snapshot(resolve(path))
 const input=createInterface({input:process.stdin,crlfDelay:Infinity})
 for await(const line of input){
  let req
  try{req=JSON.parse(line)}catch{send({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}});continue}
  const id=req?.id??null,fail=(code,message)=>send({jsonrpc:'2.0',id,error:{code,message}})
  const result=v=>send({jsonrpc:'2.0',id,result:v})
  if(req?.jsonrpc!=='2.0'||typeof req.method!=='string'){fail(-32600,'Invalid request');continue}
  if(!Object.hasOwn(req,'id'))continue
  const p=req.params||{}
  if(req.method==='initialize'){
   const versions=['2025-11-25','2025-06-18','2025-03-26','2024-11-05']
   result({protocolVersion:versions.includes(p.protocolVersion)?p.protocolVersion:versions[0],capabilities:{tools:{}},serverInfo:{name:'swarmfx',version},instructions:'One local project. Start with swarmfx_read summary=true. Read before writing. Use a file revision, never a browser revision.'})
  }else if(req.method==='ping')result({})
  else if(req.method==='tools/list')result({tools:defs})
  else if(req.method==='tools/call'){
   const spec=defs.find(x=>x.name===p.name),args=p.arguments??{}
   if(!spec||!args||typeof args!=='object'||Array.isArray(args)||spec.inputSchema.required.some(k=>!Object.hasOwn(args,k))||Object.keys(args).some(k=>!Object.hasOwn(spec.inputSchema.properties,k))){fail(-32602,'Unknown tool or invalid arguments');continue}
   try{
    const value=await tool(p.name.slice('swarmfx_'.length),args)
    result({content:[{type:'text',text:JSON.stringify(value)}]})
   }catch(e){result({isError:true,content:[{type:'text',text:e.message}]})}
  }else fail(-32601,'Method not found')
 }
}
async function main(){
 if(!cmd||['--help','help','-h'].includes(cmd)){console.log(help);return}
 if(cmd==='--version'){console.log(version);return}
 if(cmd==='mcp'){if(!path||!/\.json$/i.test(path))throw Error('Provide a .swarmfx.json file');await serve();return}
 let input
 if(cmd==='apply'){
  let raw=arg('json')
  if(arg('actions'))raw=await fs.readFile(arg('actions'),'utf8')
  if(raw===undefined){raw='';process.stdin.setEncoding('utf8');for await(const part of process.stdin)raw+=part}
  input=JSON.parse(raw.replace(/^\uFEFF/,''))
 }
 send(await tool(cmd,{path:cmd==='catalog'?path:arg('path'),summary:flags.includes('--summary'),revision:arg('revision')||input?.revision,actions:Array.isArray(input)?input:input?.actions,dryRun:flags.includes('--dry-run'),id:arg('id'),material:arg('material'),node:arg('node'),query:arg('query'),scope:arg('scope')}))
}
main().catch(e=>{console.error('SwarmFX: '+e.message);process.exitCode=1})
