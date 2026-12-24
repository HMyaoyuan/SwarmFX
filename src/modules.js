import {orderedSpawn,orderedUpdate} from './trajectory-code.js'
import {isInstance,rowId,stackRows} from './stack-order.js'
import {curlNoise} from './curl-field.js'
import {expandUser,expandedParameters,ownsParameter} from './user-schema.js'
import {moduleValue,emitModuleValue} from './module-input.js'
import {readLink} from './links.js'
import {clamp,hash} from './math.js'

// A typed, side-effect limited parameter-map language. Both WGSL and the CPU
// interpreter consume this AST. User text never enters a JS evaluator or WGSL.
export const stages={systemSpawn:'系统生成',systemUpdate:'系统更新',emitterSpawn:'发射器生成',emitterUpdate:'发射器更新',particleSpawn:'粒子生成',particleUpdate:'粒子更新'}
export const attributes={
 Engine:{WorldDeltaTime:1,'Owner.TimeSinceRendered':1,'Owner.LODDistanceFraction':1,'Owner.ExecutionState':1,'Emitter.NumParticles':1,'Emitter.SimulationPosition':3,'Emitter.SpawnCountScale':1,'Emitter.InstanceSeed':1,'Emitter.ID':1,'System.TickCount':1,'System.NumEmittersAlive':1,'System.SignificanceIndex':1,'System.RandomSeed':1,'System.CurrentTimeStep':1,'System.NumTimeSteps':1,'System.TimeStepFraction':1,'System.NumParticles':1,'System.NumEmitters':1,NumSystemInstances:1,GlobalSpawnCountScale:1,'System.Age':1,Time:1,DeltaTime:1,InverseDeltaTime:1,RealTime:1,TimeSinceRendered:1,'Owner.Position':3,'Owner.Scale':3,'Owner.Velocity':3,'Owner.SystemXAxis':3,'Owner.SystemYAxis':3,'Owner.SystemZAxis':3,'Owner.LODDistance':1},
 System:{CurrentLoopDelay:1,Age:1,LoopedAge:1,NormalizedLoopAge:1,CurrentLoopDuration:1,LoopCount:1,ExecutionState:1,NumEmitters:1,NumParticles:1,SignificanceIndex:1,TimeScale:1,Scale:1},
 Emitter:{SpawnInterval:1,Age:1,LoopedAge:1,NormalizedLoopAge:1,CurrentLoopDuration:1,CurrentLoopDelay:1,LoopCount:1,ExecutionState:1,SimulationPosition:3,SpawnRate:1,SpawnCount:1,NumParticles:1,RandomSeed:1,LifeTime:1,Velocity:3,Radius:1,Gravity:1,SpawnProbability:1},
 Particles:{MaterialRandom:1,Custom0:4,Custom1:4,Custom2:4,Custom3:4,Age:1,NormalizedAge:1,Lifetime:1,UniqueID:1,ID:1,ExecutionIndex:1,Random:1,Position:3,Velocity:3,Acceleration:3,Color:4,SpriteSize:2,SpriteRotation:1,Mass:1,Alive:1,Drag:1,Scale:3,DynamicMaterialParameter:4,Glowing:1}
}
export const examples={
 particleUpdate:`input float Amplitude = 0.35
input float Frequency = 4
Particles.Position.y += sin(Particles.NormalizedAge * 6.283 + Engine.Time * Module.Frequency) * Module.Amplitude
Particles.Color.b *= 1.4
Particles.SpriteSize *= 1 + 0.3 * sin(Particles.Age * 5)`,
 particleSpawn:`input float Speed = 0.45
Particles.Velocity += vec3(cos(Particles.Random * 6.283), 0, sin(Particles.Random * 6.283)) * Module.Speed
Particles.Color.r *= Particles.Random`,
 emitterUpdate:`input float Rate = 800
Emitter.SpawnRate = Module.Rate * (1 + 0.5 * sin(Emitter.LoopedAge * 3))`,
 emitterSpawn:`input float Radius = 1.6
Emitter.Radius = Module.Radius`,
 systemUpdate:`input float Strength = 0.2
System.Scale = 1 + sin(System.Age * 2) * Module.Strength`,
 systemSpawn:`input float Speed = 1
System.TimeScale = Module.Speed`
}
export const availableWrites={
 system:['System.Scale','System.TimeScale'],
 emitter:['Emitter.SpawnRate','Emitter.SpawnCount','Emitter.Radius','Emitter.LifeTime','Emitter.Velocity','Emitter.Gravity','Emitter.SpawnProbability','Emitter.SimulationPosition'],
 particle:['Particles.Custom0','Particles.Custom1','Particles.Custom2','Particles.Custom3','Particles.Position','Particles.Velocity','Particles.Acceleration','Particles.Color','Particles.SpriteSize','Particles.SpriteRotation','Particles.Mass','Particles.Alive','Particles.Drag','Particles.Scale','Particles.DynamicMaterialParameter','Particles.Glowing']
}
const funcs={
 sin:[1,Math.sin],cos:[1,Math.cos],tan:[1,Math.tan],abs:[1,Math.abs],floor:[1,Math.floor],ceil:[1,Math.ceil],round:[1,Math.round],sqrt:[1,v=>Math.sqrt(Math.abs(v))],exp:[1,Math.exp],sign:[1,Math.sign],fract:[1,x=>x-Math.floor(x)],saturate:[1,x=>clamp(x)],min:[2,Math.min],max:[2,Math.max],pow:[2,(a,b)=>Math.pow(Math.abs(a),b)],mix:[3,(a,b,x)=>a+(b-a)*x],clamp:[3,(x,l,h)=>clamp(x,l,h)],smoothstep:[3,(a,b,x)=>{const t=clamp((x-a)/(b-a||.000001));return t*t*(3-2*t)}],step:[2,(a,b)=>+(b>=a)],select:[3,(c,a,b)=>c?a:b]
}
export const scriptOps=[...Object.keys(funcs),'vec2','vec3','vec4','dot','length','normalize','cross','lerp','curlNoise']
const arr=v=>Array.isArray(v)?v:[v]
const notation=n=>'fxNum('+(Number.isInteger(n)?n+'.0':String(n))+')'
function scalarOp(op,...a){
  switch(op){
  case '+':return a[0]+a[1];case '-':return a[0]-a[1];case '*':return a[0]*a[1];case '/':return Math.abs(a[1])<1e-7?0:a[0]/a[1]
  case '>':return +(a[0]>a[1]);case '<':return +(a[0]<a[1]);case '>=':return +(a[0]>=a[1]);case '<=':return +(a[0]<=a[1]);case '==':return +(a[0]===a[1]);case '!=':return +(a[0]!==a[1])
  default:return funcs[op][1](...a)
  }
}
const cmp=['>','<','>=','<=','==','!=']
function gpuOp(op,a){
  if(cmp.includes(op))return `select(0.,1.,${a[0]} ${op} ${a[1]})`
  if(op==='/')return `fxDiv(${a})`
  if('+-*'.includes(op))return `(${a[0]} ${op} ${a[1]})`
  if(op==='select')return `select(${a[2]},${a[1]},${a[0]}!=0.)`
  if(op==='sqrt')return `sqrt(abs(${a}))`
  if(op==='pow')return `pow(abs(${a[0]}),${a[1]})`
  if(op==='saturate')return `clamp(${a},0.,1.)`
  return `${op}(${a})`
}
function component(name,types){
 if(Object.hasOwn(types,name))return [name,Array.from({length:types[name]},(_,i)=>i)]
 const m=name.match(/^(.+)\.([xyzwrgba]{1,4})$/)
 if(m&&Object.hasOwn(types,m[1])){
   const ix=[...m[2]].map(c=>'xyzwrgba'.indexOf(c)%4)
   if(ix.some(i=>i>=types[m[1]]))throw Error('分量越界 '+name)
   return [m[1],ix]
 }
 throw Error('找不到参数 '+name)
}
function parseExpr(src,types){
  const ts=src.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][-+]?\d+)?|[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}_][\p{L}\p{N}_]*)*|>=|<=|==|!=|[^\s]/gu)||[]
  if(ts.length>160)throw Error('单条表达式最多 160 个词元')
  let i=0,cost=0
  const val=n=>({read:()=>n,emit:()=>notation(n)})
  function op(k,...args){
    const work=1+args.reduce((s,x)=>s+(x.work||1),0)
    if(++cost>280||work>1200)throw Error('表达式过于复杂，请分行')
    return {work,read:c=>scalarOp(k,...args.map(a=>a.read(c))),emit:c=>gpuOp(k,args.map(a=>a.emit(c)))}
  }
  function map(k,args){
    const n=Math.max(...args.map(a=>a.length))
    if(args.some(a=>a.length!==n&&a.length!==1))throw Error('向量维度不一致')
    return Array.from({length:n},(_,j)=>op(k,...args.map(a=>a[j%a.length])))
  }
  function call(k,args){
    if(k==='lerp')k='mix'
    if(k==='curlNoise'){
      if(args.length!==2||args[0].length!==3||args[1].length!==1)throw Error('curlNoise 需要 Vector 位置和浮点种子')
      const list=args.flat(),work=12+list.reduce((n,x)=>n+(x.work||1),0)
      if(work>1200)throw Error('旋度噪声表达式过于复杂')
      let last,vector
      return [0,1,2].map(i=>({work,read(c){
        const v=list.map(a=>a.read(c))
        if(!last||v.some((n,j)=>last[j]!==n)){last=v;vector=curlNoise(...v)}
        return vector[i]
      },emit(c){
        const field='sfCurl(vec3f('+args[0].map(a=>a.emit(c)).join(',')+'),'+args[1][0].emit(c)+')'
        return c.emitField(field)+'.'+'xyz'[i]
      }}))
    }
    if(/^vec[234]$/.test(k)){
      const v=args.flat(),n=+k[3]
      if(v.length===1)return Array(n).fill(v[0])
      if(v.length!==n)throw Error(k+' 的维度不符')
      return v
    }
    if(k==='cross'&&args.length===2&&args.every(a=>a.length===3))return [0,1,2].map(j=>op('-',op('*',args[0][(j+1)%3],args[1][(j+2)%3]),op('*',args[0][(j+2)%3],args[1][(j+1)%3])))
    if((k==='dot'&&args.length===2)||(['normalize','length'].includes(k)&&args.length===1)){
      const products=map('*',[args[0],args[1]||args[0]])
      const dot=products.reduce((x,y)=>op('+',x,y))
      if(k==='dot')return [dot]
      const length=op('sqrt',dot)
      if(k==='length')return [length]
      return map('/',[args[0],[length]])
    }
    if(!Object.hasOwn(funcs,k)||args.length!==funcs[k][0])throw Error('函数或参数个数错误 '+k)
    return map(k,args)
  }
  function expr(min=0){
    const t=ts[i++];let v
    if(t==='-')v=map('*',[[val(-1)],expr(4)])
    else if(t==='('){v=expr();if(ts[i++]!==')')throw Error('缺少右括号')}
    else if(t==='PI'||t==='pi')v=[val(Math.PI)]
    else if(t==='true'||t==='false')v=[val(+(t==='true'))]
    else if(Number.isFinite(+t)&&Math.abs(+t)<1e12)v=[val(+t)]
    else if(ts[i]==='('){
      i++;const args=[]
      do{args.push(expr())}while(ts[i]===','&&++i)
      if(ts[i++]!==')')throw Error('函数参数缺少右括号')
      v=call(t,args)
    }else{
      if(!t)throw Error('表达式不完整')
      const [base,ix]=component(t,types)
      v=ix.map(j=>({read:ctx=>ctx[base][j],emit:ctx=>ctx[base][j]}))
    }
    while(i<ts.length){
      const k=ts[i],rank=cmp.includes(k)?1:['+','-'].includes(k)?2:['*','/'].includes(k)?3:0
      if(rank<=min)break
      i++;v=map(k,[v,expr(rank)])
    }
    return v
  }
  const result=expr()
  if(i!==ts.length)throw Error('无法识别 '+ts[i])
  return result
}
export function typeMap(p){
 const types={}
 for(const [space,a] of Object.entries(attributes))for(const [k,n] of Object.entries(a))types[space+'.'+k]=n
 for(const [k,v] of Object.entries(expandUser(p.userTypes,p.user||{})))types['User.'+k]=arr(v).length
 for(const [path,values] of Object.entries(expandedParameters(p)))types[path]=values.length
 Object.defineProperty(types,'interfaces',{value:p.userTypes||{},enumerable:false})
 return types
}
const statements=source=>source.split('\n').flatMap((s,i)=>s.split('//')[0].split(';').map(v=>[i+1,v.trim()]))
const inputDeclaration=/^input\s+(float|vec[234])\s+([A-Za-z_]\w{0,31})\s*=\s*(.+)$/
// Declarations remain readable even while a batch is replacing retired attributes.
export function moduleInputWidths(def){
 return Object.fromEntries(statements(def.source).flatMap(([,s])=>{
   const m=s.match(inputDeclaration)
   return m?[[m[2],+m[1][3]||1]]:[]
 }))
}
export function compileModule(def,p){
 if(!Object.hasOwn(stages,def.stage)||typeof def.source!=='string'||def.source.length>4800)throw Error('无效的 Module 阶段或源码长度')
 const scope=def.stage.replace(/Spawn|Update/,'')
 const types=typeMap(p),params={},locals={},lines=[],refs=new Set()
 for(const name of Object.keys(types))if(scope!=='particle'&&name.startsWith('Particles.')||scope==='system'&&(name.startsWith('Emitter.')||name.startsWith('Engine.Emitter.')))delete types[name]
 for(const [line,s] of statements(def.source)){
  if(!s)continue
  try{
   const input=s.match(inputDeclaration)
   if(input){
     const name=input[2],values=input[3].replace(/^vec[234]\((.*)\)$/,'$1').split(',').map(Number)
     const n=+input[1][3]||1
     if(Object.hasOwn(types,'Module.'+name)||name==='__proto__'||values.length!==n||!values.every(x=>Number.isFinite(x)&&Math.abs(x)<1e8))throw Error('输入重名或默认值维度不对')
     types['Module.'+name]=n;params[name]=values;continue
   }
   const local=s.match(/^let\s+(float|vec[234])\s+([A-Za-z_]\w{0,31})\s*=\s*(.+)$/)
   if(local){
     const name='Local.'+local[2]
     if(Object.hasOwn(types,name))throw Error('局部变量重名 '+name)
     const n=+local[1][3]||1,rhs=parseExpr(local[3],types)
     if(rhs.length!==n&&rhs.length!==1)throw Error('局部变量维度不匹配')
     types[name]=locals[name]=n
     for(const dep of local[3].match(/[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}\p{N}_]+)+/gu)||[])refs.add(dep)
     lines.push({line,target:name,ix:Array.from({length:n},(_,i)=>i),op:'',rhs,source:s});continue
   }
   const m=s.match(/^([\p{L}_][\p{L}\p{N}_.]*)\s*([+\-*/]?=)\s*(.*)$/u)
   if(!m)throw Error('请使用 参数 = 表达式')
   const [target,ix]=component(m[1],types)
   if(!Object.hasOwn(locals,target)&&!availableWrites[scope].includes(target)&&!ownsParameter(p,target,scope)&&!(scope==='system'&&target.startsWith('User.')))throw Error('此阶段不能写入 '+target)
   for(const dep of m[3].match(/[\p{L}_][\p{L}\p{N}_]*(?:\.[\p{L}\p{N}_]+)+/gu)||[])refs.add(dep)
   const rhs=parseExpr(m[3],types)
   if(rhs.length!==1&&rhs.length!==ix.length)throw Error('写入维度不一致')
   lines.push({line,target,ix,op:m[2].slice(0,-1),rhs,source:s})
  }catch(e){throw Error('第 '+line+' 行 · '+e.message)}
 }
 if(!lines.some(a=>!a.target.startsWith('Local.'))||lines.length>32||Object.keys(params).length>16)throw Error('每个 Module 需要 1–32 条写入指令，可定义 16 个输入')
 const inputs=Object.entries(params)
 function exec(ctx,overrides={}){
  for(const [k,n] of Object.entries(locals))ctx[k]=Array(n).fill(0)
  for(const [k,v] of inputs)ctx['Module.'+k]=arr(overrides[k]??v)
  for(const a of lines){
    const dst=ctx[a.target],values=a.rhs.map(v=>v.read(ctx))
    for(const [j,ix] of a.ix.entries()){
      const x=values[j%values.length],out=a.op?scalarOp(a.op,dst[ix],x):x
      dst[ix]=Number.isFinite(out)?clamp(out,-1e8,1e8):0
    }
  }
  return ctx
 }
 function generate(ctx){
  let code='{\n',count=0
  for(const [key,n] of Object.entries(locals)){
    const id='fxLocal'+(++count)
    code+='var '+id+':'+(n===1?'f32':'vec'+n+'f')+';\n'
    ctx[key]=comps(id,n)
  }
  for(const a of lines){
    const lhs=ctx[a.target],fields=new Map()
    ctx.emitField=expr=>{
     if(!fields.has(expr)){
      const name='fxCurl'+(++count)
      code+='let '+name+' = '+expr+';\n';fields.set(expr,name)
     }
     return fields.get(expr)
    }
    const tmp=a.rhs.map(v=>{const expr=v.emit(ctx),n='fxTemp'+(++count);code+='let '+n+' = '+expr+';\n';return n})
    for(const [j,ix] of a.ix.entries()){
      const dest=lhs[ix],val=tmp[j%tmp.length]
      code+=dest+' = clamp('+(a.op?gpuOp(a.op,[dest,val]):val)+', -1e8, 1e8);\n'
    }
  }
  return code+'}\n'
 }
 return {params,locals,lines,refs:[...refs],exec,generate,scope}
}
const comps=(s,n)=>Array.from({length:n},(_,i)=>s+(n===1?'':'.'+'xyzw'[i]))
const native={
 'Particles.Custom0':'fxCustom0','Particles.Custom1':'fxCustom1','Particles.Custom2':'fxCustom2','Particles.Custom3':'fxCustom3',
 'Particles.MaterialRandom':'hash(id+12u)','Particles.Age':'fxAge','Particles.NormalizedAge':'fxNorm','Particles.Lifetime':'life','Particles.UniqueID':'f32(id)','Particles.ID':'f32(id)','Particles.ExecutionIndex':'fxIndex','Particles.Random':'g','Particles.Position':'loc','Particles.Velocity':'velocity','Particles.Acceleration':'fxAccel','Particles.Color':'fxColor','Particles.SpriteSize':'fxSize','Particles.SpriteRotation':'fxRotation','Particles.Mass':'fxMass','Particles.Alive':'fxAlive','Particles.Drag':'fxDrag','Particles.Scale':'fxScale','Particles.DynamicMaterialParameter':'fxMaterial','Particles.Glowing':'fxGlow'
}
export function particleProgram(p,e){
 const ctx={},slots=[],parts={particleSpawn:'',particleUpdate:''},scripts=[]
 const types=typeMap(p),custom=expandedParameters(p),particleDefaults={}
 let declarations=''
 for(const [name,n] of Object.entries(types)){
   if(native[name])ctx[name]=comps(native[name],n)
   else if(name.startsWith('Particles.')&&Object.hasOwn(custom,name)){
     const token='fxAttr'+Object.keys(particleDefaults).length
     const values=particleDefaults[name]=custom[name].slice()
     const expr=values.map((_,i)=>'fxData['+(slots.push([name,i,'@attribute'])-1)+'u]')
     declarations+='var '+token+' = '+(n===1?expr[0]:'vec'+n+'f('+expr.join(',')+')')+';\n'
     ctx[name]=comps(token,n)
   }else ctx[name]=Array.from({length:n},(_,i)=>'fxData['+(slots.push([name,i])-1)+'u]')
 }
 const initial={initialColor:'fxColor',initialSize:'fxSize',initialMass:'fxMass',initialVelocity:'velocity'}
 for(const [key,name] of Object.entries(initial))if(e.initial?.[key]!==undefined||e.bindings?.[key]){
  const size={initialColor:4,initialSize:2,initialMass:1,initialVelocity:3}[key]
  const expr=Array.from({length:size},(_,i)=>'fxData['+(slots.push([key,i,'@initial'])-1)+'u]')
  parts.particleSpawn+=name+' = '+(size===1?expr[0]:'vec'+size+'f('+expr.join(',')+')')+';\n'
 }
 const initialCode=parts.particleSpawn,blocks=new Map()
 let ordinal=0
 for(const a of e.scripts||[]){
   const def=p.library.find(m=>m.id===a.script)
   if(!def?.stage.startsWith('particle'))continue
   ordinal++
   if(!a.enabled)continue
   const compiled=compileModule(def,p)
   let pre=''
   for(const [key,values] of Object.entries(compiled.params)){
     const path=a.links?.[key],binding=a.bindings?.[key]
     if(binding){
       const pin=Object.keys(compiled.params).indexOf(key),seed=131*ordinal+17*pin
       const resolve=path=>{const [name,ix]=component(path,types);return ix.map(i=>ctx[name][i])}
       const result=emitModuleValue(binding,{p,e,seed,slots,resolve,prefix:'fxDyn'+scripts.length+'_'+pin+'_'})
       pre+=result.text;ctx['Module.'+key]=result.values
     }else if(path){
       const [name,ix]=component(path,types)
       ctx['Module.'+key]=ix.map(i=>{
         const id='fxPin'+scripts.length+'_'+pre.length
         pre+='let '+id+' = '+ctx[name][i]+';\n'
         return id
       })
     }else ctx['Module.'+key]=values.map((_,i)=>'fxData['+(slots.push([key,i,a.id,values])-1)+'u]')
   }
   const stage=a.stage||def.stage,code=pre+compiled.generate(ctx)
   parts[stage]+=code;blocks.set(rowId(a),code)
   scripts.push({stage,compiled,id:a.id,seed:131*ordinal})
 }
 const order={}
 for(const phase of ['particleSpawn','particleUpdate'])if(e.stackOrder?.[phase]){
  order[phase]=stackRows(p,e,phase).filter(k=>isInstance(k)?blocks.has(k):k==='solve'||!e.muted.includes(k))
 }
 if(!scripts.length&&!parts.particleSpawn&&!Object.keys(order).length)return null
 if(order.particleSpawn)parts.particleSpawn=orderedSpawn(order.particleSpawn,initialCode,blocks,!!(e.initial?.initialVelocity||e.bindings?.initialVelocity))
 if(order.particleUpdate)parts.particleUpdate=orderedUpdate(order.particleUpdate,blocks)
 parts.particleSpawn=declarations+parts.particleSpawn
 if(parts.particleSpawn.length+parts.particleUpdate.length>56000)throw Error('发射器模块展开后过大')
 return {parts,scripts,order,particleDefaults,values(e){
   const vars=e._vars
   return Float32Array.from(slots.map(([name,i,key,defaultValue])=>key==='@pin'?typeof name==='function'?name(e):name:key==='@attribute'?particleDefaults[name][i]:key==='@initial'?arr(e.initial[name])[i]:key?arr(e.scripts.find(v=>v.id===key)?.inputs[name]??defaultValue)[i]:vars?.[name]?.[i]??0))
 }}
}
export function cpuParticle(prog,e,id,age,life,pos,vel,color,size,glow,sec,trajectory){
 const ctx={...e._vars},init={Custom0:[0,0,0,0],Custom1:[0,0,0,0],Custom2:[0,0,0,0],Custom3:[0,0,0,0],Age:sec,NormalizedAge:age,Lifetime:life,UniqueID:id,ID:id,ExecutionIndex:(id-e.seed*15901)/13,Random:hash(id+5),MaterialRandom:hash(id+12),Position:pos,Velocity:vel,Acceleration:[0,0,0],Color:color,SpriteSize:size,SpriteRotation:0,Mass:1,Drag:0,Alive:1,Scale:[1,1,1],Glowing:glow,DynamicMaterialParameter:[1,1,1,1]}
 for(const [k,v] of Object.entries(init))ctx['Particles.'+k]=arr(v).slice()
 for(const [path,values] of Object.entries(prog.particleDefaults||{}))ctx[path]=values.slice()
 for(const [k,key] of Object.entries({initialColor:'Color',initialSize:'SpriteSize',initialMass:'Mass'}))if(e.initial?.[k]!=null)ctx['Particles.'+key]=arr(e.initial[k]).slice()
 const get=n=>ctx['Particles.'+n]
 const exec=a=>{
  const instance=e.scripts.find(v=>v.id===a.id),inputs={...instance.inputs}
  for(const [k,path] of Object.entries(instance.links||{}))inputs[k]=readLink(ctx,path).slice()
  for(const [k,b] of Object.entries(instance.bindings||{}))inputs[k]=moduleValue(b,ctx,e.curves,e._user,id+a.seed+17*Object.keys(a.compiled.params).indexOf(k))
  a.compiled.exec(ctx,inputs)
 }
 const runScript=key=>exec(prog.scripts.find(a=>rowId(a)===key))
 const order=prog.order||{}
 ctx['Particles.Age']=[0];ctx['Particles.NormalizedAge']=[0]
 if(order.particleSpawn){
  const origin=trajectory?.origin||[0,0,0]
  ctx['Particles.Position']=origin.slice()
  if(!e.initial?.initialVelocity)ctx['Particles.Velocity']=[0,0,0]
  for(const key of order.particleSpawn){
   if(key==='shape')get('Position').forEach((_,i,v)=>v[i]+=pos[i]-origin[i])
   else if(key==='motion'){
    if(!e.initial?.initialVelocity)get('Velocity').forEach((_,i,v)=>v[i]+=vel[i])
   }else runScript(key)
  }
 }else for(const a of prog.scripts)if(a.stage==='particleSpawn')exec(a)
 ctx['Particles.Age']=[sec];ctx['Particles.NormalizedAge']=[age]
 trajectory?.start(get('Position'),get('Velocity'))
 const base=trajectory?get('Velocity').slice():vel
 const solve=()=>{
  if(e.solve===false)return
  const drag=1/(1+Math.max(0,get('Drag')[0])*sec)
  get('Position').forEach((_,j,v)=>v[j]+=(get('Velocity')[j]*drag-base[j])*sec+.5*get('Acceleration')[j]*sec*sec/Math.max(.001,get('Mass')[0]))
 }
 if(order.particleUpdate){
  const assignedSize=get('SpriteSize').slice(),assignedColor=get('Color').slice()
  for(const key of order.particleUpdate){
   if(isInstance(key))runScript(key)
   else if(key==='size')ctx['Particles.SpriteSize']=assignedSize.slice()
   else if(key==='color')ctx['Particles.Color']=assignedColor.slice()
   else if(key==='solve')solve()
   else trajectory?.step(key,get('Position'),get('Velocity'))
  }
 }else{
  for(const a of prog.scripts)if(a.stage==='particleUpdate')exec(a)
  solve()
 }
 return {alive:get('Alive')[0]>.5,pos:get('Position'),
  color:get('Color').map((v,i)=>v*get('DynamicMaterialParameter')[i]),size:get('SpriteSize').map((v,j)=>v*get('Scale')[j]*+(get('Alive')[0]>.5)),glow:get('Glowing')[0],rotation:get('SpriteRotation')[0]}
}
