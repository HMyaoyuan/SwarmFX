import {curveAt,hash,clamp} from './math.js'
import {evalInput,inputChild,randomOffset} from './links.js'
import {elementWidth,elementType,defaultUser,getChannel} from './user-schema.js'
import {curveSettings} from './rich-curve.js'
// UNiagaraDataInterfaceCurve::BuildLUT and SampleCurveInternal. The native
// unoptimized table spans the first and last key times, including both ends.
const tables=new WeakMap()
export function curveTable(c){
 const first=c.points[0]?.[0]??0,last=c.points.at(-1)?.[0]??1
 const n=curveSettings.lutWidth
 let lut=tables.get(c)
 if(!lut||lut.points!==c.points){
   const samples=Float32Array.from({length:n},(_,i)=>curveAt(c,first+i/(n-1)*(last-first)))
   lut={samples,first,inv:last>first?(n-1)/(last-first):0,points:c.points}
   tables.set(c,lut)
 }
 return lut
}
export function sampleCurve(c,t){
 const {samples,first,inv}=curveTable(c)
 const u=clamp((t-first)*inv,0,samples.length-1),i=Math.floor(u)
 return samples[i]+(samples[Math.min(i+1,samples.length-1)]-samples[i])*(u-i)
}
export function moduleValue(b,vars,curves,user,seed){
 const count=vars['Emitter.NumParticles']?.[0]||1
 const ctx={map:vars,time:vars['Engine.Time'][0],age:vars['Particles.NormalizedAge']?.[0]??vars['Emitter.NormalizedLoopAge']?.[0]??vars['System.NormalizedLoopAge']?.[0]??0,execIndex:clamp((vars['Particles.ExecutionIndex']?.[0]??0)/count),seed:hash(seed),sample:sampleCurve,
    sampleRandom:v=>hash(seed+randomOffset(v,vars))}
 return [evalInput(b,{_user:user,curves,_vars:vars},ctx)].flat()
}
// All expressions below are emitted from validated descriptors. Parameters
// come from typed slots, and no user text is inserted into a shader.
export function emitModuleValue(b,{p,e,seed,slots,resolve,prefix}){
 let text='',serial=0
 const keep=expr=>{
   const id=prefix+(serial++)
   text+='let '+id+' = '+expr+';\n'
   return id
 }
 const store=value=>'fxData['+(slots.push([value,0,'@pin'])-1)+'u]'
 const buffer=values=>{
   const start=slots.length
   for(const value of values)store(value)
   if(slots.length>262144)throw Error('模块输入数据超出发射器上限')
   return start+'u'
 }
 const sample=(key,t,scale)=>{
   const {first,inv,samples}=curveTable(getChannel(p,e,key))
   const offset=buffer(samples),last=samples.length-1
   const index=keep('clamp(('+t+' - '+store(first)+') * '+store(inv)+',0.,'+last+'.)')
   const i=keep('u32('+index+')')
   return keep('mix(fxData['+offset+' + '+i+'],fxData['+offset+' + min('+i+' + 1u,'+last+'u)],fract('+index+')) * '+scale)
 }
 const scalar=a=>emit(a)[0]
 const emit=a=>{
   if(!a?.mode)return [a].flat().map(store)
   if(a.mode==='parameter')return resolve(a.path)
   if(a.mode==='curve'){
     const scale=scalar(a.scale??1)
     // A sequence time is shared across all particles. Evaluate the actual
     // segment once, so a one-frame accent cannot fall between LUT samples.
     if(a.index?.mode==='parameter'&&a.index.path==='Engine.Time'){
      return (a.channels||[a.channel]).map(key=>{
       const c=getChannel(p,e,key)
       return keep(store(em=>curveAt(c,em._vars['Engine.Time'][0]))+' * '+scale)
      })
     }
     const t=a.index==null?'fxNorm':scalar(a.index)
     return (a.channels||[a.channel]).map(key=>sample(key,t,scale))
   }
   if(a.mode==='array'){
     const values=p.user[a.path.slice(5)],width=elementWidth(a.type),count=values.length/width
     if(a.fn!=='Get')return [store(a.fn==='Length'?count:count-1)]
     if(!count)return emit(defaultUser(elementType(a.type)))
     const offset=buffer(values)
     const index=keep(offset+' + '+width+'u * u32(clamp('+scalar(a.index)+',0.,'+(count-1)+'.))')
     return Array.from({length:width},(_,i)=>'fxData['+index+' + '+i+'u]')
   }
   if(a.mode==='random'){
     const r=keep('hash(id + '+seed+'u + u32('+store(em=>randomOffset(a,em._vars))+'))')
     const lo=scalar(inputChild(a,'lo')),hi=scalar(inputChild(a,'hi'))
     return [keep('mix('+lo+', '+hi+', '+r+')')]
   }
   if(a.mode!=='function')throw Error('不支持此 Module 动态输入')
   const args=Object.fromEntries(Object.entries(a.args).filter(([k])=>k!=='Float Selection Array').map(([k,v])=>[k,emit(v)]))
   const x=k=>args[k].join(','),A=args.A?.[0],B=args.B?.[0]
   let v
   switch(a.fn){
    case 'Distance Between Positions':v='distance(vec3f('+x('A')+'),vec3f('+x('B')+'))';break
    case 'Return Normalized Exec Index':v='clamp(fxIndex / max(1.,'+resolve('Emitter.NumParticles')[0]+'),0.,1.)';break
    case 'Multiply Float':v=A+' * '+B;break
    case 'Multiply Float by Int':v=A+' * trunc('+B+')';break
    case 'Lerp Float':v='mix('+A+','+B+','+x('Alpha')+')';break
    case 'Mask Float':v='select('+x('Passthrough Float')+','+x('Masked Float')+', (i32('+x('Mask')+') & i32('+x('Mask Parameter')+')) != 0)';break
    case 'Select Float from Array':{
      const values=a.args['Float Selection Array'],offset=buffer(values)
      v='fxData['+offset+' + u32(clamp('+x('Direct Array Index')+',0.,'+(values.length-1)+'.))]';break
    }
    case 'Waveform':v=x('Offset')+' + '+x('Amplitude')+' * sin(('+resolve('Engine.Time')[0]+' * '+x('Frequency')+' + '+x('Phase')+') * 6.28318530718)';break
    case 'Add Float':v=A+' + '+B;break
    case 'Subtract Float':v=A+' - '+B;break
    case 'Divide Float':v='fxDiv('+A+','+B+')';break
    case 'Power Float':v='pow(abs('+x('Base')+'),'+x('Exponent')+')';break
    case 'Clamp Float':v='min('+x('Max')+',max('+x('Min')+','+x('Value')+'))';break
    case 'Sine':v='sin('+x('Value')+')';break
    case 'Absolute Float':v='abs('+x('Value')+')';break
    case 'One Minus Float':v='1. - '+x('Value');break
    default:throw Error('不支持此 Module 函数 '+a.fn)
   }
   return [keep(v)]
 }
 const values=emit(b).map(keep)
 return {text,values}
}
