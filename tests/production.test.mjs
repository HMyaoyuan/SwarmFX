import test,{after} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import 'fake-indexeddb/auto'
import {Studio} from '../src/actions.js'
import {auroraExample} from '../src/example.js'
import {actors,actor,activeLevel,animatable,frameLevel,checkMaterial,newMaterial} from '../src/authoring.js'
import {ops,graphFn,curveAt} from '../src/math.js'
import {curveTemplates,keyModes} from '../src/curve-presets.js'
import {fields,channels,bake,validate,preset} from '../src/model.js'
import {timing,lifeClock,ageModes,frameAge,timingEnums} from '../src/pipeline.js'
import {models,hjson,geo} from './fixtures.mjs'
import {instantiate,importFiles,loadAsset,exportPack} from '../src/content.js'
import {readPointCache,sampleCache} from '../src/cache.js'
import {Vector3} from 'three/webgpu'
globalThis.ProgressEvent??=class {constructor(type,props){Object.assign(this,{type},props)}}
globalThis.window={innerWidth:512,innerHeight:512}
globalThis.self=globalThis
const rows=[],near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' ≠ '+b)
const start=()=>new Studio(preset('basic'))
const pass=(group,key,test,details={})=>rows.push({group,key,test,...details})
const round=p=>validate(JSON.parse(JSON.stringify(p)))
test('AuroraTrail uses only built-in modules, editable position keys and independent emitter stacks',()=>{
 const p=auroraExample()
 assert.deepEqual(p.emitters.map(e=>e.kind),['smoke','ribbon','sprite'])
 assert.equal(p.library.length+p.plugins.length+p.scripts.length,0)
 for(const e of p.emitters){
  assert.equal(e.scripts.length,0)
  assert.ok(e.modules.includes('render')&&e.modules.includes('noise'))
  for(const axis of ['x','y','z'])assert.equal(e.curves[axis].points.length,25)
  const table=bake(e,p,1)
  assert.ok(table.every(Number.isFinite))
 }
 assert.deepEqual(validate(JSON.parse(JSON.stringify(p))),p)
})
test('all declared level templates and actor kinds can be saved, reopened, edited and undone',()=>{
 for(const template of ['empty','basic','studio']){
   const s=start()
   s.apply([{op:'level',id:'copy',create:true,template,name:'Demo'}])
   assert.equal(activeLevel(round(s.p).production).actors.length,{empty:0,basic:6,studio:13}[template])
   assert.ok(s.history());assert.equal(s.p.production.level,'main')
   assert.ok(s.history(true));assert.equal(s.p.production.level,'copy')
   s.apply([{op:'level',id:'copy2',create:true,copy:true,name:'Copy'}])
   assert.deepEqual(s.p.production.levels[1].actors,s.p.production.levels[2].actors)
   pass('关卡模板',template,'新建、序列化、另存、撤销、重做')
 }
 for(const kind of Object.keys(actors)){
  const s=start(),id='obj'
  const values={}
  if(['model','cache'].includes(kind)){
    assert.throws(()=>s.apply([{op:'actor',id,kind}]))
    values.asset='file1';s.apply([{op:'assetFile',asset:{id:'file1',name:'import',kind,file:kind==='model'?'x.obj':'x.hjson'}}])
  }
  s.apply([{op:'actor',id,kind,values},{op:'actor',id,values:{x:51,z:23.5,rz:31,visible:false}}])
  const obj=activeLevel(round(s.p).production).actors.at(-1)
  assert.deepEqual(obj,actor(kind,id,{...values,x:51,z:23.5,rz:31,visible:false}))
  s.apply([{op:'actor',id,remove:true}]);assert.ok(s.history())
  assert.deepEqual(activeLevel(s.p.production).actors.at(-1),obj)
  pass('Actor 数据',kind,'变换与可见性、序列化、移除和撤销')
 }
})
test('all declared level animation fields, interpolation modes, adjacent keys, deletion',()=>{
 for(const prop of Object.keys(animatable))for(const mode of ['linear','smooth','step']){
   const s=start(),id='a',kind=({intensity:'point',fov:'camera',focus:'camera',bloom:'post',exposure:'post',density:'fog',temperature:'point',sourceRadius:'point',softSourceRadius:'point',sourceLength:'point',innerCone:'spot',indirect:'point',volumetric:'point',sourceWidth:'rect',sourceHeight:'rect',sunAngle:'sun',focalLength:'camera',startDistance:'fog',heightFalloff:'fog',blendWeight:'post'})[prop]||'cube'
   const a=prop==='temperature'?3000:prop==='fov'?30:.25,b=prop==='temperature'?6000:prop==='fov'?60:.75
   s.apply([{op:'actor',id,kind},{op:'levelTrack',id,prop,mode,keys:[[0,a],[1,b],[2,a]]}])
   const level=activeLevel(round(s.p).production),value=t=>frameLevel(level,t).actors.at(-1)[prop]
   near(value(-1),a);near(value(1),b);near(value(2),a);near(value(9),a)
   near(value(.25),a+(b-a)*({linear:.25,smooth:.15625,step:0}[mode]))
   s.apply([{op:'actor',id,remove:true}])
   assert.equal(activeLevel(s.p.production).tracks.length,0)
   pass('关卡轨道',prop+' / '+mode,'关键帧前、中、后取值和删除联动')
 }
})
test('reject bad material connections, cycles, missing resources and stale AI batches atomically',()=>{
 const m=newMaterial()
 m.nodes.at(-1).inputs.nonsense='base'
 assert.throws(()=>checkMaterial(m),/端口/)
 const s=start(),before=s.read()
 const cycle=newMaterial()
 cycle.nodes.find(n=>n.id==='mix').inputs.A='emit'
 assert.throws(()=>s.apply([{op:'actor',id:'fx',values:{x:33}},{op:'materialGraph',material:cycle}]),/循环/)
 assert.throws(()=>s.apply([{op:'actor',id:'fx',values:{material:'absent'}}]))
 assert.throws(()=>s.apply([{op:'actor',id:'fx',values:{x:75}}],'test',0))
 assert.deepEqual(s.read(),before)
 s.apply([{op:'actor',id:'fx',values:{material:'rim'}},{op:'materialValue',id:'rim',node:'gain',value:6}])
 assert.equal(round(s.p).production.materials[0].nodes.find(n=>n.id==='gain').value,6)
 assert.ok(s.history());assert.deepEqual(s.p,before.p)
 pass('事务','材质和关卡','断链、循环和过期修订拒绝，整批撤销')
})
test('all numeric controls, curve channels, graph operations and key modes',()=>{
 for(const [key,[,min,max]] of Object.entries(fields)){
  const s=start()
  for(const n of [min,max]){
    s.apply([{op:'set',values:{[key]:n}}])
    assert.equal(round(s.p).emitters[0][key],n)
  }
  pass('粒子数值字段',key,'最小值与最大值写入并序列化')
 }
 for(const [key,n] of Object.entries(ops)){
  const g=graphFn({nodes:[{id:1,op:key,args:Array.from({length:n},(_,i)=>.2+.1*i),x:0,y:0}],out:1})
  assert.ok(Number.isFinite(g({})))
  pass('函数图',key,'经图编译与求值后检查标量为有限值')
 }
 for(const key of Object.keys(channels)){
  const s=start()
  s.apply([{op:'curvePreset',key,name:'SmoothRampDown'},{op:'curveKey',key,time:.333,value:.81,mode:'break'}])
  const e=round(s.p).emitters[0]
  assert.equal(e.curves[key].points[1][4],'break')
  near(curveAt(e.curves[key],.333),.81);assert.ok(bake(e,s.p,.75).every(Number.isFinite))
  s.apply([{op:'curveKey',key,time:.333,remove:true}])
  assert.equal(s.e.curves[key].points.length,2);s.history();assert.deepEqual(s.e.curves[key],e.curves[key])
  pass('曲线通道',key,'中间插键、求值、删除、撤销和存档')
 }
 for(const mode of [...Object.keys(keyModes),'flatten']){
  const s=start(),key='minBound'
  s.apply([{op:'curvePreset',key,name:'LinearRampUp'},{op:'curveKey',key,time:.5,value:.6,mode}])
  const c=round(s.p).emitters[0].curves[key]
  near(curveAt(c,.5),.6)
  if(mode==='step')near(curveAt(c,.75),.6)
  if(mode==='linear')near(curveAt(c,.75),.8)
  if(mode==='flatten')assert.deepEqual(c.points[1].slice(2,4),[0,0])
  pass('关键帧模式',mode,'插值设置和中间键读回，未与原生切线逐一对比')
 }
})
test('all configured templates and optional native comparisons',()=>{
 const path=process.env.FLUX_CURVE_SAMPLES
 const samples=path?JSON.parse(fs.readFileSync(path,'utf8')):null
 for(const [key,c] of Object.entries(curveTemplates)){
   const values=Array.from({length:257},(_,i)=>curveAt(c,i/256))
   assert.ok(values.every(Number.isFinite))
   if(samples){
    assert.equal(samples[key].length,257)
    const error=Math.max(...values.map((v,i)=>Math.abs(v-samples[key][i])))
    assert.ok(error<.000001,key+' '+error)
    pass('默认曲线',key,'UE 5.8 原生 CurveFloat 与 JS 分段插值，257 点，最大绝对误差 '+error.toExponential(4),{error,samples:257})
   }else pass('默认曲线',key,'257 点有限值，无原生对照文件')
 }
})
test('lifetime boundaries, combinations of looping and deactivation plus age policies',()=>{
 for(const loop of Object.keys(timingEnums.loop))for(const response of Object.keys(timingEnums.response)){
   const c=timing({loop,response,duration:1,interval:.25,delay:.5,loops:2})
   assert.ok(!lifeClock(.49,c).active&&lifeClock(.5,c).active&&!lifeClock(1.5,c).active)
   assert.equal(lifeClock(1.75,c).active,loop!=='once')
   assert.equal(lifeClock(3,c).active,loop==='infinite')
   assert.equal(lifeClock(1.51,c,.2).keep,response!=='kill')
   pass('生命周期',loop+' / '+response,'延迟、循环边界、停发和消亡')
 }
 for(const mode of Object.keys(ageModes)){
  const s=start();s.apply([{op:'sequence',values:{mode,start:0,end:4,speed:1}}])
  const ui={time:2}
  near(frameAge(ui,s.p,.1),mode==='tick'?.1:2);ui.time=1
  near(frameAge(ui,s.p,.1),mode==='tick'?.2:mode==='noSeek'?0:1)
  pass('序列时钟',mode,'前进和跳回时的年龄')
 }
})
test('all six mesh loaders, archive remapping, clips and skinned vertex deformation',async()=>{
 const s=start()
 for(const [key,bytes] of Object.entries(models)){
   const {asset}=await importFiles([new File([bytes],'sample.'+key)],validate)
   const item=instantiate(await loadAsset(asset))
   assert.equal(item.vertices,3);assert.equal(item.triangles,1)
   if(['glb','gltf'].includes(key)){
     assert.equal(item.clips.length,1)
     item.update(actor('model','x'),.5)
     near(item.root.getObjectByName('Triangle').position.z,1)
   }
   s.apply([{op:'assetFile',asset},{op:'actor',id:'obj'+key,kind:'model',values:{asset:asset.id}}])
   pass('模型导入',key,'实际解析 1 个三角形，工程包重开'+(item.clips.length?'，检验平移动画':''))
 }
 const reopened=await importFiles([new File([JSON.stringify(s.p)],'sample.flux.json')],validate)
 assert.deepEqual(reopened.project,round(s.p))
 const blob=await exportPack(s.p)
 const {project}=await importFiles([new File([blob],'roundtrip.zip')],validate)
 assert.equal(project.production.assets.length,6)
 for(const [i,a] of project.production.assets.entries()){
   assert.notEqual(a.id,s.p.production.assets[i].id)
   assert.ok(activeLevel(project.production).actors.some(v=>v.asset===a.id))
   assert.equal(instantiate(await loadAsset(a)).triangles,1)
 }
 const rig=instantiate(null),v=actor('rig','w')
 assert.equal(rig.bones.length,5)
 let body
 rig.root.traverse(n=>{if(n.isSkinnedMesh)body=n})
 const pos=time=>{rig.update(v,time);rig.root.updateMatrixWorld(true);return Array.from({length:body.geometry.attributes.position.count},(_,i)=>body.getVertexPosition(i,new Vector3()).toArray()).flat()}
 const a=pos(0),b=pos(.31),c=pos(.31+rig.clips[0].duration)
 assert.ok(a.some((x,i)=>Math.abs(x-b[i])>.01))
 b.forEach((v,i)=>near(v,c[i]))
 pass('骨骼动画','SK_机械翼','5 根骨骼，CPU 检查蒙皮顶点变形与整圈重播')
})
test('point cache interpolation by ID, attributes, invalid frames and ASCII geometry',async()=>{
 for(const [ext,data] of Object.entries({hjson,geo})){
   const {asset}=await importFiles([new File([JSON.stringify(data)],'sample.'+ext)],validate)
   const {cache}=await loadAsset(asset),p=new Float32Array(6),c=new Float32Array(6)
   assert.equal(sampleCache(cache,.5,p,c),2)
   if(ext==='geo')assert.deepEqual([...p],[0,1,2,2,3,4])
   else{assert.deepEqual([...p],[0,2,0,1,1,0]);assert.deepEqual([...c],[.5,0,.5,.5,.5,0])}
   pass('Houdini 点缓存',ext,ext==='hjson'?'乱序 ID 匹配、位置与颜色插值':'ASCII 点坐标解析')
 }
 assert.throws(()=>readPointCache({points:[{P:[0,0,1],id:1},{P:[4,5,6],id:1}]}))
 assert.throws(()=>readPointCache({points:[{P:[1,2,null]}]}))
})
after(()=>{fs.mkdirSync('test-output',{recursive:true});fs.writeFileSync('test-output/production.json',JSON.stringify({rows},null,2))})

