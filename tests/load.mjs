import {sequenceExample} from '../src/example.js'
import {Studio} from '../src/actions.js'
import {examples} from '../src/modules.js'
import {create,globals} from 'webgpu'
import {camera,createGPU} from '../src/gpu.js'
import {emitter,preset,validate} from '../src/model.js'
import assert from 'node:assert/strict'
import fs from 'node:fs'
Object.assign(globalThis,globals)
const instance=create([]),ad=await instance.requestAdapter(),dev=await ad.requestDevice(),errors=[]
globalThis.dawn={instance,ad,dev}
dev.addEventListener('uncapturederror',e=>{errors.push(e.error.message);console.error(e.error.message)})
const gpu=await createGPU(dev),w=1280,h=720
const dest=dev.createTexture({size:[w,h],format:'rgba8unorm',usage:GPUTextureUsage.RENDER_ATTACHMENT})
const benchmark={device:ad.info.device,driver:ad.info.description,resolution:[w,h],frames:30,cases:[]}
let revision=0
function draw(p,t){
  return gpu.draw(dest.createView(),p,t,camera(),w,h,1,1/60,revision)
}
async function stateOf(key,n){
  const read=dev.createBuffer({size:n*64,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
  const enc=dev.createCommandEncoder()
  enc.copyBufferToBuffer(gpu.layers.get(key).state,0,read,0,n*64)
  dev.queue.submit([enc.finish()]);await read.mapAsync(GPUMapMode.READ)
  const arr=new Float32Array(read.getMappedRange()).slice()
  read.unmap();read.destroy();return arr
}
try{
 const p=preset('basic')
 p.emitters=[emitter({id:'event',modules:['spawn','shape','motion','collision','size','color','render'],rate:0,burst:8,life:1,event:'death',eventCount:3,eventSize:3,eventColor:'#33dd77'})]
 revision++;draw(p,.9)
 const before=await stateOf('event',32)
 assert.ok(before[3]>0&&before[19]===0)
 draw(p,1.12);const after=await stateOf('event',32)
 assert.ok(after[3]===0&&after[19]>0&&after[23]>0)
 assert.ok(after.every(Number.isFinite))
 const f=validate(preset('smoke'));revision++
 for(let i=0;i<6;i++)draw(f,1+i/60)
 const fluid=await stateOf('em1',512)
 assert.ok(fluid.some((v,i)=>(i%16===13)&&Math.abs(v)>1e-5))
 const mesh=validate(preset('basic'));Object.assign(mesh.emitters[0],{kind:'mesh',model:'custom',mesh:[0,0,0,1,0,0,1,1,1],shape:'data',data:[.1,.2,.4,.7,-.5,-.2]})
 revision++;draw(mesh,1.5);await dev.queue.onSubmittedWorkDone()
 for(const material of ['diamond','spark','ring','texture']){
   const p=preset('basic')
   Object.assign(p.emitters[0],{texture:btoa('a'.repeat(96*96*4)),material,rotation:45,uvSpin:1.8})
   revision++;draw(validate(p),1.5);await dev.queue.onSubmittedWorkDone()
 }
 const studio=new Studio(preset('basic'))
 studio.apply([{op:'set',values:{burst:8,rate:0,life:2}},{op:'user',name:'Gain',value:.7},
  {op:'defineModule',module:{id:'spawn',name:'方向',stage:'particleSpawn',source:examples.particleSpawn+'\nParticles.Custom0.xy = vec2(0.35, 0.7)'}},{op:'instance',script:'spawn',instance:'sp'},
  {op:'defineModule',module:{id:'mod',name:'振荡',stage:'particleUpdate',source:examples.particleUpdate+'\nParticles.Position.y = Emitter.LoopedAge + Module.Amplitude\nlet float Mult = Particles.Custom0.y / 0.7\nParticles.Color.g = User.Gain * Local.Mult\nParticles.SpriteSize = vec2(3, 5)'}},
  {op:'instance',script:'mod',instance:'m',inputs:{Amplitude:2.5}},{op:'duplicate'},{op:'instance',instance:'m',inputs:{Amplitude:7}}])
 revision++;draw(studio.p,1.25)
 for(const [i,e] of studio.p.emitters.entries()){
   const a=await stateOf(e.id,8)
   assert.ok(a.every(Number.isFinite))
   assert.equal(a[1],(i?7:2.5)+1.25)
   assert.ok(Math.abs(a[5]-.7)<1e-5)
   assert.equal(a[3],5)
   const v=(await gpu.inspect(e.id,2)).attributes
   assert.equal(v['Particles.Age'],1.25)
   assert.equal(v['Particles.NormalizedAge'],.625)
   assert.equal(v['Particles.Position'][1],a[1])
   await assert.rejects(gpu.inspect(e.id,8))
 }
 studio.apply([{op:'timing',values:{probability:0}}]);revision++;draw(studio.p,1.25)
 assert.equal((await stateOf(studio.selected,8))[3],0)
 const timed=new Studio(preset('basic'))
 timed.apply([{op:'timing',values:{duration:1,loop:'once',response:'complete'}},{op:'set',values:{rate:0,burst:8,life:2}}])
 revision++;draw(timed.p,1.25)
 assert.equal((await gpu.inspect(timed.selected,1)).attributes['Particles.Age'],1.25)
 timed.apply([{op:'timing',values:{response:'kill'}}])
 revision++;draw(timed.p,1.25)
 await assert.rejects(gpu.inspect(timed.selected,1))
 timed.apply([{op:'timing',values:{response:'complete',burstTime:.2,ageScale:.5,initialAge:.1}}])
 revision++;draw(timed.p,.1);assert.equal((await gpu.inspect(timed.selected,1)).attributes['Particles.Alive'],0)
 draw(timed.p,.8);assert.ok(Math.abs((await gpu.inspect(timed.selected,1)).attributes['Particles.Age']-.5)<1e-5)
 console.log('GPU readback verified: shared Module, two instances, age, position, color, size, probability')
 const demo=sequenceExample()
 revision++;draw(demo,1.85)
 for(const e of demo.emitters){
  const frame=await stateOf(e.id,32)
  assert.ok(frame.every(Number.isFinite))
  assert.ok(frame.some((v,i)=>i%16===3&&v>0))
 }
 console.log('Sequencer demo verified: custom programs, ribbon, camera and owner tracks')
 for(const n of [1e5,1e6]){
   const p=preset('basic')
   p.emitters=Array.from({length:n===1e6?2:1},(_,i)=>emitter({id:'stress'+i,rate:n===1e6?25000:5000,seed:102+i,shape:'galaxy',radius:3,size:1.2,life:20}))
   revision++
   for(let j=0;j<5;j++)assert.equal(draw(p,1+j/60).count,n)
   await dev.queue.onSubmittedWorkDone()
   const start=performance.now()
   for(let j=0;j<benchmark.frames;j++){draw(p,2+j/60);if(j%3===2)await dev.queue.onSubmittedWorkDone()}
   await dev.queue.onSubmittedWorkDone()
   const elapsed=performance.now()-start
   benchmark.cases.push({slots:n,msPerFrame:+(elapsed/benchmark.frames).toFixed(3)})
 }
 assert.deepEqual(errors,[])
 console.log(JSON.stringify(benchmark))
 fs.mkdirSync('test-output',{recursive:true})
 fs.writeFileSync('test-output/benchmark.json',JSON.stringify(benchmark,null,2))
}finally{
 gpu.dispose();dest.destroy();dev.destroy();delete globalThis.dawn
}

