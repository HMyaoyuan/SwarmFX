import {hexRGB,hash} from './math.js'
import {population,bake,animated,has,kinds,shapes} from './model.js'
import {Flow} from './fluid.js'
import {evaluateScene} from './pipeline.js'
import {compute,render,computeFor} from './shaders.js'

export const camera=()=>({yaw:.25,pitch:.53,roll:.26,zoom:1,panX:0,panY:0,perspective:true})
export const scaleFor=(w,h,cam)=>Math.min(w/7.8,h/5.65)*cam.zoom
export function triangles(e){
  const corners=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]]
  const diamond=[[0,1,0],[0,-1,0],[.65,0,0],[0,0,.65],[-.65,0,0],[0,0,-.65]]
  if(e.model==='custom')return e.mesh
  return e.model==='cube'?[0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,3,7,6,3,6,2,0,4,7,0,7,3,1,2,6,1,6,5].flatMap(i=>corners[i].map(x=>x*.62)):[0,2,3,0,3,4,0,4,5,0,5,2,1,2,3,1,3,4,1,4,5,1,5,2].flatMap(i=>diamond[i])
}
function meshBuffer(e){
  const out=[],verts=triangles(e)
  for(let i=0;i<verts.length;i+=3)out.push(...verts.slice(i,i+3),.27+.73*((Math.floor(i/9)*7+3)%11)/10)
  return new Float32Array(out)
}
export function eventCount(e){return (e.receiver||has(e,'collision'))&&e.event!=='none'?e.eventCount:0}
export const forceIndices={gravity:1,vortex:2,drag:3,noise:4,collision:5,point:6}
export function uniform(e,t,w,h,dpr,cam,dt,total){
  const params=new Float32Array(64)
  const burst=e.burst/Math.max(1,e.burst+e.rate*e.life)
  const forces=forceIndices
  params.set([e._clock?.local??t-e.start,e.life,total,e.seed,has(e,'shape')?Object.keys(shapes).indexOf(e.shape):5,e.arms,e.twist,has(e,'motion')?e.spread:0,
    burst,+e.prewarm,Object.keys(kinds).indexOf(e.kind),0,has(e,'fluid')?e.fluid:0,e.floor,e.bounce,e.event==='death'?2:1,
    cam.yaw,cam.pitch,cam.roll,scaleFor(w,h,cam),w,h,Math.min(dpr*1.15,scaleFor(w,h,cam)/cam.zoom/95)**.85*cam.zoom,cam.perspective?.042:0,cam.panX*dpr,-cam.panY*dpr,e.trail,e.sharpness,
    dt,['age','radius','seed','time'].indexOf(e.colorBy),eventCount(e),(e.data?.length||0)/3,
    ...e.modules.filter(k=>forces[k]&&has(e,k)).map(k=>forces[k])])
  params.set([['soft','ring','spark','diamond','texture'].indexOf(e.material),e.rotation*Math.PI/180,e.uvSpin,Math.round(total/(eventCount(e)+1)*burst)],40)
  params.set([e.eventLife,e.eventSpeed,e.eventSize,0,...hexRGB(e.eventColor)],44)
  const tm=e.timing||{},clk=e._clock||{}
  params.set([clk.probability??1,tm.lifeRandom??0,tm.ageScale??1,tm.initialAge??0,tm.burstTime??0,+(tm.kill!==false),+!!clk.drain,clk.after??0],52)
  // Negative event code selects receiver-only slots. Four fractional bits carry the minimum count.
  if(e.receiver)params[15]=-params[15]-e.receiver.minimum/16
  params[11]=e.attractX||0;params[47]=e.attractY||0;params[51]=e.attractZ||0;params[39]=e.attraction||0
  params.set([Math.max(.001,e.attractRadius||420),e.falloff??.5,+(e.solve!==false),e.speedLimit||0],60)
  return params
}
// Full-size VFX masks are cached outside project snapshots. Old project files
// and the CPU renderer still use the embedded 96 px compatibility image.
const spriteMaps=new Map()
export function setSpriteMap(asset,texture){
 if(spriteMaps.has(asset.id)||!texture.isDataTexture)return
 const {width,height,data}=texture.image
 if(width!==height||![512,1024].includes(width))return
 const bytes=new Uint8Array(data.length).fill(255)
 for(let i=0;i<bytes.length;i+=4)bytes[i+3]=data[i+(asset.linear?0:3)]
 spriteMaps.set(asset.id,bytes)
}
export function retainSpriteMaps(active){
 for(const id of spriteMaps.keys())if(!active.has(id))spriteMaps.delete(id)
}
export function materialBytes(e){
 return e.texture?Uint8Array.from(atob(e.texture),ch=>ch.charCodeAt(0)):new Uint8Array(16)
}
export function sampleResult(e,index,data){
 const id=(index*13+e.seed*15901)>>>0,age=data[11],life=e.receiver?e.eventLife:e.life*(1-(e.timing?.lifeRandom||0)*hash(id+10))
 const present=age>=0
 return {emitter:e.id,index,attributes:{
    'Particles.ExecutionIndex':index,'Particles.ID':id,'Particles.UniqueID':id,'Particles.Random':hash(id+5),'Particles.MaterialRandom':hash(id+12),
    'Particles.Alive':+present,'Particles.NormalizedAge':present?age:null,'Particles.Age':present?age*life:null,
    'Particles.Lifetime':life,'Particles.Position':present?[...data.slice(0,3)]:null,
    'Particles.Color':present?[...data.slice(4,8)]:null,'Particles.Glowing':present?data[8]:null
 }}
}
export async function createGPU(device,format='rgba8unorm'){
  const shaders=[compute,render].map(code=>device.createShaderModule({code}))
  for(let shader of shaders){
    const errors=(await shader.getCompilationInfo()).messages.filter(x=>x.type==='error')
    if(errors.length)throw Error(errors.map(x=>x.lineNum+' '+x.message).join('\n'))
  }
  const sim=await device.createComputePipelineAsync({layout:'auto',compute:{module:shaders[0],entryPoint:'simulate'}})
  const pipelines={}
  for(const mode of ['add','normal']){
    const blend={color:{operation:'add',srcFactor:'src-alpha',dstFactor:mode==='add'?'one':'one-minus-src-alpha'},alpha:{operation:'add',srcFactor:'one',dstFactor:'one-minus-src-alpha'}}
    pipelines[mode]=await device.createRenderPipelineAsync({layout:'auto',vertex:{module:shaders[1],entryPoint:'vertex'},fragment:{module:shaders[1],entryPoint:'fragment',targets:[{format,blend}]},primitive:{topology:'triangle-list'}})
  }
  const U=GPUBufferUsage
  const buffer=(size,usage=U.STORAGE|U.COPY_DST)=>device.createBuffer({size:Math.max(size,16),usage})
  const bind=(pipeline,buffers)=>device.createBindGroup({layout:pipeline.getBindGroupLayout(0),entries:buffers.map((buffer,binding)=>({binding,resource:{buffer}}))})
  const layers=new Map()
  function drop(id){
    const obj=layers.get(id);if(!obj)return
    for(const v of obj.buffers)v.destroy()
    layers.delete(id)
  }
  const sims=new Map()
  function simFor(program){
    if(!program)return sim
    const key=program.parts.particleSpawn+'|'+program.parts.particleUpdate
    if(!sims.has(key)){
      if(sims.size>48)sims.delete(sims.keys().next().value)
      const module=device.createShaderModule({code:computeFor(program)})
      sims.set(key,device.createComputePipeline({layout:'auto',compute:{entryPoint:'simulate',module}}))
    }
    return sims.get(key)
  }
  function getLayer(e,n,lut){
    const pipeline=simFor(e._program),fx=e._program?.values(e)
    const full=e.material==='texture'&&spriteMaps.get(e.spriteAsset)
    const old=layers.get(e.id),key=[e.kind,e.blend,full?e.spriteAsset:'',full?.byteLength||0,e.model,e.mesh?.length,e.data?.length,!!e.texture,has(e,'fluid')].join('.')
    if(old&&old.key===key&&old.pipeline===pipeline&&old.fx?.size===(fx?.byteLength)&&n<=old.cap&&old.cap<Math.max(512,n*4)){
      if(fx)device.queue.writeBuffer(old.fx,0,fx)
      if(old.rev!==lut){device.queue.writeBuffer(old.tab,0,lut);if(e.data&&old.e.data!==e.data)device.queue.writeBuffer(old.data,0,new Float32Array(e.data));if(e.mesh&&old.e.mesh!==e.mesh)device.queue.writeBuffer(old.mesh,0,meshBuffer(e));if(e.texture&&old.texture!==e.texture){device.queue.writeBuffer(old.tex,0,full||materialBytes(e));old.texture=e.texture;}old.e=e;old.rev=lut}
      return old
    }
    drop(e.id)
    const cap=Math.ceil(n/128)*128,constants=buffer(256,U.UNIFORM|U.COPY_DST),tab=buffer(lut.byteLength),state=buffer(64*cap,U.STORAGE|U.COPY_SRC),
      flow=has(e,'fluid')?new Flow():null,grid=buffer(flow?.data.byteLength||16),data=buffer(e.data?.length*4||16),
      trail=buffer(e.kind==='ribbon'?cap*112:16),verts=meshBuffer(e),mesh=buffer(verts.byteLength),pixels=full||materialBytes(e),tex=buffer(pixels.byteLength)
    device.queue.writeBuffer(tex,0,pixels)
    device.queue.writeBuffer(tab,0,lut);device.queue.writeBuffer(mesh,0,verts)
    if(e.data)device.queue.writeBuffer(data,0,new Float32Array(e.data))
    const pipe=pipelines[e.blend]
    const input=fx?buffer(fx.byteLength):undefined
    if(fx)device.queue.writeBuffer(input,0,fx)
    const extra=fx?[input]:[]
    const obj={pipeline,fx:input,key,cap,constants,tab,state,flow,grid,data,pipe,mesh,tex,texture:e.texture,e,rev:lut,verts:e.kind==='mesh'?verts.length/4:e.kind==='ribbon'?36:6,
      compute:bind(pipeline,[constants,tab,state,grid,data,trail,...extra]),render:bind(pipe,[constants,state,trail,mesh,tex]),buffers:[constants,tab,state,grid,data,trail,mesh,tex,...extra]}
    layers.set(e.id,obj);return obj
  }
  return {layers,device,async inspect(id,index=0){
      const layer=layers.get(id)
      if(!layer||!Number.isInteger(index)||index<0||index>=layer.parentCount)throw Error('该发射器或粒子槽位在当前帧不可用')
      const read=buffer(64,U.COPY_DST|U.MAP_READ)
      try{
        const enc=device.createCommandEncoder()
        enc.copyBufferToBuffer(layer.state,(index*(eventCount(layer.e)+1)+(layer.e.receiver?1:0))*64,read,0,64)
        device.queue.submit([enc.finish()]);await read.mapAsync(GPUMapMode.READ)
        return sampleResult(layer.e,index,new Float32Array(read.getMappedRange()))
      }finally{read.destroy()}
    },dispose(){for(const id of layers.keys())drop(id)},
    draw(view,p,t,cam,w,h,dpr,dt,revision,solo,timer){
      ;({project:p,cam}=evaluateScene(p,t,dt,cam))
      const encoder=device.createCommandEncoder()
      const jobs=[],active=new Set()
      let count=0,capacity=0,clipped=false
      for(const e of p.emitters){
        if(solo&&solo!==e.id)continue
        const mult=eventCount(e)+1,wanted=population(e,t,p.quality)
        const cap=Math.floor(Math.min(1000000-capacity,e.kind==='mesh'?Math.floor(3000000/(triangles(e).length/3)):e.kind==='ribbon'?110000:1000000)/mult)
        const n=Math.min(wanted,cap)*mult
        if(wanted>cap)clipped=true
        if(!n)continue
        capacity+=n;active.add(e.id)
        const old=layers.get(e.id)
        const lut=old&&old.revision===revision&&!old.dynamic?old.rev:bake(e,p,t)
        const obj=getLayer(e,n,lut);obj.dynamic=animated(e);obj.revision=revision;obj.parentCount=n/mult;obj.e=e
        if(obj.flow){obj.flow.step(e,t);device.queue.writeBuffer(obj.grid,0,obj.flow.data)}
        device.queue.writeBuffer(obj.constants,0,uniform(e,t,w,h,dpr,cam,((obj.lastTime!=null&&Math.abs(t-obj.lastTime-dt)>.01)?-1:dt),n))
        obj.lastTime=t;obj.activeCount=n
        const pass=encoder.beginComputePass(timer?{timestampWrites:timer.begin(e.id)}:undefined)
        pass.setPipeline(obj.pipeline);pass.setBindGroup(0,obj.compute);pass.dispatchWorkgroups(Math.ceil(n/128));pass.end()
        jobs.push([obj,n]);count+=n/mult
      }
      for(const id of layers.keys())if(!active.has(id))drop(id)
      const pass=encoder.beginRenderPass({timestampWrites:timer?.begin(null),colorAttachments:[{view,loadOp:'clear',storeOp:'store',clearValue:[...hexRGB(p.background),1]}]})
      for(const [obj,n] of jobs){pass.setPipeline(obj.pipe);pass.setBindGroup(0,obj.render);pass.draw(obj.verts,n)}
      pass.end();timer?.resolve(encoder);device.queue.submit([encoder.finish()])
      return {count,capacity,clipped}
    }}
}

