// The CLI and stdio server share the editor's GPU simulation, materials,
// camera cuts and post-process passes. No DOM, display server or HTTP listener.
import {Buffer} from 'node:buffer'
import {setImmediate} from 'node:timers'
import {resolveReferences} from './user-schema.js'
import {createStage} from './stage.js'
import {camera as defaultCamera,createGPU,retainSpriteMaps,setSpriteMap} from './gpu.js'
import {activeLevel} from './authoring.js'
import {has} from './model.js'
import {parseAsset} from './content.js'
import {inspectOptions,metrics,renderOptions,videoOptions} from './render-options.js'
import {layerTarget,withoutLayer} from './layer-review.js'
import {particleTimer,readParticles} from './inspect-node.js'

async function nativeRuntime(){
 try{
  const [gpu,canvas]=await Promise.all([import('webgpu'),import('@napi-rs/canvas')])
  return {...gpu,...canvas}
 }catch(e){
  throw Error('Headless rendering requires webgpu@0.6.2 and @napi-rs/canvas@0.1.80 beside the CLI. Install the official npm bundle or run npm install --no-save --no-package-lock webgpu@0.6.2 @napi-rs/canvas@0.1.80 beside swarmfx.mjs. No browser is needed. '+e.message)
 }
}
function surface(width,height,device){
 const stub={addEventListener(){},removeEventListener(){}}
 let color,format
 const context={
  configure(config){
   color?.destroy();format=config.format
   if(!['rgba8unorm','bgra8unorm'].includes(format))throw Error('Unsupported surface format '+format)
   color=device.createTexture({size:[width,height],format,usage:GPUTextureUsage.COPY_SRC|GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING})
  },
  getCurrentTexture:()=>color,unconfigure(){color?.destroy();color=null}
 }
 const canvas={...stub,style:{},setAttribute(){},isConnected:true,getContext:()=>context,width,height,clientWidth:width,clientHeight:height,getRootNode:()=>stub,ownerDocument:stub}
 context.canvas=canvas
 const stride=Math.ceil(width*4/256)*256
 const read=device.createBuffer({size:stride*height,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
 return {canvas,dispose(){read.destroy();context.unconfigure()},async pixels(texture){
  const enc=device.createCommandEncoder()
  enc.copyTextureToBuffer({texture:texture||color},{buffer:read,bytesPerRow:stride},[width,height])
  device.queue.submit([enc.finish()])
  await read.mapAsync(GPUMapMode.READ)
  try{
   const raw=new Uint8Array(read.getMappedRange()),rgba=new Uint8ClampedArray(width*height*4)
   for(let y=0;y<height;y++)rgba.set(raw.subarray(y*stride,y*stride+width*4),y*width*4)
   if(!texture&&format==='bgra8unorm')for(let i=0;i<rgba.length;i+=4){
    const r=rgba[i];rgba[i]=rgba[i+2];rgba[i+2]=r
   }
   return rgba
  }finally{read.unmap()}
 }}
}
async function resources(project,files,levelView){
 const w=project.production,level=resolveReferences(activeLevel(w),project),cache=new Map(),needed=new Set()
 const sprites=new Set(project.emitters.filter(e=>e.spriteAsset&&e.material==='texture').map(e=>e.spriteAsset))
 if(levelView){
  for(const a of level.actors)if(a.asset)needed.add(a.asset)
  for(const m of w.materials)if(level.actors.some(a=>a.material===m.id)){
   for(const n of m.nodes)if(n.type==='TextureSample'&&n.value)needed.add(n.value)
  }
 }
 for(const id of new Set([...needed,...sprites])){
  const asset=w.assets.find(a=>a.id===id)
  if(!asset||!Object.hasOwn(files,id)||!Object.hasOwn(files[id],asset.file))throw Error('Missing embedded resource '+id+'. Save a self-contained .swarmfx.json file.')
  const bytes=Object.fromEntries(Object.entries(files[id]).map(([k,v])=>[k,Buffer.from(v,'base64')]))
  const data=await parseAsset(asset,bytes)
  if(sprites.has(id))setSpriteMap(asset,data.texture)
  cache.set(id,data)
 }
 return cache
}
function framing(stage,level){
 return level.actors.flatMap(actor=>{
  if(!['fx','model','rig','cache','sphere','plane','ring','cube','cone','cylinder'].includes(actor.kind))return []
  const obj=stage.objects.get(actor.id)
  if(!obj?.root.visible)return []
  const p=obj.root.position.clone().project(stage.camera)
  const onScreen=[p.x,p.y,p.z].every(n=>Math.abs(n)<=1)
  return [{id:actor.id,onScreen,x:+((p.x+1)/2).toFixed(4),y:+((1-p.y)/2).toFixed(4)}]
 })
}
function installGlobals(runtime,dawn,width,height){
 const restore=[]
 const put=(obj,key,value)=>{
  const prev=Object.getOwnPropertyDescriptor(obj,key)
  if(prev&&!prev.configurable)return
  restore.push(()=>{if(prev)Object.defineProperty(obj,key,prev);else delete obj[key]})
  Object.defineProperty(obj,key,{value,writable:true,configurable:true})
 }
 for(const [k,v] of Object.entries(runtime.globals))put(globalThis,k,v)
 const env={requestAnimationFrame:()=>0,cancelAnimationFrame(){},devicePixelRatio:1,innerWidth:width,innerHeight:height}
 put(globalThis,'self',env);put(globalThis,'window',env)
 put(globalThis,'ProgressEvent',class {})
 put(globalThis,'requestAnimationFrame',cb=>setImmediate(cb))
 put(globalThis,'createImageBitmap',async blob=>runtime.loadImage(Buffer.from(await blob.arrayBuffer())))
 put(globalThis,'OffscreenCanvas',class{constructor(w,h){return runtime.createCanvas(w,h)}})
 put(navigator,'gpu',dawn)
 // Some loaders log to stdout. Keep the JSON and JSON-RPC streams clean.
 put(console,'log',console.error)
 return ()=>{for(const fn of restore.reverse())fn()}
}
async function compareFrames(snapshot,{compare,...args}){
 const {project}=snapshot
 const {times,width,height,cols}=renderOptions(project,{...args,compare})
 const {title}=layerTarget(project,compare),alternate=withoutLayer(project,compare)
 // Run the same sequence twice from the same starting state, including fluid
 // history. A layer is muted only in the alternate in-memory project.
 const a=await renderProject(snapshot,args),b=await renderProject({...snapshot,project:alternate},args)
 const rt=await nativeRuntime(),row=height+24
 const canvas=rt.createCanvas(width*2,row*times.length),out=canvas.getContext('2d')
 const delta=times.map(()=>({})),caption=times.length>1?24:0
 out.fillStyle='#13161c';out.fillRect(0,0,canvas.width,canvas.height)
 out.font='13px sans-serif';out.fillStyle='#e0e7f2'
 for(const [col,result] of [a,b].entries()){
  const img=await rt.loadImage(result.png)
  for(let i=0;i<times.length;i++){
   const x=col*width,y=i*row,f=result.report.samples[i].frame
   out.drawImage(img,i%cols*width,Math.floor(i/cols)*(height+caption),width,height,x,y,width,height)
   out.fillText((col?'B   - '+compare:'A   Full')+'    /    F '+f+'    /    '+times[i].toFixed(4)+' s',x+7,y+height+16,width-14)
  }
 }
 for(let i=0;i<times.length;i++){
  const lhs=out.getImageData(0,i*row,width,height).data,rhs=out.getImageData(width,i*row,width,height).data
  let changed=0,error=0
  for(let n=0;n<lhs.length;n+=4){
   const r=Math.abs(lhs[n]-rhs[n]),g=Math.abs(lhs[n+1]-rhs[n+1]),b=Math.abs(lhs[n+2]-rhs[n+2])
   if(Math.max(r,g,b)>=4)changed++
   error+=r+g+b
  }
  delta[i]={time:times[i],frame:a.report.samples[i].frame,camera:a.report.samples[i].camera,changedPct:+(100*changed/(width*height)).toFixed(4),meanRgbDifference:+(error/(width*height*3)).toFixed(4),nearWhitePct:[a.report.samples[i].nearWhitePct,b.report.samples[i].nearWhitePct]}
 }
 return {png:canvas.toBuffer('image/png'),report:{...a.report,width:canvas.width,height:canvas.height,samples:delta,comparison:{target:compare,title,left:'full',right:'layer muted',threshold:4}}}
}
export async function renderProject({project,files,revision},args={},job={}){
 if(args.compare!==undefined&&!job.frame&&!job.inspect)return compareFrames({project,files,revision},args)
 const options=job.inspect?inspectOptions(project,args):job.frame?videoOptions(project,args):renderOptions(project,args)
 const {view,camera,width,height,times,cols,rows,fps}=options
 const still=!job.frame&&!job.inspect
 const rt=await nativeRuntime(),dawn=rt.create([]),restore=installGlobals(rt,dawn,width,height)
 const levelView=view==='level',level=activeLevel(project.production)
 const errors=[],ui={time:0},samples=[],caption=times.length>1?24:0
 let device,stage,target,screen,engine,assets,timer
 try{
  const adapter=await dawn.requestAdapter()
  if(!adapter)throw Error('No native WebGPU adapter. Check the local GPU driver. No image was produced.')
  const timestamps=job.inspect&&options.performance&&adapter.features.has('timestamp-query')
  device=await adapter.requestDevice(timestamps?{requiredFeatures:['timestamp-query']}:undefined)
  if(timestamps)timer=particleTimer(device,project.emitters.length)
  device.addEventListener('uncapturederror',e=>errors.push(e.error.message))
  const info={revision,backend:'WebGPU',device:adapter.info?.device||adapter.info?.description||'native'}
  const sheet=still?rt.createCanvas(cols*width,rows*(height+caption)):null,ctx=sheet?.getContext('2d')
  if(still){
   ctx.fillStyle='#13161c';ctx.fillRect(0,0,sheet.width,sheet.height)
   ctx.fillStyle='#e2e7ef';ctx.font='13px sans-serif'
  }
  const check=()=>{if(errors.length)throw Error('WebGPU render failed: '+errors[0])}
  assets=await resources(project,files,levelView)
  engine=await createGPU(device)
  target=device.createTexture({size:[width,height],format:'rgba8unorm',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC})
  if(!job.inspect)screen=surface(width,height,device)
  const st={p:project,rev:1}
  if(levelView){
   const app={st,ui,view:{engine:()=>engine},loadAsset:async a=>assets.get(a.id),assetFilter:a=>assets.has(a.id)}
   stage=await createStage(app,screen.canvas,{transform(){},pick(){},loaded(){},error:m=>errors.push(m)})
   stage.renderer.frameAutoUpdate=false
   stage.manual.evaluateSequence=true;stage.manual.grid=false;stage.setGizmo('select')
   if(!['cuts','editor'].includes(camera))stage.cameraView(camera)
  }
  const step=1/fps,cam=defaultCamera(),fluid=project.emitters.some(e=>has(e,'fluid'))
  const drawParticles=(t,dt,profile)=>engine.draw(target.createView(),project,t,cam,width,height,1,dt,1,undefined,profile)
  let last=-1,layout='',peakSlots=0,limited=false,steps=0
  const warmupStart=performance.now()
  for(const time of [...new Set(times)].sort((a,b)=>a-b)){
   ui.time=time
   // Stateful fluid offsets need history. Analytic emitters can seek directly.
   if(fluid)for(let tick=Math.max(0,Math.floor(last*fps)+1);tick/fps<time-1e-7;tick++){
    const now=tick/fps
    drawParticles(now,last<0?0:now-last);last=now;steps++
    if(tick%32===31)await device.queue.onSubmittedWorkDone()
   }
   if(job.inspect)await device.queue.onSubmittedWorkDone()
   const start=performance.now(),stats=drawParticles(time,fluid&&last>=0?time-last:step,timer);last=time
   peakSlots=Math.max(peakSlots,stats.capacity);limited||=stats.clipped
   if(job.inspect){
    await device.queue.onSubmittedWorkDone();check()
    const drawn=performance.now(),report={...info,time,frame:+(time*fps).toFixed(5),fps,slots:stats.capacity,parents:stats.count,limited}
    if(options.particles)report.particles=await readParticles(engine,project,options)
    check()
    const ms=t=>+t.toFixed(3)
    if(options.performance)report.performance={scope:'Wall time, one particle simulation and particle pass including queue wait. Excludes Level, encoding and device creation.',resolution:[width,height],historySteps:steps,historyMs:ms(start-warmupStart),simulateAndDrawMs:ms(drawn-start),readbackAndReduceMs:options.particles?ms(performance.now()-drawn):0}
    if(options.performance)report.performance.gpu=timer?await timer.values():null
    check()
    return report
   }
   let cameraId=null
   if(stage){
    const cut=level.movie?.cuts.findLast(c=>c.time<=time)
    stage.manual.cameraCuts=camera==='cuts'&&!!cut
    cameraId=camera==='cuts'?cut?.id??null:camera==='editor'?null:camera
    // First draw allocates GPU buffers, then upload the exact particle state.
    // Repeat the stage only, never the simulation at a frozen time.
    const key=JSON.stringify([...engine.layers].map(([k,l])=>[k,l.cap,l.key]))
    const passes=layout===''?3:layout!==key?2:1
    layout=key
    for(let i=0;i<passes;i++){
     stage.renderer.updateFrame(step);stage.render()
     await device.queue.onSubmittedWorkDone();await new Promise(resolve=>setImmediate(resolve));check()
    }
   }
   const rgba=await screen.pixels(levelView?null:target)
   check()
   if(job.frame){await job.frame(rgba,time,cameraId);continue}
   const report={time,frame:+(time*fps).toFixed(5),camera:cameraId,particleSlots:stats.count,limited:stats.clipped,...metrics(rgba)}
   if(stage)report.actorOrigins=framing(stage,level)
   for(const [i,t] of times.entries())if(t===time){
    const x=i%cols*width,y=Math.floor(i/cols)*(height+caption)
    ctx.putImageData(new rt.ImageData(rgba,width,height),x,y)
    if(caption)ctx.fillText(time.toFixed(3)+' s   /   '+(cameraId??(levelView?'Editor':'Particles')),x+8,y+height+16,width-12)
    samples[i]=report
   }
  }
  if(job.frame)return {...info,view,level:level.id,projectFps:fps,width,height,peakSlots,limited}
  const png=sheet.toBuffer('image/png')
  const report={...info,view,level:level.id,fps,width:sheet.width,height:sheet.height,frameSize:[width,height],samples}
  return {report,png}
 }finally{
  try{
   timer?.dispose();stage?.renderer.dispose();engine?.dispose();target?.destroy();screen?.dispose()
   for(const data of assets?.values()||[])data.texture?.dispose()
   retainSpriteMaps(new Set());device?.destroy()
  }finally{restore()}
 }
}
