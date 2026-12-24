import {eventCount} from './gpu.js'

// Pass timestamps exclude upload, queue wait, readback and CPU setup. Some
// adapters quantize timestamps or do not expose the optional feature.
export function particleTimer(device,emitters){
 if(!device.features.has('timestamp-query'))return null
 const count=2*(emitters+1),ids=[]
 const querySet=device.createQuerySet({type:'timestamp',count})
 const resolved=device.createBuffer({size:count*8,usage:GPUBufferUsage.QUERY_RESOLVE|GPUBufferUsage.COPY_SRC})
 const read=device.createBuffer({size:count*8,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
 return {
  begin(id){
   const start=2*ids.length
   ids.push(id)
   return {querySet,beginningOfPassWriteIndex:start,endOfPassWriteIndex:start+1}
  },
  resolve(cmd){
   cmd.resolveQuerySet(querySet,0,ids.length*2,resolved,0)
   cmd.copyBufferToBuffer(resolved,0,read,0,ids.length*16)
  },
  async values(){
   await read.mapAsync(GPUMapMode.READ)
   const ticks=new BigUint64Array(read.getMappedRange())
   const values=ids.map((id,i)=>({id,ms:Number(ticks[i*2+1]-ticks[i*2])/1e6}))
   const draw=values.pop()
   return {particleDrawMs:draw.ms,computeMs:+values.reduce((s,v)=>s+v.ms,0).toFixed(6),emitters:values}
  },
  dispose(){read.destroy();resolved.destroy();querySet.destroy()}
 }
}

// GPU state uses four vec4s per slot. Copy only the active span of the selected
// layers in one submission, then reduce directly on mapped memory. No JSON dump.
const rounded=x=>Number.isFinite(x)?+x.toFixed(5):null
function summarize(e,layer,data,count){
 let alive=0,drawable=0,invalid=0
 const samples=[],min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity]
 const stride=eventCount(e)+1,slots=layer?.activeCount??0
 for(let i=0;i<slots;i++){
  const j=i*16,age=data[j+11],size=data[j+3],alpha=data[j+7],child=i%stride
  // Legacy secondary event slots keep parent age outside their actual lifetime.
  if(age<0||child&&!e.receiver&&size===0&&alpha===0)continue
  if(!Number.isFinite(data[j]+data[j+1]+data[j+2]+age+size+alpha+data[j+4]+data[j+5]+data[j+6])){invalid++;continue}
  alive++
  if(size>0&&alpha>0)drawable++
  for(let k=0;k<3;k++){
   min[k]=Math.min(min[k],data[j+k]);max[k]=Math.max(max[k],data[j+k])
  }
  if(samples.length<count)samples.push({slot:i,parent:Math.floor(i/stride),child,position:Array.from(data.subarray(j,j+3),rounded),size:rounded(size),rgba:Array.from(data.subarray(j+4,j+8),rounded),normalizedAge:rounded(age),glow:rounded(data[j+8])})
 }
 return {id:e.id,slots,alive,drawable,invalid,bounds:alive?[min.map(rounded),max.map(rounded)]:null,samples}
}
export async function readParticles(engine,project,options){
 const {device,layers}=engine
 let size=0
 const jobs=project.emitters.filter(e=>!options.emitter||e.id===options.emitter).map(e=>{
  const layer=layers.get(e.id),offset=size
  size+=(layer?.activeCount||0)*64
  return {layer,offset,e:layer?.e??e}
 })
 let read
 try{
  if(size){
   read=device.createBuffer({size,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
   const cmd=device.createCommandEncoder()
   for(const {layer,offset} of jobs)if(layer)cmd.copyBufferToBuffer(layer.state,0,read,offset,layer.activeCount*64)
   device.queue.submit([cmd.finish()])
   await read.mapAsync(GPUMapMode.READ)
  }
  const bytes=read?.getMappedRange()
  const emitters=jobs.map(({layer,offset,e})=>summarize(e,layer,layer?new Float32Array(bytes,offset,layer.activeCount*16):null,options.samples))
  const total=k=>emitters.reduce((n,r)=>n+r[k],0)
  return {space:'particle local, Y up',slots:total('slots'),alive:total('alive'),drawable:total('drawable'),invalid:total('invalid'),emitters}
 }finally{read?.destroy()}
}
