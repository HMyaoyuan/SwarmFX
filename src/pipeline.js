import {restoreOrder} from './stack-order.js'
import {duplicateInstance} from './particle-layers.js'
import {bindReceivers} from './event-receivers.js'
import {curveTypes,validateUser,expandUser,arrayTypes,objectTypes,expandedParameters,namespaces,defaultUser} from './user-schema.js'
import {moduleValue} from './module-input.js'
import {checkInput,validUser,inferred,dim,userKinds,renameUser,rewriteParameter,applyUniformInputs,safePath,readLink} from './links.js'
import {validateProduction} from './authoring.js'
import {curveAt,curve,clamp,hash,clone,num} from './math.js'
import {typeMap,compileModule,moduleInputWidths,particleProgram,stages,examples,attributes} from './modules.js'
export const scalabilityDefaults={enabled:false,minDistance:0,maxDistance:100,spawnScale:1,minQuality:0}
function scalability(raw={}){
 const data={...scalabilityDefaults}
 mergeKnown(data,raw)
 check(typeof data.enabled==='boolean'&&[data.minDistance,data.maxDistance,data.spawnScale,data.minQuality].every(Number.isFinite),'可扩展性参数无效')
 check(data.minDistance>=0&&data.maxDistance>data.minDistance&&data.maxDistance<=1e6&&data.spawnScale>=0&&data.spawnScale<=10&&data.minQuality>=0&&data.minQuality<=1,'检查最远距离、生成倍率和质量阈值')
 return data
}
export const defaults={mode:'self',loop:'infinite',response:'complete',loops:3,duration:8,delay:0,interval:0,rateScale:1,firstOnly:true,probability:1,burstTime:0,lifeRandom:0,ageScale:1,kill:true,initialAge:0,warmup:0}
export const timingNames={mode:'生命周期模式',loop:'循环行为',response:'非活跃响应',loops:'循环次数',duration:'循环持续时间',delay:'启动延迟',interval:'循环延迟',firstOnly:'仅首次启动延迟',rateScale:'生成率倍率',probability:'生成概率',burstTime:'爆发时间',ageScale:'年龄更新速率',lifeRandom:'寿命随机比例',kill:'寿命到期销毁',initialAge:'初始归一化年龄',warmup:'预热时间'}
export const timingEnums={mode:{system:'系统 · System',self:'自身 · Self'},loop:{once:'单次 · Once',multiple:'多次 · Multiple',infinite:'无限 · Infinite'},response:{complete:'停发并排空 · Complete',kill:'立即清除 · Kill',continue:'保留发射器 · Continue'}}
const ranges={duration:[.05,3600],loops:[1,1000],delay:[0,120],interval:[0,60],rateScale:[0,10],probability:[0,1],burstTime:[0,60],lifeRandom:[0,.99],ageScale:[0,10],initialAge:[0,.99],warmup:[0,30]}
const idOK=k=>typeof k==='string'&&/^[A-Za-z_0-9-]{1,50}$/.test(k)&&!['__proto__','constructor','prototype'].includes(k)
function check(b,m){if(!b)throw Error(m)}
export function timing(src={},base=8){
 const out={...defaults,duration:base}
 for(const [k,v] of Object.entries(src)){
  check(Object.hasOwn(out,k),'未知生命周期属性 '+k)
  if(timingEnums[k])check(Object.hasOwn(timingEnums[k],v),'无效选项 '+k)
  else if(ranges[k])check(Number.isFinite(v)&&v>=ranges[k][0]&&v<=ranges[k][1]&&(k!=='loops'||Number.isInteger(v)),'参数 '+timingNames[k]+' 范围 '+ranges[k].join(' ~ '))
  else check(typeof v==='boolean','需要布尔值 '+k)
  out[k]=v
 }
 return out
}
export const ownerKeys={x:'系统位置 X',y:'系统位置 Y',z:'系统位置 Z'}
export const cameraKeys={yaw:'偏航',pitch:'俯仰',roll:'翻滚',zoom:'焦距倍率',panX:'平移 X',panY:'平移 Y'}
export const emitterKeys={x:'位置 X',y:'位置 Y',z:'位置 Z',spin:'旋转速度',radius:'半径',rate:'生成速率',size:'粒子大小',glow:'辉光',alpha:'不透明度',speed:'初速度',gravity:'重力',noise:'噪声强度',life:'寿命'}
export const actorKeys={x:'场景位置 X',y:'场景位置 Y',z:'场景位置 Z',scale:'统一缩放',rotation:'旋转角'}
export const ageModes={desired:'指定年龄 · Desired Age',tick:'实时更新 · Tick Delta Time',noSeek:'指定年龄 · 不回溯'}
export const sceneTypes={editor:'默认 · Asset Viewer',space:'深空',studio:'摄影棚',skylight:'室外天光'}
export const defaultScene=()=>({x:0,y:0,z:0,environment:'editor',ground:-1.3,brightness:1,objects:[],bounds:false})
export const sequenceDefaults=duration=>({start:0,end:duration,mode:'desired',speed:1,fps:60,snap:true,tracks:[]})
const asArray=v=>Array.isArray(v)?v:[v]
const tag=()=>Math.random().toString(36).slice(2,11)
export function trackKeys(p,id){return id==='owner'?ownerKeys:id==='camera'?cameraKeys:id==='user'?Object.fromEntries(Object.keys(p.user).filter(k=>typeof p.user[k]==='number').map(k=>[k,'User.'+k])):p.scene.objects.some(o=>o.id===id)?actorKeys:emitterKeys}
export function validateExtra(p,raw,normalizeCurve){
 p.production=validateProduction(raw.production)
 p.systemCurves={}
 for(const [k,c] of Object.entries(raw.systemCurves||{})){
   check(/^si_[a-zA-Z0-9_]{1,96}$/.test(k)&&Object.keys(p.systemCurves).length<192,'无效的系统曲线 '+k)
   p.systemCurves[k]=normalizeCurve(c)
 }
 p.parameters={}
 for(const [path,desc] of Object.entries(raw.parameters||{})){
   const [ns,name,...tail]=path.split('.'),type=desc?.type
   check(!tail.length&&Object.hasOwn(namespaces,ns)&&validUser(name),'系统、发射器或粒子属性路径无效 '+path)
   check(Object.keys(p.parameters).length<256&&!Object.keys(p.parameters).some(k=>k.toLowerCase()===path.toLowerCase())&&!Object.keys(attributes[ns]).some(k=>k.toLowerCase()===name.toLowerCase()),'属性重名、保留或超限 '+path)
   check(Object.hasOwn(userKinds,type)&&!Object.hasOwn(arrayTypes,type)&&!Object.hasOwn(objectTypes,type)&&!Object.hasOwn(curveTypes,type),'该参数类型不支持此命名空间 '+type)
   const value=desc.value??defaultUser(type)
   validateUser(type,value,p.production)
   p.parameters[path]={type,value:clone(value)}
 }
 p.user={};p.userTypes={}
 for(const [name,v] of Object.entries(raw.user??{Intensity:1,Wind:[0,0,0]})){
  check(validUser(name)&&!Object.keys(p.user).some(k=>k.toLowerCase()===name.toLowerCase())&&Object.keys(p.user).length<256,'用户参数名称或数值无效 '+name)
  const type=raw.userTypes?.[name]??inferred(v)
  validateUser(type,v,p.production)
  p.userTypes[name]=type
  p.user[name]=curveTypes[type]?Object.fromEntries(curveTypes[type].fields.map(k=>[k,normalizeCurve(v[k])])):arrayTypes[type]?[...v]:objectTypes[type]?v:asArray(v).length===1?asArray(v)[0]:[...v]
 }
 for(const level of p.production.levels)for(const a of level.actors){
  if(a.materialParam)check(p.userTypes[a.materialParam]==='MaterialInterface','Actor 材质参数类型不匹配 '+a.materialParam)
  if(a.assetParam)check(a.kind==='model'&&p.userTypes[a.assetParam]==='StaticMesh','Actor 网格参数类型不匹配 '+a.assetParam)
 }
 p.state=timing(raw.state,p.duration)
 p.library=[]
 const defs=new Map()
 for(const def of raw.library||[]){
  check(idOK(def.id)&&!defs.has(def.id)&&def.name?.trim()&&p.library.length<48,'模块 ID 重复或名称为空')
  const mod={id:def.id,name:def.name.slice(0,60),stage:def.stage,source:def.source}
  if(def.usages!==undefined){
   check(Array.isArray(def.usages)&&def.usages.every(s=>Object.hasOwn(stages,s)&&s.replace(/Spawn|Update/,'')===def.stage.replace(/Spawn|Update/,'')),'无效的模块适用阶段')
   mod.usages=[...new Set(def.usages)]
  }
  const result=compileModule(mod,p)
  defs.set(mod.id,{mod,result});p.library.push(mod)
 }
 function stack(entries,isSystem,curves){
  const ids=new Set()
  return (entries||[]).map(item=>{
   const d=defs.get(item.script)
   check(d&&d.mod.stage.startsWith('system')===isSystem&&idOK(item.id)&&!ids.has(item.id)&&ids.size<24,'模块实例引用无效或阶段不符')
   if(item.stage!==undefined)check([d.mod.stage,...d.mod.usages||[]].includes(item.stage),'模块不支持该阶段')
   ids.add(item.id)
   const inputs={}
   for(const [k,v] of Object.entries(item.inputs||{})){
    const fields=d.result.params
    check(Object.hasOwn(fields,k)&&asArray(v).length===fields[k].length&&asArray(v).every(n=>Number.isFinite(n)&&Math.abs(n)<1e8),'模块输入无效 '+k)
    inputs[k]=asArray(v).slice()
   }
   const links={}
   for(const [key,path] of Object.entries(item.links||{})){
    check(Object.hasOwn(d.result.params,key)&&safePath(path,typeMap(p),d.result.params[key].length,d.result.scope),'不兼容的模块输入 '+path+' → '+key)
    links[key]=path
   }
   const bindings={}
   for(const [key,b] of Object.entries(item.bindings||{})){
     check(Object.hasOwn(d.result.params,key)&&!Object.hasOwn(links,key),'无效或冲突的模块输入 '+key)
     bindings[key]=checkInput(b,'module:'+d.result.scope,typeMap(p),curves,0,d.result.params[key].length)
   }
   for(const [text,limit] of [[item.label,60],[item.note,500]])check(text===undefined||typeof text==='string'&&text.length<=limit,'实例名称最多 60 字，注释最多 500 字')
   return {id:item.id,script:item.script,...(item.stage&&item.stage!==d.mod.stage?{stage:item.stage}:{}),enabled:item.enabled!==false,inputs,...(item.label?.trim()?{label:item.label.trim()}:{}),...(item.note?.trim()?{note:item.note.trim()}:{}),...(Object.keys(links).length?{links}:{}),...(Object.keys(bindings).length?{bindings}:{})}
  })
 }
 p.scripts=stack(raw.scripts,true,p.systemCurves)
 restoreOrder(p,p,raw.stackOrder)
 for(let i=0;i<p.emitters.length;i++){
  const e=p.emitters[i],src=raw.emitters[i]
  e.timing=timing(src.timing,p.duration)
  e.scalability=scalability(src.scalability)
  e.scripts=stack(src.scripts,false,e.curves)
  restoreOrder(p,e,src.stackOrder)
  if(e.stackOrder||e.scripts.length||Object.keys(e.initial).length)particleProgram(p,e)
  const pt=src.editorPos
  if(Array.isArray(pt)&&pt.length===2&&pt.every(Number.isFinite))e.editorPos=pt.map(v=>clamp(v,-4000,12000))
 }
 const s={...defaultScene(),...raw.scene}
 check(Object.hasOwn(sceneTypes,s.environment)&&Array.isArray(s.objects)&&s.objects.length<=16,'无效预览场景')
 const ids=new Set(p.emitters.map(e=>e.id))
 check(!['camera','owner','system','user'].some(k=>ids.has(k)),'发射器 ID 为保留名称')
 p.scene={x:num(s.x,-100,100),y:num(s.y,-100,100),z:num(s.z,-100,100),environment:s.environment,ground:num(s.ground,-8,8,-1.3),brightness:num(s.brightness,.05,4,1),bounds:!!s.bounds,objects:s.objects.map(obj=>{
  check(idOK(obj.id)&&!ids.has(obj.id)&&!['camera','user','owner','system'].includes(obj.id)&&['sphere','cube','platform'].includes(obj.kind),'场景物体参数错误')
  ids.add(obj.id)
  return {id:obj.id,name:String(obj.name||obj.kind).slice(0,40),kind:obj.kind,enabled:obj.enabled!==false,color:/^#[a-f0-9]{6}$/i.test(obj.color)?obj.color:'#72839e',x:num(obj.x,-20,20),y:num(obj.y,-20,20),z:num(obj.z,-20,20),scale:num(obj.scale,.01,20,1),rotation:num(obj.rotation,-100,100)}
 })}
 const q={...sequenceDefaults(p.duration),...raw.sequence}
 check(Object.hasOwn(ageModes,q.mode)&&[24,25,30,48,50,60,120,240].includes(q.fps)&&Array.isArray(q.tracks)&&q.tracks.length<=96,'无效的 Sequencer 设置')
 const start=num(q.start,0,p.duration-.01)
 p.sequence={start,end:num(q.end,start+.01,p.duration,p.duration),mode:q.mode,speed:num(q.speed,.05,8,1),fps:q.fps,snap:q.snap!==false,tracks:[]}
 for(const t of q.tracks){
  check((ids.has(t.target)||['camera','owner','user'].includes(t.target))&&Object.hasOwn(trackKeys(p,t.target),t.key),'轨道目标不存在 '+t.target+'.'+t.key)
  check(['smooth','linear','step'].includes(t.type)&&Array.isArray(t.keys)&&t.keys.length>0&&t.keys.length<=256&&!p.sequence.tracks.some(v=>v.key===t.key&&v.target===t.target),'轨道或关键帧无效')
  const keys=t.keys.map(a=>{check(Array.isArray(a)&&a.length===2&&a.every(Number.isFinite)&&a[0]>=0&&a[0]<=p.duration&&Math.abs(a[1])<=100000,'无效的关键帧');return [...a]}).sort((a,b)=>a[0]-b[0])
  check(!keys.some((a,i)=>i&&a[0]-keys[i-1][0]<.00001),'轨道时间重叠')
  p.sequence.tracks.push({target:t.target,key:t.key,enabled:t.enabled!==false,type:t.type,keys})
 }
 return p
}
function mergeKnown(dst,v){
 for(const [k,x] of Object.entries(v||{})){check(Object.hasOwn(dst,k),'无效选项 '+k);dst[k]=clone(x)}
}
export function extraAction(p,a,sel){
 const e=()=>p.emitters.find(v=>v.id===(a.id||sel)||v.name===a.id)||(()=>{throw Error('发射器不存在')})()
 if(a.op==='attribute'){
  const path=a.path,prev=p.parameters[path]
  check(typeof path==='string'&&Object.hasOwn(namespaces,path.split('.')[0])&&path.split('.').length===2&&validUser(path.split('.')[1]),'属性路径无效 '+path)
  if(a.rename!=null){
    const name=path.split('.')[0]+'.'+a.rename
    check(prev&&validUser(a.rename)&&(!Object.hasOwn(p.parameters,name)||path===name),'属性名无效或重复 '+a.rename)
    p.parameters=Object.fromEntries(Object.entries(p.parameters).map(([k,v])=>[k===path?name:k,v]))
    rewriteParameter(p,path,name)
  }else if(a.remove){
    check(prev,'属性不存在 '+path)
    delete p.parameters[path]
  }else{
    const type=a.type||prev?.type||inferred(a.value)
    check(Object.hasOwn(userKinds,type),'属性类型无效 '+type)
    p.parameters[path]={type,value:clone(a.value??prev?.value??defaultUser(type))}
  }
 }else if(a.op==='user'){
  check(validUser(a.name),'参数名支持中英文、数字和下划线，不能以数字开头')
  if(a.rename!=null){renameUser(p,a.name,a.rename);return true}
  if(a.remove){delete p.user[a.name];delete p.userTypes[a.name];p.sequence.tracks=p.sequence.tracks.filter(t=>t.target!=='user'||t.key!==a.name)}
  else {
   const value=typeof a.value==='boolean'?+a.value:a.value===undefined&&Object.hasOwn(userKinds,a.type)?defaultUser(a.type):clone(a.value)
   const prev=p.userTypes[a.name]
   p.userTypes[a.name]=a.type||((dim(value)===dim(p.user[a.name])||arrayTypes[prev]||objectTypes[prev])&&prev)||inferred(value)
   p.user[a.name]=value
  }
 }else if(a.op==='userOrder'){
   check(a.names.length===Object.keys(p.user).length&&new Set(a.names).size===a.names.length&&a.names.every(k=>Object.hasOwn(p.user,k)),'参数列表已变化')
   p.user=Object.fromEntries(a.names.map(k=>[k,p.user[k]]))
 }else if(a.op==='scalability'){
  const obj=e();obj.scalability=scalability({...obj.scalability,...a.values})
 }else if(a.op==='timing'){
  const obj=a.id==='system'?p.state:e().timing;mergeKnown(obj,a.values)
 }else if(a.op==='scene')mergeKnown(p.scene,a.values)
 else if(a.op==='sequence')mergeKnown(p.sequence,a.values)
 else if(a.op==='track'){
  const list=p.sequence.tracks,index=list.findIndex(v=>v.target===a.target&&v.key===a.key)
  if(a.remove){if(index>=0)list.splice(index,1)}
  else{
   const tr=index<0?{target:a.target,key:a.key,type:'linear',enabled:true,keys:[]}:list[index]
   if(a.keys)tr.keys=clone(a.keys)
   if(a.type)tr.type=a.type
   if(a.enabled!==undefined)tr.enabled=!!a.enabled
   if(a.at!=null){
     tr.keys=tr.keys.filter(([x])=>Math.abs(x-a.at)>.0001)
     if(!a.deleteKey)tr.keys.push([a.at,a.value])
   }
   if(!tr.keys.length&&index>=0)list.splice(index,1);else if(index<0)list.push(tr)
  }
 }else if(a.op==='defineModule'){
   const def=clone(a.module),i=p.library.findIndex(m=>m.id===def.id)
   if(i<0)p.library.push(def);else{
     const compiled=compileModule(def,p)
     const previousWidths=moduleInputWidths(p.library[i])
     for(const o of [p,...p.emitters])for(const ins of o.scripts||[])if(ins.script===def.id){
       for(const k of Object.keys(ins.inputs))if(compiled.params[k]?.length!==ins.inputs[k].length)delete ins.inputs[k]
       for(const k of Object.keys(ins.bindings||{}))if(!compiled.params[k]||previousWidths[k]!==compiled.params[k].length)delete ins.bindings[k]
       for(const [k,path] of Object.entries(ins.links||{}))if(!compiled.params[k]||!safePath(path,typeMap(p),compiled.params[k].length,compiled.scope))delete ins.links[k]
     }
     p.library[i]=def
   }
 }else if(a.op==='deleteModule'){
   p.library=p.library.filter(m=>m.id!==a.script)
   for(const o of [p,...p.emitters])o.scripts=(o.scripts||[]).filter(m=>m.script!==a.script)
 }else if(a.op==='instance'){
   const host=a.id==='system'?p:e(),stack=host.scripts??=[]
   const i=stack.findIndex(x=>x.id===a.instance)
   if(a.remove){check(i>=0,'模块实例不存在');stack.splice(i,1)}
   else{
     const original=a.copyFrom?stack.find(x=>x.id===a.copyFrom):null
     if(a.copyFrom)check(i<0&&original&&idOK(a.instance)&&!a.script,'复制模块需要源实例和新的实例 ID')
     const ins=original?duplicateInstance(original,a.instance,host===p?p.systemCurves:host.curves):i<0?{script:a.script,id:a.instance||tag(),enabled:true,inputs:{}}:stack.splice(i,1)[0]
     if(a.stage!==undefined)ins.stage=a.stage
     if(a.label!==undefined)ins.label=a.label
     if(a.note!==undefined)ins.note=a.note
     if(a.enabled!=null)ins.enabled=!!a.enabled
     if(a.inputs)ins.inputs={...ins.inputs,...clone(a.inputs)}
     if(a.links)for(const [name,path] of Object.entries(a.links)){
       if(!validUser(name))throw Error('无效输入名')
       ins.links??={}
       if(path===null)delete ins.links[name];else{ins.links[name]=path;if(ins.bindings)delete ins.bindings[name]}
     }
     for(const [name,b] of Object.entries(a.bindings||{})){
       check(validUser(name),'无效输入名')
       ins.bindings??={}
       if(b===null)delete ins.bindings[name]
       else{ins.bindings[name]=clone(b);if(ins.links)delete ins.links[name]}
     }
     if(a.reset){delete ins.inputs[a.reset];if(ins.links)delete ins.links[a.reset];if(ins.bindings)delete ins.bindings[a.reset]}
     stack.splice(a.index??(original?stack.indexOf(original)+1:i<0?stack.length:i),0,ins)
   }
 }else if(a.op==='layout')e().editorPos=a.position
 else return false
 return true
}
export function lifeClock(t,c,tail=0){
 const delay=c.delay,period=c.duration+c.interval+(c.firstOnly?0:delay),max=c.loop==='once'?1:c.loop==='multiple'?c.loops:Infinity
 const elapsed=t-delay+c.warmup
 const loop=Math.min(max-1,Math.max(0,Math.floor(elapsed/period)))
 const local=elapsed-loop*period
 const active=local>=0&&local<c.duration
 const after=Math.max(0,local-c.duration)
 const keep=!active&&local>=0&&c.response!=='kill'&&after<tail
 const ended=!active&&!keep&&local>=0&&loop+1>=max
 const state=active?0:keep||c.response==='continue'||!ended?1:c.response==='kill'?3:2
 return {age:Math.max(0,t+c.warmup),loop,local:Math.max(0,local),norm:clamp(local/c.duration),active,keep,state,after,period}
}
export function trackValue(t,time){
 if(t.keys.length===1)return t.keys[0][1]
 return curveAt(curve(t.keys,t.type),time)
}
const scriptsCache=new WeakMap()
// A drag mutates a single preview snapshot. Rebuild the packed curve data on
// each edit, while leaving the GPU pipeline cache keyed by shader text intact.
export function invalidatePrograms(p){scriptsCache.delete(p)}
function compiled(p){
 if(scriptsCache.has(p))return scriptsCache.get(p)
 const mods=new Map((p.library||[]).map(m=>[m.id,{...m,...compileModule(m,p)}]))
 const programs=new Map(p.emitters.map(e=>[e.id,particleProgram(p,e)]))
 const cache={mods,programs,properties:expandedParameters(p)};scriptsCache.set(p,cache);return cache
}
function execute(mods,stack,vars,stage,curves,user,order){
 const sequence=order?order.map(k=>k==='spawn'?k:stack.find(s=>s.id===k.slice(7))):stack||[]
 for(const ins of sequence){
  if(ins==='spawn'){
   const rate=vars['Emitter.SpawnRate'][0]
   vars['Emitter.SpawnInterval']=[rate>0?1/rate:0]
   continue
  }
  const def=mods.get(ins.script)
  if((ins.stage||def?.stage)===stage&&ins.enabled){
    const overrides={...ins.inputs}
    for(const [key,path] of Object.entries(ins.links||{}))overrides[key]=readLink(vars,path).slice()
    for(const [k,b] of Object.entries(ins.bindings||{})){
      const seed=(vars['Engine.Emitter.InstanceSeed']||vars['Engine.System.RandomSeed'])[0]+stack.indexOf(ins)*131+Object.keys(def.params).indexOf(k)*17
      overrides[k]=moduleValue(b,vars,curves,user,seed)
    }
    def.exec(vars,overrides)
    for(const key of Object.keys(def.params))delete vars['Module.'+key]
    for(const key of Object.keys(def.locals))delete vars[key]
  }
 }
}
const put=(ctx,ns,values)=>{for(const [k,v] of Object.entries(values))ctx[ns+'.'+k]=asArray(v).slice()}
function loopVars(clock,c){return {Age:clock.age,LoopedAge:clock.local,NormalizedLoopAge:clock.norm,CurrentLoopDuration:c.duration,CurrentLoopDelay:c.interval,LoopCount:clock.loop,ExecutionState:clock.state}}
export function evaluateScene(p,time,dt,baseCam,overrideAge,realTime=time){
 if(!p.sequence||p._evaluated)return {project:p,cam:baseCam}
 const q=p.sequence,cam={...baseCam},scene={...p.scene,objects:p.scene.objects.map(o=>({...o}))},user={...p.user},layers=p.emitters.map(e=>({...e}))
 const age=overrideAge??Math.max(0,time-q.start)*q.speed,enabled=time>=q.start&&time<q.end
 for(const tr of q.tracks)if(tr.enabled){
  const v=trackValue(tr,time)
  const obj=tr.target==='owner'?scene:tr.target==='camera'?cam:tr.target==='user'?user:layers.find(e=>e.id===tr.target)||scene.objects.find(o=>o.id===tr.target)
  if(obj)obj[tr.key]=v
 }
 cam.zoom=clamp(cam.zoom,.08,12)
 const {mods,programs,properties}=compiled(p)
 const shared={},xyz=['x','y','z'],offset=xyz.map(k=>scene[k]),velocity=xyz.map(k=>{const tr=q.tracks.find(t=>t.target==='owner'&&t.enabled&&t.key===k);return tr&&dt>0?(scene[k]-trackValue(tr,time-dt))/dt:0})
 for(const [path,v] of Object.entries(properties))if(path.startsWith('System.'))shared[path]=v.slice()
 put(shared,'User',expandUser(p.userTypes,user))
 put(shared,'Engine',{Time:time,RealTime:realTime,DeltaTime:dt,InverseDeltaTime:dt>0?1/dt:0,TimeSinceRendered:0,'Owner.Position':offset,'Owner.Scale':[1,1,1],'Owner.Velocity':velocity,'Owner.SystemXAxis':[1,0,0],'Owner.SystemYAxis':[0,1,0],'Owner.SystemZAxis':[0,0,1],'Owner.LODDistance':8/cam.zoom})
 const estimate=layers.filter(e=>e.enabled).reduce((v,e)=>v+Math.round((e.rate*e.life+e.burst)*p.quality),0)
 put(shared,'System',{...loopVars(lifeClock(0,p.state),p.state),NumEmitters:layers.length,NumParticles:estimate,SignificanceIndex:0,TimeScale:1,Scale:1})
 // The browser simulates one system instance and one simulation step per evaluation.
 const systemAliases=()=>{
   for(const k of ['SignificanceIndex','NumParticles','NumEmitters','Age'])shared['Engine.System.'+k]=shared['System.'+k]
   shared['Engine.Owner.ExecutionState']=shared['System.ExecutionState']
   shared['Engine.System.TickCount']=[Math.floor(shared['System.Age'][0]*q.fps)]
 }
 put(shared,'Engine',{WorldDeltaTime:dt,'Owner.TimeSinceRendered':0,'Owner.LODDistanceFraction':clamp(8/cam.zoom/100),'System.NumEmittersAlive':layers.filter(e=>e.enabled).length,'System.RandomSeed':layers[0].seed,'System.CurrentTimeStep':0,'System.NumTimeSteps':1,'System.TimeStepFraction':1,NumSystemInstances:1,GlobalSpawnCountScale:p.quality})
 systemAliases()
 execute(mods,p.scripts,shared,'systemSpawn',p.systemCurves,user)
 const systemAt=()=>lifeClock(age*clamp(shared['System.TimeScale'][0],0,10),p.state,Math.max(...layers.map(e=>e.life/Math.max(.001,e.timing.ageScale))))
 let sys=systemAt()
 put(shared,'System',loopVars(sys,p.state));systemAliases();execute(mods,p.scripts,shared,'systemUpdate',p.systemCurves,user)
 if(p.scripts.length){sys=systemAt();put(shared,'System',loopVars(sys,p.state))}
 systemAliases()
 const scale=clamp(shared['System.Scale'][0],.001,20)
 shared['Engine.Owner.Scale']=[scale,scale,scale]
 for(const e of layers){
   let tm=e.timing;const config=tm.mode==='system'?p.state:tm
   const t=tm.mode==='system'?sys.local:sys.age-Math.max(0,e.start-q.start)*q.speed*clamp(shared['System.TimeScale'][0],0,10)-p.state.delay
   const clock=tm.mode==='system'?sys:lifeClock(t,config,e.life/Math.max(.001,tm.ageScale))
   const ctx={...shared}
   for(const [path,v] of Object.entries(properties))if(path.startsWith('Emitter.'))ctx[path]=v.slice()
   put(ctx,'Emitter',{...loopVars(lifeClock(0,config),config),SimulationPosition:[e.x,e.y,e.z],SpawnRate:e.rate,SpawnCount:e.burst,NumParticles:Math.round((e.rate*e.life+e.burst)*p.quality),RandomSeed:e.seed,LifeTime:e.life,Velocity:[e.speed,e.rise,e.spread],Radius:e.radius,Gravity:e.gravity,SpawnProbability:tm.probability})
   const limits=e.scalability||scalabilityDefaults,dist=shared['Engine.Owner.LODDistance'][0]
   const mult=limits.enabled?limits.spawnScale:1
   put(ctx,'Engine',{'Owner.LODDistanceFraction':clamp(dist/Math.max(.001,limits.maxDistance)),'Emitter.SpawnCountScale':tm.rateScale*mult,'Emitter.InstanceSeed':e.seed,'Emitter.ID':layers.indexOf(e)})
   ctx['Engine.Emitter.SimulationPosition']=ctx['Emitter.SimulationPosition']
   ctx['Engine.Emitter.NumParticles']=ctx['Emitter.NumParticles']
   ctx['Emitter.SpawnInterval']=[e.rate>0?1/e.rate:0]
   put(ctx,'Emitter',loopVars(clock,config))
   e._user=user
   applyUniformInputs(e,ctx,p,time,clock.norm,dt);tm=e.timing
   put(ctx,'Emitter',loopVars(lifeClock(0,config),config))
   ctx['Engine.Emitter.InstanceSeed']=[e.seed]
   ctx['Engine.Emitter.SpawnCountScale']=[tm.rateScale*mult]
   execute(mods,e.scripts,ctx,'emitterSpawn',e.curves,user)
   put(ctx,'Emitter',loopVars(clock,config));execute(mods,e.scripts,ctx,'emitterUpdate',e.curves,user,e.stackOrder?.emitterUpdate)
   const get=k=>ctx['Emitter.'+k][0]
   e._culled=limits.enabled&&(dist<limits.minDistance||dist>limits.maxDistance||p.quality<limits.minQuality)
   e.rate=clamp(get('SpawnRate')*tm.rateScale*mult,0,30000);e.burst=clamp(Math.round(get('SpawnCount')*mult),0,80000)
   ctx['Emitter.SpawnRate']=[e.rate];ctx['Emitter.SpawnCount']=[e.burst]
   e.life=clamp(get('LifeTime'),.01,120);e.radius=clamp(get('Radius')*scale,0,100)
   e.gravity=get('Gravity');[e.speed,e.rise,e.spread]=ctx['Emitter.Velocity'];[e.x,e.y,e.z]=ctx['Emitter.SimulationPosition'].map((v,j)=>v+offset[j])
   ctx['Emitter.SimulationPosition']=[e.x,e.y,e.z]
   e._vars=ctx;e._program=programs.get(e.id)
   e._clock={...clock,probability:clamp(get('SpawnProbability')),after:Math.max(clock.after,sys.after),drain:clock.keep||sys.keep}
   e._dynamic=Object.keys(e.bindings).length>0||q.tracks.length>0||p.scripts.length>0||e.scripts.length>0
   e._visible=!e._culled&&enabled&&time>=e.start&&time<e.end&&(sys.active||sys.keep)&&(clock.active||clock.keep)
   if(!enabled||!e.enabled||time<e.start||time>=e.end)ctx['Emitter.ExecutionState']=[2]
   else if(!sys.active)ctx['Emitter.ExecutionState']=[sys.state]
   ctx['Emitter.NumParticles'][0]=e.enabled&&e._visible?Math.round((e.rate*e.life+e.burst)*p.quality):0
   ctx['Emitter.SpawnInterval'][0]=e.rate>0?1/e.rate:0
 }
 bindReceivers(layers)
 shared['Engine.System.NumEmittersAlive'][0]=layers.filter(e=>e.enabled&&e._visible).length
 shared['System.NumParticles'][0]=layers.reduce((n,e)=>n+e._vars['Emitter.NumParticles'][0],0)
 return {project:{...p,user,emitters:layers,scene,_evaluated:true,_shared:shared},cam}
}
export function frameAge(ui,p,delta){
 const q=p.sequence
 if(!q)return undefined
 const t=ui.time,prev=ui._prevTime??t,inside=t>=q.start&&t<q.end
 const rewind=t<prev-.0001
 if(q.mode==='tick'){
   if(!inside)ui._tick=0
   else ui._tick=(ui._tick||0)+delta*q.speed
 }else if(q.mode==='noSeek'){
   if(rewind||!inside)ui._anchor=t
   ui._tick=Math.max(0,t-Math.max(q.start,ui._anchor??q.start))*q.speed
 }else ui._tick=Math.max(0,t-q.start)*q.speed
 ui._prevTime=t
 return ui._tick
}
export const extraCatalog={syntax:'input float Gain = 1 或 input vec3 Axis = 1, 0, 0。用 Module.Gain 读取。let float Speed = length(Particles.Velocity) 后可读写 Local.Speed。支持分量 xyzw / rgba、算术、比较、select(condition,trueValue,falseValue)。Particles.Custom0..3 可在同粒子生成和更新间共享 vec4。',actions:{scalability:'{op:scalability,id,values:{enabled,minDistance,maxDistance,spawnScale,minQuality}}',defineModule:'module:{id,name,stage,source}',deleteModule:'script = 定义 ID，删除全部实例',instance:'id 为发射器或 system，instance 是实例 ID，script 是定义 ID，inputs 覆盖命名输入，links 把模块输入链接到参数路径或用 null 解除，reset 恢复单项，index 排序，enabled 启停，remove 删除',user:'name、type、value(标量或向量) 或 rename，remove。重命名同步更改所有引用',timing:'id 为 system 或发射器，values 为时序字段',track:'target 为 owner/camera/user/发射器ID/物体ID，key 为属性名，keys 为秒值对，type 为 smooth/step/linear，at + value 写入单键，deleteKey、remove 或 enabled 控制轨道',scene:'values 含 environment, brightness, bounds, ground, x,y,z 和 objects 数组。对象 kind 为 cube、platform 或 sphere',sequence:'values 含 start, end, mode, fps, speed, snap, tracks',layout:'position 为两个数字'},stages,attributes:'Engine / System / Emitter / Particles / User / Module',examples:[
 {op:'user',name:'Gain',value:1.2},{op:'timing',values:{mode:'self',loop:'multiple',loops:2,duration:2,delay:.1,interval:.2,response:'complete',lifeRandom:.3}},
 {op:'defineModule',module:{id:'lift',name:'波动',stage:'particleUpdate',source:examples.particleUpdate}},{op:'instance',script:'lift',instance:'wave1',inputs:{Amplitude:[.35]}},
 {op:'sequence',values:{start:0,end:6,mode:'desired',fps:60}},{op:'track',target:'camera',key:'yaw',type:'smooth',keys:[[0,0],[4,2]]},{op:'scene',values:{environment:'studio',ground:-1.3}}
]}

