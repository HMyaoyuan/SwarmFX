import assert from 'node:assert/strict'
import {create,globals} from 'webgpu'
import {createCanvas} from '@napi-rs/canvas'
import {createCPU} from '../src/cpu.js'
import fs from 'node:fs'
import {Studio} from '../src/actions.js'
import {emitter,preset,validate,enums,groups,dynamic,bake,sampleTable} from '../src/model.js'
import {camera,createGPU} from '../src/gpu.js'
import {examples,stages,attributes,scriptOps,cpuParticle} from '../src/modules.js'
import {evaluateScene} from '../src/pipeline.js'
import {functions} from '../src/links.js'
import {curveTemplates} from '../src/curve-presets.js'
Object.assign(globalThis,globals)
const dawn=create([]),adapter=await dawn.requestAdapter(),device=await adapter.requestDevice()
const errors=[],rows=[]
device.addEventListener('uncapturederror',e=>errors.push(e.error.message))
const gpu=await createGPU(device),size=128
const dest=device.createTexture({size:[size,size],format:'rgba8unorm',usage:GPUTextureUsage.RENDER_ATTACHMENT})
const read=device.createBuffer({size:64*32,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
let revision=0
function prepare(overrides={}){
 const p=preset('basic')
 p.emitters=[emitter({id:'test',rate:0,burst:32,prewarm:false,life:2,modules:Object.keys(groups).filter(k=>k!=='fluid'),...overrides})]
 return new Studio(p)
}
async function check(s,group,key,t=.8){
 const p=validate(s.p)
 const n=gpu.draw(dest.createView(),p,t,camera(),size,size,1,1/60,++revision)
 assert.ok(n.count>=32,group+key)
 const enc=device.createCommandEncoder()
 enc.copyBufferToBuffer(gpu.layers.get('test').state,0,read,0,32*64)
 device.queue.submit([enc.finish()]);await read.mapAsync(GPUMapMode.READ)
 const v=new Float32Array(read.getMappedRange()).slice()
 read.unmap()
 assert.deepEqual(errors,[],key)
 assert.ok(v.every(Number.isFinite),group+key)
 assert.ok(v.some((val,i)=>i%16===3&&val>0),key+' no active sample')
 rows.push({group,key,test:'WebGPU 执行，回读 32 个槽位，检查有限值及活动粒子'})
 return v
}
try{
 {
  const st=prepare({shape:'point',speed:0,rise:0,spread:0,gravity:-2,life:4,size:3,variance:0,modules:['spawn','shape','motion','gravity','size','color','render']})
  st.apply([
   {op:'gradient',stops:[[0,'#ffffff'],[1,'#ffffff']]},
   {op:'curve',key:'size',value:{type:'linear',points:[[0,1],[1,1]]}},
   {op:'defineModule',module:{id:'write',name:'Write',stage:'particleUpdate',source:'Particles.Position.y *= 3\nParticles.SpriteSize *= 2\nParticles.Color.r = 0.25'}},
   {op:'instance',script:'write',instance:'edit'},
   {op:'layer',type:'acceleration',instance:'lift',inputs:{Acceleration:[0,8,0]}},
   {op:'defineModule',module:{id:'stop',name:'Stop',stage:'particleSpawn',source:'Particles.Velocity = vec3(0,0,0)'}},
   {op:'instance',script:'stop',instance:'stop'}
  ])
  const cpu=createCPU(()=>createCanvas(48,48)),ctx=createCanvas(size,size).getContext('2d')
  const probe=async(name,y,px,red)=>{
   const values=await check(st,'内置和暂存模块混排',name,1)
   cpu.draw(ctx,st.p,1,camera(),size,size,1,1/60,revision)
   const debug=cpu.layers.get('test').debug
   for(let i=0;i<32;i++){
    for(const [slot,expected] of [[1,y],[3,px],[4,red]]){
     const actual=values[16*i+slot]
     assert.ok(Math.abs(actual-expected)<.0001,name+' GPU '+i+' slot '+slot+' '+actual+' vs '+expected)
     if(slot!==3)assert.ok(Math.abs(actual-debug[12*i+slot])<.0001,name+' CPU '+debug[12*i+slot]+' vs GPU '+actual)
    }
   }
  }
  await probe('original',1,6,.25)
  st.apply([{op:'stackMove',instance:'edit',before:'gravity'}])
  await probe('write before gravity and color',3,3,1)
  st.apply([{op:'stackMove',key:'color',before:'script-edit'}])
  await probe('native color before scratch',3,3,.25)
  st.apply([{op:'stackMove',instance:'lift',after:'solve'}])
  await probe('force after solve',-1,3,.25)
  st.apply([{op:'set',values:{rise:2}},{op:'stackMove',instance:'stop',before:'motion'}])
  await probe('stop before initial velocity',5,3,.25)
  st.apply([{op:'stackMove',key:'motion',before:'script-stop'}])
  await probe('stop after initial velocity',-1,3,.25)
  cpu.dispose()
 }
 {
  const st=prepare({shape:'point',speed:0,rise:0,spread:0,gravity:0,spin:0,noise:0,life:4,glow:1,x:.1,y:.2,z:.3,modules:['spawn','shape','motion','size','color','render']})
  const keys=[[0,.2],[107,.6],[108,2.8],[109,.85],[240,.4]]
  st.apply([
   {op:'layer',type:'curl',instance:'roll',inputs:{NoiseFrequency:.63,FieldVelocity:[.21,.06,.04],Seed:17},curves:{Envelope:[[0,0],[.32,.97],[.74,.62],[1,0]]}},
   {op:'layer',type:'curl',instance:'grain',inputs:{NoiseFrequency:4.2,FieldVelocity:[-.06,.11,.02],Seed:41,NoiseStrength:2.5}},
   {op:'layer',type:'glow',instance:'light',curves:{Intensity:{frames:keys}}}
  ])
  for(const [frame,accent] of keys.slice(1,4)){
   const t=frame/60,state=await check(st,'Curl Noise Force','双场叠加 · '+frame,t)
   const e=evaluateScene(st.p,t,1/60,camera()).project.emitters[0]
   for(let i=0;i<32;i++){
    const age=state[i*16+11],id=i*13+e.seed*15901
    const expected=cpuParticle(e._program,e,id,age,e.life,[.1,.2,.3],[0,0,0],[1,1,1,1],[1,1],1,age*e.life)
    const actual=state.slice(i*16,i*16+3)
    assert.ok(Math.hypot(...actual.map((v,j)=>v-expected.pos[j]))<.002,[frame,i,actual,expected.pos].join(' '))
    assert.ok(Math.abs(state[i*16+8]-accent)<1e-5,'One-frame accent '+state[i*16+8]+' vs '+accent)
   }
  }
 }
 {
  const test=prepare({life:1})
  test.apply([{op:'eventHandler',id:'death',source:'test',create:true,event:'death',minimum:2,values:{eventCount:4,eventLife:.8}}])
  for(const [event,time,fixed] of [['death',.5],['death',1.2],['death',1.9],['death',1.2,true],['hit',.35,true]]){
   if(fixed)test.apply([{op:'eventHandler',id:'death',event,random:false}])
   if(event==='hit')test.apply([{op:'set',id:'test',values:{shape:'point',speed:0,noise:0,rise:0,gravity:-2,y:0,floor:0}}])
   gpu.draw(dest.createView(),test.p,time,camera(),size,size,1,1/60,++revision)
   const child=gpu.layers.get('death')
   assert.ok(child,'receiver buffer')
   const encoder=device.createCommandEncoder()
   encoder.copyBufferToBuffer(child.state,0,read,0,30*64)
   device.queue.submit([encoder.finish()]);await read.mapAsync(GPUMapMode.READ)
   const v=new Float32Array(read.getMappedRange()).slice()
   read.unmap()
   for(let i=0;i<30;i+=5){
    assert.equal(v[i*16+3],0,'must not draw a copy of the source')
    const live=[1,2,3,4].filter(j=>v[(i+j)*16+3]>0).length
    assert.ok(fixed?live===4:time===1.2?live>=2&&live<=4:live===0,'unexpected '+event+' offspring at '+time+' count '+live)
   }
   rows.push({group:'Event Handler',key:event+' '+time+(fixed?' fixed':''),test:'birth, visibility, lifetime and spawn count'})
  }
 }
 for(const [k,[name,options]] of Object.entries(enums))for(const opt of Object.keys(options)){
   const v={[k]:opt}
   if(k==='model')v.kind='mesh'
   if(opt==='data')v.data=[.1,.2,.4,.7,-.5,-.2]
   if(opt==='custom')v.mesh=[0,0,0,1,0,0,1,1,1]
   if(opt==='texture')v.texture=Buffer.alloc(96*96*4,192).toString('base64')
   await check(prepare(v),'粒子选项 · '+name,k+'.'+opt)
 }
 for(const k of Object.keys(groups))await check(prepare({modules:[...new Set(['spawn','render',k])]}),'粒子模块',k)
 for(const stage of Object.keys(stages)){
   const s=prepare()
   s.apply([{op:'defineModule',module:{id:'demo',name:'Demo',source:examples[stage],stage}},{op:'instance',script:'demo',instance:'test1',id:stage.startsWith('system')?'system':'test'}])
   await check(s,'自定义模块阶段',stage)
 }
 const probes=[]
 for(const [namespace,fields] of Object.entries(attributes))for(const [field,n] of Object.entries(fields)){
   const path=namespace+'.'+field
   const expr=n>1?Array.from({length:n},(_,i)=>path+'.'+'xyzw'[i]+' * '+(i+1)).join(' + '):path
   probes.push(['内置变量',path,expr])
 }
 const binary=['min','max','pow','step'],ternary=['mix','clamp','smoothstep','select','lerp']
 const v3='vec3(0.2, 0.3, 0.5)',v='vec3(0.7, 0.1, 0.2)'
 const special={curlNoise:'length(curlNoise('+v3+',17))',vec2:'length(vec2(0.2,0.3))',vec3:'length('+v3+')',vec4:'length(vec4(0.1,0.2,0.3,0.4))',length:'length('+v3+')',normalize:'dot(normalize('+v3+'),'+v+')',dot:'dot('+v3+','+v+')',cross:'length(cross('+v3+','+v+'))',clamp:'clamp(0.33, 0.1, 0.5)'}
 for(const f of scriptOps)probes.push(['模块函数',f,special[f]||f+'('+(binary.includes(f)?'0.2,0.7':ternary.includes(f)?'0.2,0.7,0.31':'0.32')+')'])
 for(const [group,key,expr] of probes){
   const s=prepare({seed:13})
   const prelude={'Particles.Position':'vec3(1, 2, 3)','Particles.Velocity':'vec3(0.3, 0.1, 0.2)','Particles.Color':'vec4(0.2,0.3,0.4,0.6)','Particles.SpriteSize':'vec2(2, 3)','Particles.Glowing':'0.7'}
   const source=(prelude[key]?key+' = '+prelude[key]+'\n':'')+'Particles.Glowing = '+expr
   s.apply([{op:'defineModule',module:{id:'probe',name:key,source,stage:'particleUpdate'}},{op:'instance',script:'probe',instance:'measure'}])
   const time=.8,state=await check(s,group,key,time)
   const e=evaluateScene(s.p,time,1/60,camera()).project.emitters[0]
   let max=0
   for(let i=0;i<32;i++){
     const age=state[i*16+11],id=i*13+e.seed*15901
     const cpu=cpuParticle(e._program,e,id,age,2,[0,0,0],[0,0,0],[1,1,1,1],[1,1],0,age*2)
     const diff=Math.abs(state[i*16+8]-cpu.glow)
     assert.ok(diff<.0001,key+' differs: '+state[i*16+8]+' vs '+cpu.glow)
     max=Math.max(max,diff)
   }
   rows.at(-1).test+='。CPU 与 WGSL 标量探针最大差值 '+max.toExponential(2)
 }
 for(const k of dynamic){
  const s=prepare()
  s.apply([{op:'curvePreset',key:'minBound',name:'SmoothRampUp'},{op:'curvePreset',key:'maxBound',name:'PulseOut'},{op:'bind',key:k,value:{mode:'random',loCurve:'minBound',hiCurve:'maxBound'}}])
  await check(s,'随机范围 · 双曲线',k)
 }
 for(const name of Object.keys(curveTemplates)){
  const s=prepare()
  s.apply([{op:'curvePreset',key:'maxBound',name},{op:'curveKey',key:'maxBound',time:.36,value:.67,mode:'auto'},{op:'bind',key:'glow',value:{mode:'random',lo:0,hiCurve:'maxBound'}}])
  const t=.92,state=await check(s,'范围插键 · GPU 数值',name,t)
  const evaluated=evaluateScene(s.p,t,1/60,camera()).project,e=evaluated.emitters[0],lut=bake(e,evaluated,t)
  const glows=[]
  for(let i=0;i<32;i++){
    const age=state[i*16+11],actual=state[i*16+8],id=i*13+e.seed*15901
    assert.ok(Math.abs(sampleTable(lut,Math.floor(age*255)*24+3,id)-actual)<.00002,name+' '+actual)
    glows.push(actual)
  }
  assert.ok(new Set(glows).size>=30)
  const again=await check(s,'范围插键 · 相同种子重放',name,t)
  assert.deepEqual(glows,glows.map((_,i)=>again[i*16+8]))
  rows.at(-2).test+='。插入中间关键帧后逐粒子核对 glow，容差 0.00002'
  rows.at(-1).test+='。32 个 glow 必须逐个相同'
 }
 {
   const s=prepare()
   s.apply([
    {op:'attribute',path:'System.系数',type:'float',value:1.25},
    {op:'attribute',path:'Emitter.参数',type:'vec3',value:[0,2,0]},
    {op:'attribute',path:'Particles.自定义',type:'vec3',value:[0,0,.25]},
    {op:'defineModule',module:{id:'attrSys',name:'System',stage:'systemUpdate',source:'System.系数 *= 2'}},
    {op:'instance',id:'system',script:'attrSys',instance:'systemAttr'},
    {op:'defineModule',module:{id:'attrEm',name:'Emitter',stage:'emitterUpdate',source:'Emitter.参数.x = System.系数'}},
    {op:'instance',script:'attrEm',instance:'emAttr'},
    {op:'defineModule',module:{id:'attrSp',name:'Spawn',stage:'particleSpawn',source:'Particles.自定义 += Emitter.参数'}},
    {op:'instance',script:'attrSp',instance:'spAttr'},
    {op:'defineModule',module:{id:'attrUp',name:'Update',stage:'particleUpdate',source:'input float Factor = 1\nParticles.Glowing = Module.Factor * Particles.自定义.y + Particles.自定义.z'}},
    {op:'instance',script:'attrUp',instance:'upAttr',links:{Factor:'Particles.自定义.x'}},
    {op:'attribute',path:'Particles.自定义',rename:'偏移'}
   ])
   const v=await check(s,'自定义属性','System → Emitter → Particles.Spawn → Particles.Update')
   for(let i=0;i<32;i++)assert.equal(v[i*16+8],5.25)
 }
 {
   const s=prepare()
   s.apply([{op:'user',name:'共享曲线',type:'Curve'},
      {op:'curvePreset',key:'User.共享曲线.Curve',name:'LinearRampUp'},
      {op:'bind',key:'glow',value:{mode:'curve',channel:'User.共享曲线.Curve',index:.5,scale:2}}])
   const one=await check(s,'用户曲线','SampleCurve → Glow')
   s.apply([{op:'curveKey',key:'User.共享曲线.Curve',time:.5,value:.125},{op:'user',name:'共享曲线',rename:'包络'}])
   const two=await check(s,'用户曲线','插键与重命名后重算')
   for(let i=0;i<32;i++){
     assert.equal(one[i*16+8],1)
     assert.equal(two[i*16+8],.25)
   }
 }
 // Compile every supported numeric dynamic function into a real particle Module input.
 for(const [name,binding] of [
   ...Object.entries(functions).filter(([,args])=>args).map(([fn,args])=>[fn,{mode:'function',fn,args}]),
   ['Nested Range + CurveIndex',{mode:'random',loInput:{mode:'curve',channel:'di_envelope',index:{mode:'parameter',path:'Particles.NormalizedAge'},scale:2},hiInput:{mode:'function',fn:'Add Float',args:{A:2,B:{mode:'array',path:'User.Levels',fn:'Get',index:1}}},everyFrame:true}],
   ['User scaled by curve',{mode:'function',fn:'Multiply Float',args:{A:{mode:'parameter',path:'Particles.Random'},B:{mode:'curve',channel:'User.Power.Curve',index:{mode:'parameter',path:'Particles.NormalizedAge'},scale:1.75}}}],
   ['Dynamic array index',{mode:'array',fn:'Get',path:'User.Levels',index:{mode:'parameter',path:'Particles.ExecutionIndex'}}]
 ]){
   const s=prepare({seed:13})
   s.apply([{op:'user',name:'Levels',type:'ArrayFloat',value:[.25,.375,.75]},
     {op:'user',name:'Power',type:'Curve'},{op:'curvePreset',name:'PulseOut',key:'User.Power.Curve'},
     {op:'curve',key:'di_envelope',value:{type:'linear',points:[[-1,.2],[0,.75],[1.5,1]]}},
     {op:'defineModule',module:{id:'pin',name:'Probe',stage:'particleUpdate',source:'input float Gain = 0\nParticles.Glowing = Module.Gain'}},
     {op:'instance',script:'pin',instance:'pin1',bindings:{Gain:binding}}])
   const time=.8,v=await check(s,'自定义模块动态输入',name,time)
   const e=evaluateScene(s.p,time,1/60,camera()).project.emitters[0]
   for(let i=0;i<32;i++){
     const age=v[16*i+11],expected=cpuParticle(e._program,e,i*13+e.seed*15901,age,e.life,[0,0,0],[0,0,0],[1,1,1,1],[1,1],0,age*e.life).glow
     assert.ok(Math.abs(v[i*16+8]-expected)<.00008,name+' slot '+i+' actual '+v[i*16+8]+' expected '+expected)
   }
   rows.at(-1).test+='。逐槽位与 CPU Module 输出比较，容差 0.00008'
 }
 // A vector parameter is an actual XYZ velocity. The old radial/spread mapping fails this probe.
 {
   const s=prepare({shape:'point',modules:['spawn','motion','render'],speed:0,spread:0,rise:0,x:0,y:0,z:0})
   s.apply([{op:'user',name:'VelocityList',type:'ArrayFloat3',value:[0,0,0,.42,-.25,.62]},
    {op:'bind',key:'initialVelocity',value:{mode:'array',path:'User.VelocityList',fn:'Get',index:1}}])
   const v=await check(s,'参数读取','ArrayFloat3.Get → Velocity')
   for(let i=0;i<32;i++)for(const [j,mult] of [.42,-.25,.62].entries()){
     const expected=v[i*16+11]*2*mult
     assert.ok(Math.abs(v[i*16+j]-expected)<.0001,'velocity axis '+j+' got '+v[i*16+j]+' expected '+expected)
   }
 }
 {
   const s=prepare()
   s.apply([{op:'user',name:'生成信息',type:'spawnInfo',value:[3,0,.875,2]},
    {op:'defineModule',module:{id:'readUser',name:'Record',stage:'particleUpdate',source:'input float Gain = 0\nParticles.Glowing = User.生成信息.Count * Module.Gain'}},
    {op:'instance',script:'readUser',instance:'typed',links:{Gain:'User.生成信息.IntervalDt'}},
    {op:'user',name:'生成信息',rename:'设置'}])
   const v=await check(s,'参数读取','SpawnInfo → Module')
   for(let i=0;i<32;i++)assert.equal(v[i*16+8],2.625)
 }
 {
   const s=prepare()
   s.apply([{op:'user',name:'Gain',value:1.2},
    {op:'curve',key:'di_lo',value:{points:[[0,0,0,1,'break',null,.34],[1,1,0,0,'user',.08,null]],type:'smooth'}},
    {op:'curve',key:'di_hi',value:{points:[[0,1],[1,.2]],type:'linear'}},
    {op:'bind',key:'glow',value:{mode:'random',everyFrame:true,recalculate:true,loInput:{mode:'curve',channel:'di_lo',index:{mode:'parameter',path:'Particles.NormalizedAge'},scale:{mode:'parameter',path:'User.Gain'}},hiInput:{mode:'curve',channel:'di_hi',index:.5,scale:2}}}])
   for(const time of [.28,.74,1.36]){
     const v=await check(s,'嵌套曲线','Random (weighted curve × User, indexed curve) '+time,time)
     const p=evaluateScene(s.p,time,1/60,camera()).project,e=p.emitters[0],lut=bake(e,p,time)
     for(let i=0;i<32;i++){
       const ix=Math.floor(v[i*16+11]*255)*24+3
       assert.ok(Math.abs(sampleTable(lut,ix,i*13+e.seed*15901)-v[i*16+8])<.00002)
     }
   }
 }
 await device.queue.onSubmittedWorkDone()
 assert.deepEqual(errors,[])
 fs.mkdirSync('test-output',{recursive:true})
 fs.writeFileSync('test-output/particle-gpu.json',JSON.stringify({device:adapter.info.device,rows},null,2))
 console.log(adapter.info.device,rows.length,'particle simulation and readback cases')
}finally{
 read.destroy();gpu.dispose();dest.destroy();device.destroy()
}

