import fs from 'node:fs/promises'
import {createInterface} from 'node:readline'
import {resolve,basename,extname} from 'node:path'
import {randomUUID} from 'node:crypto'
import {limits} from './src/agent-catalog.js'
import {activeLevel} from './src/authoring.js'
import {Studio,catalog} from './src/actions.js'
import {preset} from './src/model.js'
import {describeStack,stackReview} from './src/layer-review.js'
import {layeredExample} from './src/layer-example.js'
import {impactExample} from './src/impact-example.js'
import {productionExample} from './src/example.js'
import {describeDetails} from './src/detail-rules.js'
import {prepareVfx} from './src/vfx-materials.js'
import {provideVfx,bytesFor,isLibraryTexture} from './src/vfx-media.js'
import {revisionOf,decodeProject,encodeProject,toBase64,limit} from './src/project-file.js'
provideVfx(folder=>typeof SWARMFX_PACKS==='undefined'?fs.readFile(new URL('./resources/vfx/'+folder+'.zip',import.meta.url)):Buffer.from(SWARMFX_PACKS[folder],'base64'))

const version='1.4.0'
const [cmd,path,...flags]=process.argv.slice(2)
const arg=k=>flags.includes('--'+k)?flags[flags.indexOf('--'+k)+1]:undefined
const send=v=>process.stdout.write(JSON.stringify(v)+'\n')
const help=`SwarmFX ${version}  |  Node.js 22+  |  Local files only
Create and deliver a local .swarmfx.json with CLI or stdio MCP. No browser, UE installation or desktop clicks required.
  swarmfx init scene.swarmfx.json [--preset production|impact|layered|stack|galaxy|orb|fire|smoke|shards|ribbons|basic]
  swarmfx read scene.swarmfx.json [--path /emitters/0 | --summary]
  swarmfx stack scene.swarmfx.json [--emitter em1] [--instance grain]
  Refine existing layers before creating emitters. See catalog /layers/example. Give each layer a label and note.
  swarmfx check scene.swarmfx.json
  swarmfx catalog [/workflow | /limits | /production/actions | /fields | /vfx | --all]
  swarmfx import scene.swarmfx.json --file model.glb --id model1 --revision <sha256> [--dry-run]
  swarmfx render scene.swarmfx.json --time 0.4,1,1.5 --out review.png
    [--frame 12,24 instead of --time] [--camera cuts|editor|<id>] [--view level|particles] [--width 960 --height 540]
  swarmfx render scene.swarmfx.json --around 26 --compare em1/grain --width 480 --height 270 --out ab.png
  swarmfx render scene.swarmfx.json --range 0:6 --fps 60 --output demo.mp4
    --output aliases --out. Ranges are in seconds, end exclusive. MP4 needs FFmpeg with libx264.
  swarmfx inspect scene.swarmfx.json --time 2.6 --particles --performance [--emitter em1] [--samples 1]
    Use --frame instead of --time to address a project frame. Counts and samples come from GPU storage.
  swarmfx details scene.swarmfx.json [--id <actor>] [--material <id>] [--query <term>]
  swarmfx apply scene.swarmfx.json --revision <sha256> [--actions edits.json | --json '[...]'] [--dry-run]
  swarmfx undo scene.swarmfx.json --revision <sha256>
  swarmfx mcp scene.swarmfx.json
Without --actions/--json, apply reads a JSON array or {revision,actions} from stdin.
The server accepts only this project. It never starts an HTTP listener.
Use --preset basic for a new effect. Read a fresh revision before each write. The previous version is saved as .bak.
check validates data. render produces actual WebGPU pixels using optional native dependencies.
Agent guide: https://vfx.swarming.cn/llms.txt`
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
function summary(p){
 const level=activeLevel(p.production)
 return {name:p.name,duration:p.duration,emitters:p.emitters.map(({id,name,receiver,start,end,scripts})=>({id,name,receiver,start,end,layers:scripts.map(s=>s.id)})),
  level:level.id,actors:level.actors.map(({id,name,kind})=>({id,name,kind})),
  sequencer:{fps:p.sequence.fps,range:level.movie?.range??[0,p.duration],cuts:level.movie?.cuts||[],marks:level.movie?.marks||[],tracks:level.tracks.length,particleTracks:p.sequence.tracks.length},
  materials:p.production.materials.map(({id,name,parent})=>({id,name,parent})),assets:p.production.assets.map(({id,name,kind})=>({id,name,kind}))}
}
async function importAsset(studio,files,a){
 if(!a.file||!a.assetId)throw Error('import requires --file and --id')
 const name=basename(a.file),ext=extname(name).slice(1).toLowerCase()
 const kind=Object.keys(limits.assetFormats).find(k=>limits.assetFormats[k].includes(ext))
 if(!kind)throw Error('Use a self-contained file from catalog /limits/assetFormats')
 const stat=await fs.lstat(a.file)
 if(!stat.isFile()||!stat.size||stat.size>limit*.75)throw Error('Expected a nonempty regular asset up to 96 MiB')
 const asset={file:name,name,id:a.assetId,kind}
 studio.apply([{op:'assetFile',asset}],'CLI import')
 files[asset.id]={[name]:await fs.readFile(a.file,'base64')}
}
function renderFlags(){
 const opts={}
 for(let i=0;i<flags.length;i+=2){
  const name=flags[i]==='--output'?'out':flags[i].replace(/^--/,''),value=flags[i+1]
  if(!value||value.startsWith('--')||!flags[i].startsWith('--')||!['time','frame','view','camera','width','height','out','range','fps','compare','around'].includes(name))throw Error('Invalid render option '+flags[i])
  const key=['time','frame'].includes(name)?name+'s':name
  if(Object.hasOwn(opts,key))throw Error('Use a single --'+name+' with comma-separated samples')
  if(key==='times'||key==='frames')opts[key]=value.split(',').map(s=>s.trim()?Number(s):NaN)
  else if(key==='range')opts.range=value.split(':').map(s=>s.trim()?Number(s):NaN)
  else opts[key]=['width','height','fps','around'].includes(key)?Number(value):value
 }
 const ext=opts.range?'.mp4':'.png'
 if(!opts.out||extname(opts.out).toLowerCase()!==ext)throw Error('Use --output <new-file'+ext+'>. MP4 requires --range START:END.')
 if(!opts.range&&opts.fps!==undefined)throw Error('--fps requires --range')
 return opts
}
function inspectFlags(){
 const opts={}
 for(let i=0;i<flags.length;i++){
  const flag=flags[i],key=flag.slice(2)
  if(!flag.startsWith('--')||!['particles','performance','time','frame','samples','emitter'].includes(key)||Object.hasOwn(opts,key))throw Error('Invalid inspect option '+flag)
  if(['particles','performance'].includes(key)){opts[key]=true;continue}
  const value=flags[++i]
  if(!value?.trim()||value.startsWith('--'))throw Error('Missing argument for '+flag)
  opts[key]=key==='emitter'?value:Number(value)
 }
 return opts
}
async function tool(name,a={}){
 if(name==='catalog'){
  const c=catalog()
  return a.all?c:a.path?pointer(c,a.path):{sections:Object.keys(c),usage:'Index only. Use catalog /workflow, catalog /stack, catalog /layers, catalog /limits, catalog /production/actions or catalog --all.',examples:c.examples,eventHandler:c.eventHandler}
 }
 if(!path||!/\.json$/i.test(path))throw Error('Select one .swarmfx.json file')
 const f=resolve(path)
 if(name==='init'){
  const k=arg('preset')||'production'
  if(!['production','impact','layered','stack'].includes(k)&&!catalog().presets.includes(k))throw Error('Unknown preset')
  const project=new Studio(k==='production'?productionExample():k==='impact'?impactExample():['stack','layered'].includes(k)?layeredExample(k==='stack'):preset(k)).p
  const data=encodeProject(project)
  await fs.writeFile(f,data,{flag:'wx',mode:0o600})
  return {file:basename(f),revision:await revisionOf(data),...summary(project)}
 }
 const before=await snapshot(f),{project,revision,files}=before
 if(name==='stack')return {revision,...describeStack(project,a)}
 if(name==='read')return {revision,data:a.summary?summary(project):pointer(project,a.path)}
 if(name==='check'){
  const assetIds=new Set(project.production.assets.filter(a=>a.kind==='texture').map(a=>a.id))
  const missing=project.production.materials.flatMap(m=>m.nodes.filter(n=>n.type==='TextureSample'&&n.value&&!assetIds.has(n.value)).map(n=>m.id+'/'+n.id+' -> '+n.value))
  const absent=project.production.assets.filter(a=>!Object.hasOwn(files,a.id)).map(a=>a.id)
  if(missing.length||absent.length)throw Error('Unresolved asset references: '+[...missing,...absent].join(', '))
  return {valid:true,revision,...summary(project),embeddedAssets:Object.keys(files).length,review:stackReview(project),visualCheck:'Not rendered. Use render or swarmfx_render for actual pixels.'}
 }
 if(name==='render'||name==='inspect'){
  if(a.revision!==undefined&&a.revision!==revision)throw Error('Revision conflict. Read the project again.')
  if(name==='render'&&a.range){
   const {exportMovie}=await import('./src/video-node.js')
   return exportMovie(before,a,resolve(a.out))
  }
  const {renderProject}=await import('./src/render-node.js')
  return renderProject(before,a,{inspect:name==='inspect'})
 }
 if(name==='details')return {revision,data:describeDetails(project.production,a)}
 if(!['apply','undo','import'].includes(name))throw Error('Unknown command. Use --help')
 if(a.revision!==revision)throw Error('Revision conflict. Read the project again.')
 let text,review
 if(name==='undo')text=(await snapshot(f+'.bak')).text
 else{
  const studio=new Studio(project)
  if(name==='import')await importAsset(studio,files,a)
  else{
   if(!Array.isArray(a.actions)||!a.actions.length||a.actions.length>100)throw Error('Expected 1–100 actions')
   await prepareVfx(a.actions)
   studio.apply(a.actions,'CLI')
   review=stackReview(studio.p,a.actions)
  }
  for(const asset of studio.p.production.assets)if(isLibraryTexture(asset)&&!Object.hasOwn(files,asset.id)){
   files[asset.id]={[asset.file]:toBase64(await bytesFor(asset.library))}
  }
  text=encodeProject(studio.p,files)
  decodeProject(text)
 }
 const changed=text!==before.text
 if(changed&&!a.dryRun)await replace(f,before,text)
 return {ok:true,changed,dryRun:!!a.dryRun,...(review&&Object.keys(review).length?{review}:{}),revision:a.dryRun?revision:await revisionOf(text)}
}
const str={type:'string'},bool={type:'boolean'}
const def=(name,description,properties,required=[])=>({name:'swarmfx_'+name,description,inputSchema:{type:'object',properties,required,additionalProperties:false},annotations:{readOnlyHint:!['apply','undo'].includes(name)}})
const defs=[
 def('read','Read a fresh file revision and project, summary or JSON Pointer. Opaque asset bytes are omitted.',{path:str,summary:bool}),
 def('stack','Read per-stage execution order for all modules, artistic notes, connections and keys. Use stackMove for reordering. Supply emitter and instance for one layer. Inspect this before adding an emitter.',{emitter:str,instance:str}),
 def('catalog','List sections or read a JSON Pointer such as /workflow, /limits, /fields, /production/actions or /vfx.',{path:str,all:bool}),
 def('details','Inspect properties, conditions and preview support for one actor or material.',{id:str,material:str,node:str,scope:str,query:str}),
 def('check','Validate the bound local project and embedded resources. Use swarmfx_render for visual checks.',{}),
 def('inspect','Inspect live GPU particle slots, bounds and samples. Choose seconds or one project frame. Performance reports elapsed wall time for the particle pass.',{revision:str,time:{type:'number',minimum:0},frame:{type:'integer',minimum:0},particles:bool,performance:bool,emitter:str,samples:{type:'integer',minimum:0,maximum:8}}),
 def('render','Render the bound project locally to a PNG returned inline. Defaults to Level with Sequencer camera cuts. Use times in seconds or frames at project FPS. Use around for adjacent frames, compare="em1/grain" for a read-only A/B bypass. No filesystem output.',{revision:str,around:{type:'integer',minimum:0},compare:str,times:{type:'array',items:{type:'number',minimum:0},minItems:1,maxItems:12},frames:{type:'array',items:{type:'integer',minimum:0},minItems:1,maxItems:12},camera:str,view:{type:'string',enum:['level','particles']},width:{type:'integer',minimum:64,maximum:1920},height:{type:'integer',minimum:64,maximum:1920}}),
 def('apply','Validate 1–100 actions. Use explicit emitter ids and the last file revision. Set dryRun to preview. Review shared controls and similar sources. Use layerKey for one frame.',{revision:str,actions:{type:'array',items:{type:'object'},minItems:1,maxItems:100},dryRun:bool},['actions','revision']),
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
   result({protocolVersion:versions.includes(p.protocolVersion)?p.protocolVersion:versions[0],capabilities:{tools:{}},serverInfo:{name:'swarmfx',version},instructions:'Use this bound file directly. No browser connection required. Start with swarmfx_read summary=true and swarmfx_stack. Refine one emitter with named layers and shared curves, inspect adjacent frames and compare each layer. See swarmfx_catalog path=/layers. Use dryRun then apply with the file revision, check, swarmfx_inspect for GPU state, and swarmfx_render to verify shots. Use the local CLI for MP4.'})
  }else if(req.method==='ping')result({})
  else if(req.method==='tools/list')result({tools:defs})
  else if(req.method==='tools/call'){
   const spec=defs.find(x=>x.name===p.name),args=p.arguments??{}
   if(!spec||!args||typeof args!=='object'||Array.isArray(args)||spec.inputSchema.required.some(k=>!Object.hasOwn(args,k))||Object.keys(args).some(k=>!Object.hasOwn(spec.inputSchema.properties,k))){fail(-32602,'Unknown tool or invalid arguments');continue}
   try{
    const value=await tool(p.name.slice('swarmfx_'.length),args)
    if(p.name==='swarmfx_render')result({content:[{type:'text',text:JSON.stringify(value.report)},{type:'image',mimeType:'image/png',data:value.png.toString('base64')}]})
    else result({content:[{type:'text',text:JSON.stringify(value)}]})
   }catch(e){result({isError:true,content:[{type:'text',text:e.message}]})}
  }else fail(-32601,'Method not found')
 }
}
async function main(){
 if(!cmd||['--help','help','-h'].includes(cmd)){console.log(help);return}
 if(cmd==='--version'){console.log(version);return}
 if(cmd==='mcp'){if(!path||!/\.json$/i.test(path))throw Error('Provide a .swarmfx.json file');await serve();return}
 if(cmd==='stack'){send(await tool('stack',{emitter:arg('emitter'),instance:arg('instance')}));return}
 if(cmd==='inspect'){send(await tool('inspect',inspectFlags()));return}
 if(cmd==='render'){
  const opts=renderFlags(),file=resolve(opts.out)
  if(opts.range){send(await tool('render',opts));return}
  const {report,png}=await tool('render',opts)
  await fs.writeFile(file,png,{flag:'wx',mode:0o600})
  send({...report,file});return
 }
 let input
 if(cmd==='apply'){
  let raw=arg('json')
  if(arg('actions'))raw=await fs.readFile(arg('actions'),'utf8')
  if(raw===undefined){raw='';process.stdin.setEncoding('utf8');for await(const part of process.stdin)raw+=part}
  input=JSON.parse(raw.replace(/^\uFEFF/,''))
 }
 send(await tool(cmd,{all:cmd==='catalog'&&path==='--all',file:arg('file'),assetId:arg('id'),path:cmd==='catalog'?path:arg('path'),summary:flags.includes('--summary'),revision:arg('revision')||input?.revision,actions:Array.isArray(input)?input:input?.actions,dryRun:flags.includes('--dry-run'),id:arg('id'),material:arg('material'),node:arg('node'),query:arg('query'),scope:arg('scope')}))
}
main().catch(e=>{console.error('SwarmFX: '+e.message);process.exitCode=1})
