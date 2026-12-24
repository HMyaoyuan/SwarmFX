import {sharedCurveKey,arrayTypes,elementWidth,elementType,defaultUser} from './user-schema.js'
import {clamp,clone,hash,curveAt,expression,graphFn} from './math.js'
import {typeMap} from './modules.js'

export {userKinds} from './user-schema.js'
export const dim=v=>Array.isArray(v)?v.length:1
export const inferred=v=>['','float','vec2','vec3','vec4'][dim(v)]
export const validUser=k=>typeof k==='string'&&/^[\p{L}_][\p{L}_\p{N}]{0,63}$/u.test(k)&&!['__proto__','prototype','constructor'].includes(k)
export const fieldLabels={attraction:'Attraction Strength',attractRadius:'Attraction Radius',falloff:'Falloff Exponent',attractX:'Attractor Position X',attractY:'Attractor Position Y',attractZ:'Attractor Position Z',speedLimit:'Speed Limit',rate:'SpawnRate',burst:'Spawn Count',seed:'Random Seed',life:'Lifetime',radius:'Radius',width:'Thickness',arms:'Arms',twist:'Twist',x:'Position X',y:'Position Y',z:'Position Z',speed:'Velocity Speed',rise:'Velocity Z',spread:'Velocity Spread',spin:'Vortex Force Amount',pull:'Attraction Strength',gravity:'Gravity Z',drag:'Drag',noise:'Noise Strength',frequency:'Noise Frequency',fluid:'Fluid Strength',lift:'Buoyancy',turbulence:'Turbulence',viscosity:'Dissipation',floor:'Plane Height',bounce:'Restitution',eventCount:'Spawn Number',eventLife:'Lifetime',eventSpeed:'Velocity Speed',eventSize:'Sprite Size',size:'Sprite Size',variance:'Size Randomness',alpha:'Alpha',glow:'Glow',sharpness:'Softness',stretch:'Aspect Ratio',trail:'Ribbon Lifetime',uvSpin:'Rotation Rate',rotation:'Sprite Rotation',probability:'Spawn Probability',rateScale:'Spawn Rate Scale',burstTime:'Spawn Time',lifeRandom:'Lifetime Randomness',initialAge:'Initial Age',ageScale:'Age Rate',kill:'Kill Particles When Lifetime Has Elapsed',initialColor:'Color',initialSize:'Sprite Size',initialVelocity:'Velocity',initialPosition:'Position',initialMass:'Mass'}
export const initialValues={initialColor:[1,1,1,1],initialSize:[1,1],initialVelocity:[0,0,0],initialPosition:[0,0,0],initialMass:1}
export const timingLimits={probability:[0,1],rateScale:[0,10],burstTime:[0,60],lifeRandom:[0,.99],initialAge:[0,.99],ageScale:[0,10],kill:[0,1]}
export const uniformKeys=['attraction','attractRadius','falloff','attractX','attractY','attractZ','speedLimit','rate','life','seed','burst','arms','twist','spread','fluid','lift','turbulence','viscosity','floor','bounce','eventCount','eventLife','eventSpeed','eventSize','rotation','uvSpin','sharpness','trail',...Object.keys(timingLimits),...Object.keys(initialValues)]
export const particlePaths=['Particles.Age','Particles.NormalizedAge','Particles.Lifetime','Particles.Random']
export const functions={
 'Distance Between Positions':{A:[0,0,0],B:[0,0,0]},'Float from Curve':null,'Lerp Float':{A:0,B:1,Alpha:.5},'Mask Float':{Mask:1,'Mask Parameter':1,'Masked Float':1,'Passthrough Float':0},'Multiply Float':{A:1,B:1},'Multiply Float by Int':{A:1,B:1},'Random Range Float':null,'Return Normalized Exec Index':{},'Select Float from Array':{'Direct Array Index':0,'Float Selection Array':[0,1]},Waveform:{Frequency:1,Amplitude:1,Offset:0,Phase:0},
 'Add Float':{A:0,B:0},'Subtract Float':{A:1,B:0},'Divide Float':{A:1,B:1},'Clamp Float':{Value:0,Min:0,Max:1},'Power Float':{Base:1,Exponent:2},'Sine':{Value:0},'Absolute Float':{Value:0},'One Minus Float':{Value:0}
}
export const safePath=(path,types,n=1,scope='particle',builtin=false)=>{
 if(typeof path!=='string')return false
 const suffix=path.match(/\.([xyzwrgba])$/)
 if(suffix&&!Object.hasOwn(types,path)){
   const parent=path.slice(0,-2)
   return n===1&&types[parent]>1&&types[parent]>'xyzwrgba'.indexOf(suffix[1])%4&&safePath(parent,types,types[parent],scope,builtin)
 }
 if(!Object.hasOwn(types,path)||types[path]!==n)return false
 if(path.startsWith('Particles.'))return scope==='particle'&&(!builtin||particlePaths.includes(path))
 return scope!=='system'||!(/^(Engine\.)?Emitter\./.test(path))
}
export function readLink(ctx,path){
 if(Object.hasOwn(ctx,path))return ctx[path]
 const v=ctx[path.slice(0,-2)]
 if(v)return [v['xyzwrgba'.indexOf(path.at(-1))%4]]
 throw Error('无法读取 '+path)
}
// Input trees are shared by the stack UI, the command API and the evaluator.
export function inputChild(b,name){
 if(b?.mode==='random')return b[name+'Input']??(b[name+'Path']?{mode:'parameter',path:b[name+'Path']}:b[name+'Curve']?{mode:'curve',channel:b[name+'Curve']}:b[name])
 if(b?.mode==='curve'||b?.mode==='array')return b[name]
 return b?.args?.[name]
}
export function replaceChild(tree,path,value){
 if(!path.length)return value
 const [k,...tail]=path,child=replaceChild(inputChild(tree,k),tail,value)
 const next={...tree}
 if(next.mode==='random'){
   delete next[k+'Path'];delete next[k+'Curve'];delete next[k+'Input']
   if(child?.mode==='parameter')next[k+'Path']=child.path
   else if(child?.mode)next[k+'Input']=child
   else next[k]=child
 }else if(next.mode==='curve'||next.mode==='array')next[k]=child
 else next.args={...next.args,[k]:child}
 return next
}
export function checkInput(b,k,types,curves,depth=0,expect=dim(initialValues[k])){
 if(depth>12||!b||typeof b!=='object')throw Error('无效的动态输入或嵌套超过 12 层')
 const module=k.startsWith('module:'),size=expect,scope=module?k.slice(7):uniformKeys.includes(k)?'emitter':'particle'
 if(module&&['variable','expression','graph'].includes(b.mode))throw Error('请在 Module 中直接编写该表达式')
 const path=(s,n=size)=>{if(!safePath(s,types,n,scope,!module))throw Error('类型或作用域不匹配 '+s+' → '+(fieldLabels[k]||k))}
 const channel=name=>{if(!Object.hasOwn(curves,name)&&!sharedCurveKey(name,types.interfaces))throw Error('找不到曲线 '+name);return name}
 const number=(x,f)=>x==null?f:typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<1e8?x:(()=>{throw Error('输入值必须为有限数字')})()
 if(b.mode==='parameter'){path(b.path);return {mode:b.mode,path:b.path}}
 const scalar=(a,d)=>a?.mode?checkInput(a,k,types,curves,depth+1,1):number(a,d)
 if(b.mode==='array'){
    if(typeof b.path!=='string'||!b.path.startsWith('User.'))throw Error('数组路径无效')
    const type=types.interfaces?.[b.path.slice(5)]
    if(!Object.hasOwn(arrayTypes,type)||!['Get','Length','LastIndex'].includes(b.fn)||(b.fn==='Get'?elementWidth(type):1)!==size)throw Error('数据接口类型不匹配 '+b.path)
    return {mode:'array',path:b.path,fn:b.fn,type,...(b.fn==='Get'?{index:scalar(b.index,0)}:{})}
 }
 if(b.mode==='curve'){
   const value={mode:'curve'}
   if(size===1)value.channel=channel(b.channel||'size')
   else{
     if(!Array.isArray(b.channels)||b.channels.length!==size)throw Error('曲线分量数不匹配')
     value.channels=b.channels.map(channel)
   }
   if(b.index!=null)value.index=scalar(b.index,0)
   if(b.scale!=null)value.scale=scalar(b.scale,1)
   return value
 }
 if(size!==1)throw Error('请选择匹配的向量参数')
 if(b.mode==='function'){
   if(!Object.hasOwn(functions,b.fn)||!functions[b.fn])throw Error('此输入不支持 '+b.fn)
   const args={}
   for(const [name,def] of Object.entries(functions[b.fn])){
     const a=b.args?.[name]??def
     if(Array.isArray(def)){
       if(name!=='Float Selection Array'&&a?.mode==='parameter'){path(a.path,def.length);args[name]={mode:'parameter',path:a.path}}
       else{
         if(!Array.isArray(a)||(name==='Float Selection Array'?(a.length<1||a.length>128):a.length!==def.length))throw Error('向量或数组长度无效')
         args[name]=a.map(v=>number(v,0))
       }
     }else args[name]=scalar(a,def)
   }
   return {mode:b.mode,fn:b.fn,args}
 }
 if(b.mode==='random'){
   const v={mode:b.mode,lo:number(b.lo,.5),hi:number(b.hi,1),sample:b.sample==='age'?'age':'particle',loCurve:b.loCurve?channel(b.loCurve):'',hiCurve:b.hiCurve?channel(b.hiCurve):''}
   for(const side of ['lo','hi']){
    const child=b[side+'Input'],p=b[side+'Path']
    if(child!=null){
     if(!child?.mode||p||v[side+'Curve'])throw Error('随机范围输入含冲突的绑定')
     v[side+'Input']=scalar(child,0)
    }else if(p){path(p);v[side+'Path']=p}
   }
   if(b.recalculate!==undefined)v.recalculate=!!b.recalculate
   if(b.everyFrame!==undefined)v.everyFrame=!!b.everyFrame
   return v
 }
 if(b.mode==='expression'){expression(b.expr);return {mode:b.mode,expr:b.expr}}
 if(['variable','graph'].includes(b.mode))return {mode:b.mode}
 throw Error('未知的动态输入 '+b.mode)
}
const exprCache=new Map(),graphCache=new WeakMap()
function executeExpression(expr,ctx){
 if(!exprCache.has(expr)){if(exprCache.size>180)exprCache.clear();exprCache.set(expr,expression(expr))}
 return exprCache.get(expr)(ctx)
}
export function evalInput(b,e,ctx,rand=ctx.seed){
 const variable=path=>{
   if(ctx.map){const out=readLink(ctx.map,path);return out.length===1?out[0]:out}
   if(path==='Particles.Age')return ctx.age*ctx.life
   if(path==='Particles.NormalizedAge')return ctx.age
   if(path==='Particles.Lifetime')return ctx.life
   if(path==='Particles.Random')return rand
   const v=readLink(e._vars||{},path)
   return v.length===1?v[0]:v
 }
 const arg=a=>a?.mode?evalInput(a,e,ctx,rand):a
 const curve=(name,t)=>{
   const [,user,field]=name.split('.')
   const c=name.startsWith('User.')?e._user[user][field]:e.curves[name]
   if(b.index?.mode==='parameter'&&b.index.path==='Engine.Time')return curveAt(c,t)
   return ctx.sample?ctx.sample(c,t??ctx.age):curveAt(c,t??ctx[c.source]??ctx.age)
 }
 switch(b.mode){
  case 'parameter':return variable(b.path)
  case 'array':{
   const a=e._user?.[b.path.slice(5)]||[],n=elementWidth(b.type),count=a.length/n
   if(b.fn==='Length')return count
   if(b.fn==='LastIndex')return count-1
   if(!count)return defaultUser(elementType(b.type))
   const i=clamp(Math.trunc(arg(b.index)),0,count-1)*n
   return n===1?a[i]:a.slice(i,i+n)
  }
  case 'random':{
    const bound=key=>arg(inputChild(b,key))
    const lo=bound('lo'),hi=bound('hi')
    return lo+(hi-lo)*(ctx.sampleRandom?ctx.sampleRandom(b):rand)
  }
  case 'curve':{
    const index=arg(b.index),scale=arg(b.scale)??1
    const cv=channel=>curve(channel,index)*scale
    return b.channels?b.channels.map(cv):cv(b.channel)
  }
  case 'variable':return ctx.variable
  case 'expression':return executeExpression(b.expr,ctx)
  case 'graph':if(!graphCache.has(e.graph))graphCache.set(e.graph,graphFn(e.graph));return graphCache.get(e.graph)(ctx)
  case 'function':{
   const a=k=>b.args[k]?.mode?evalInput(b.args[k],e,ctx,rand):b.args[k]
   switch(b.fn){
    case 'Return Normalized Exec Index':return ctx.execIndex??rand
    case 'Distance Between Positions':return Math.hypot(...a('A').map((v,i)=>v-a('B')[i]))
    case 'Multiply Float':return a('A')*a('B')
    case 'Multiply Float by Int':return a('A')*Math.trunc(a('B'))
    case 'Lerp Float':return a('A')+(a('B')-a('A'))*a('Alpha')
    case 'Mask Float':return (Math.trunc(a('Mask'))&Math.trunc(a('Mask Parameter')))?a('Masked Float'):a('Passthrough Float')
    case 'Select Float from Array':return a('Float Selection Array')[clamp(Math.floor(a('Direct Array Index')),0,a('Float Selection Array').length-1)]
    case 'Waveform':return a('Offset')+a('Amplitude')*Math.sin((ctx.time*a('Frequency')+a('Phase'))*Math.PI*2)
    case 'Add Float':return a('A')+a('B')
    case 'Subtract Float':return a('A')-a('B')
    case 'Divide Float':return a('B')?a('A')/a('B'):0
    case 'Power Float':return Math.pow(Math.abs(a('Base')),a('Exponent'))
    case 'Clamp Float':return clamp(a('Value'),a('Min'),a('Max'))
    case 'Sine':return Math.sin(a('Value'))
    case 'Absolute Float':return Math.abs(a('Value'))
    case 'One Minus Float':return 1-a('Value')
   }
  }
 }
 throw Error('未实现的输入 '+b.mode)
}
export function randomOffset(b,ctx){
 if(b.mode!=='random')return 0
 return ((b.everyFrame?(ctx?.['Engine.System.TickCount']?.[0]||0)*8191:0)+(b.recalculate?(ctx?.['Emitter.LoopCount']?.[0]||0)*65537:0))&0x7fffff
}
export function applyUniformInputs(e,ctx,p,time,age,dt){
 const active=Object.keys(e.bindings||{}).filter(k=>uniformKeys.includes(k))
 if(!active.length&&!Object.keys(e.initial||{}).length)return
 e.timing={...e.timing};e.initial={...e.initial};e._vars=ctx
 const s={time,age,dt,life:e.life,execIndex:0,system:time/p.duration,variable:p.variable,pi:Math.PI}
 for(const k of active){
   const b=e.bindings[k]
   s.seed=hash(e.seed+uniformKeys.indexOf(k)*131+randomOffset(b,ctx)+(b.sample==='age'?Math.floor(age*255):0))
   s.input=e[k]??e.timing[k]??e.initial[k]??initialValues[k]
   const v=evalInput(b,e,s)
   if(![v].flat().every(Number.isFinite))throw Error('无效的计算结果 '+k)
   if(Object.hasOwn(timingLimits,k))e.timing[k]=k==='kill'?!!v:clamp(v,...timingLimits[k])
   else if(Object.hasOwn(initialValues,k))e.initial[k]=v
   else if(k==='life'&&b.mode==='random'&&b.sample==='particle'){
     const a=clamp(evalInput(b,e,s,0),.1,120),z=clamp(evalInput(b,e,s,1),.1,120)
     e.life=Math.max(a,z);e.timing.lifeRandom=1-Math.min(a,z)/e.life
   }else e[k]=v
 }
 for(const [key,lo,hi,integer] of [['attraction',-10000,10000],['attractRadius',.001,10000],['falloff',0,12],['speedLimit',0,10000],['rate',0,30000],['life',.1,120],['burst',0,80000,1],['seed',0,65535,1],['eventCount',1,8,1],['arms',1,12,1],['spread',0,3],['twist',-12,12],['fluid',0,3],['lift',0,4],['turbulence',0,3],['viscosity',0,1],['floor',-4,4],['bounce',0,1],['eventLife',.05,3],['eventSpeed',0,8],['eventSize',.1,24],['rotation',-180,180],['uvSpin',-8,8],['sharpness',0,1],['trail',.02,1]])if(e.bindings[key])e[key]=clamp(integer?Math.round(e[key]):e[key],lo,hi)
 if(e.initial.initialPosition)[e.x,e.y,e.z]=e.initial.initialPosition
 for(const [key,val] of Object.entries({SpawnRate:e.rate,SpawnCount:e.burst,LifeTime:e.life,RandomSeed:e.seed,SpawnProbability:e.timing.probability,SimulationPosition:[e.x,e.y,e.z],Velocity:[e.speed,e.rise,e.spread]})){
   const dst=ctx['Emitter.'+key]
   if(dst)dst.splice(0,dst.length,...[val].flat())
 }
}
export const richChannel=name=>privateCurve(name)||name?.startsWith('User.')
export const privateCurve=name=>/^[ds]i_[a-zA-Z0-9_]{1,96}$/.test(name)
// UNiagaraStackFunctionInput::SetValueFromClipboardFunctionInput copies data
// interfaces into the destination while keeping linked parameter references.
export function mapInputCurves(input,fn){
 if(!input?.mode)return input
 const out=clone(input)
 const walk=b=>{
   for(const k of ['channel','loCurve','hiCurve'])if(b[k])b[k]=fn(b[k])
   if(b.channels)b.channels=b.channels.map(fn)
   for(const child of [...Object.values(b.args||{}),b.loInput,b.hiInput,b.index,b.scale])if(child?.mode)walk(child)
 }
 walk(out)
 return out
}
export function snapshotInput({b,n,v},curves){
 const data={}
 mapInputCurves(b,k=>{if(!k.startsWith('User.'))data[k]=clone(curves[k]);return k})
 return {b:clone(b),n,v:clone(v),data}
}
export function allocateChannel(pin,curves,reserved=new Set(),system=false){
 const base=(system?'si_':'di_')+pin.replace(/[^A-Za-z0-9_]/g,'_').slice(0,83)
 let k=base,i=1
 while(Object.hasOwn(curves,k)||reserved.has(k))k=base+'_'+i++
 reserved.add(k)
 return k
}
export function pasteInput(clip,pin,curves,system=false){
 const actions=[],reserved=new Set(),map=new Map()
 const b=mapInputCurves(clip.b,k=>{
    if(k.startsWith('User.'))return k
    if(!map.has(k)){
      const key=allocateChannel(pin,curves,reserved,system)
      map.set(k,key)
      actions.push({op:'curve',key,value:clone(clip.data[k])})
    }
    return map.get(k)
 })
 return {actions,b,v:clone(clip.v)}
}
export function visitLinks(o,fn){
 if(!o||typeof o!=='object')return
 for(const k of ['path','loPath','hiPath'])if(o[k])o[k]=fn(o[k])??o[k]
 for(const k of ['channel','loCurve','hiCurve'])if(o[k]?.startsWith('User.'))o[k]=fn(o[k])??o[k]
 if(o.channels)o.channels=o.channels.map(s=>s.startsWith('User.')?fn(s)??s:s)
 for(const arg of [...Object.values(o.args||{}),o.loInput,o.hiInput,o.index,o.scale])if(arg?.mode)visitLinks(arg,fn)
}
export function rewriteParameter(p,old,name){
 const replace=path=>path===old||path.startsWith(old+'.')?name+path.slice(old.length):path
 for(const host of [p,...p.emitters]){
   for(const b of Object.values(host.bindings||{}))visitLinks(b,replace)
   for(const a of host.scripts||[]){
     for(const k in a.links)a.links[k]=replace(a.links[k])
     for(const b of Object.values(a.bindings||{}))visitLinks(b,replace)
   }
 }
 for(const m of p.library)m.source=m.source.replace(/(?<![\p{L}\p{N}_.])(?:User|Particles|Emitter|System)\.[\p{L}\p{N}_]+/gu,replace)
}
export function renameUser(p,old,name){
 if(!validUser(name)||!Object.hasOwn(p.user,old)||Object.keys(p.user).some(k=>k!==old&&k.toLowerCase()===name.toLowerCase()))throw Error('参数名无效或重复')
 const rename=k=>k===old?name:k,remap=obj=>Object.fromEntries(Object.entries(obj).map(([k,v])=>[rename(k),v]))
 p.user=remap(p.user);p.userTypes=remap(p.userTypes||{})
 rewriteParameter(p,'User.'+old,'User.'+name)
 for(const t of p.sequence.tracks)if(t.target==='user')t.key=rename(t.key)
 for(const l of p.production.levels)for(const a of l.actors)for(const k of ['materialParam','assetParam'])if(a[k]===old)a[k]=name
}
export function counts(p,selected){
 const types=typeMap(p),refs={}
 const mark=(path,write,where)=>{
   if(!types[path])path=path.replace(/\.[xyzwrgba]{1,4}$/,'')
   if(!types[path]&&!(path.startsWith('User.')&&Object.hasOwn(p.user,path.split('.')[1])))return
   const base=path.split('.').slice(0,2).join('.')
   if(path.startsWith('User.')||Object.hasOwn(p.parameters||{},base))path=base
   const row=refs[path]??={reads:[],writes:[]}
   row[write?'writes':'reads'].push(where)
 }
 for(const host of [p,...p.emitters.filter(e=>!selected||e.id===selected)]){
   for(const [key,b] of Object.entries(host.bindings||{}))visitLinks(clone(b),s=>{mark(s,false,fieldLabels[key])})
   for(const ins of host.scripts||[]){
     const m=p.library.find(v=>v.id===ins.script),name=ins.label||m.name
     for(const [k,v] of Object.entries(ins.links||{}))mark(v,false,name+'.'+k)
     for(const [k,b] of Object.entries(ins.bindings||{}))visitLinks(clone(b),path=>{mark(path,false,name+'.'+k)})
     for(const s of m.source.replace(/\/\/[^\n]*/g,'').split(/[;\n]/)){
       const [left,...rest]=s.split(/(?<![=!<>])=(?!=)/)
       const target=left.trim().match(/^((?:User|Particles|Engine|Emitter|System)\.[\p{L}\p{N}_.]+)\s*([+\-*/])?$/u)
       if(target){mark(target[1],true,name);if(target[2])mark(target[1],false,name)}
       for(const v of rest.join(' ').match(/(?:User|Particles|System|Engine|Emitter)\.[\p{L}\p{N}_.]+/gu)||[])mark(v,false,name)
     }
   }
   if(host!==p)for(const k of host.modules.filter(k=>!host.muted.includes(k))){
     const rw={spawn:[['Emitter.SpawnRate'],['Emitter.SpawnCount']],shape:[['Emitter.Radius','Emitter.SimulationPosition'],['Particles.Position']],motion:[['Emitter.Velocity'],['Particles.Velocity']],color:[['Particles.NormalizedAge'],['Particles.Color']],size:[['Particles.NormalizedAge'],['Particles.SpriteSize']],render:[['Particles.Position','Particles.Color','Particles.SpriteSize'],[]],gravity:[['Emitter.Gravity'],['Particles.Acceleration']],drag:[['Particles.Velocity'],['Particles.Drag']]}[k]
     rw?.forEach((list,i)=>list.forEach(path=>mark(path,i,k)))
   }
 }
 for(const l of p.production.levels)for(const a of l.actors)for(const k of ['materialParam','assetParam'])if(a[k])mark('User.'+a[k],false,a.name)
 for(const t of p.sequence.tracks)if(t.target==='user')mark('User.'+t.key,true,'Sequencer')
 return refs
}
