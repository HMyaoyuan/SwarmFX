import {clone,curve} from './math.js'
import {mapInputCurves} from './links.js'

// Templates expand to editable particle-update module instances. Input values,
// links, curves, labels and notes belong to the instance, not the definition.
export const layerTypes={
 curl:{name:'Curl Noise Force',source:`input float NoiseStrength = 10
input float NoiseFrequency = 1
input vec3 FieldOffset = 0,0,0
input vec3 FieldVelocity = 0,0,0
input float Seed = 0
input float Envelope = 1
let vec3 Sample = (Particles.Position - Module.FieldOffset - Module.FieldVelocity * Engine.Time) * Module.NoiseFrequency
let vec3 Field = curlNoise(Local.Sample, Module.Seed)
Particles.Acceleration += Local.Field * (Module.NoiseStrength * 0.01 * Module.Envelope)`},
 size:{name:'Scale Sprite Size',source:`input float Scale = 1
input vec2 Axis = 1,1
Particles.SpriteSize *= Module.Axis * Module.Scale`},
 color:{name:'Scale Color',source:`input vec3 Tint = 1,1,1
input float Brightness = 1
input float Alpha = 1
Particles.Color.rgb *= Module.Tint * Module.Brightness
Particles.Color.a *= Module.Alpha`},
 glow:{name:'Scale Glow',source:`input float Intensity = 1
input float Emissive = 1
Particles.Glowing *= Module.Intensity
Particles.Color.rgb *= Module.Emissive`},
 velocity:{name:'Scale Velocity',source:`input vec3 Axis = 1,1,1
input float Scale = 1
Particles.Velocity *= Module.Axis * Module.Scale`},
 acceleration:{name:'Acceleration Force',source:`input vec3 Acceleration = 0,0,0
input float Strength = 1
Particles.Acceleration += Module.Acceleration * Module.Strength`},
 drag:{name:'Drag',source:`input float Drag = 0.1
Particles.Drag += Module.Drag`},
 offset:{name:'Add Position Offset',source:`input vec3 Offset = 0,0,0
input float Weight = 1
Particles.Position += Module.Offset * Module.Weight`},
 life:{name:'Scale by Lifetime',source:`input float ReferenceLifetime = 1
input float SizeWeight = 0.5
input float BrightnessWeight = 0.25
input float GlowWeight = 0.5
let float Ratio = Particles.Lifetime / max(Module.ReferenceLifetime,0.001)
Particles.SpriteSize *= max(0,lerp(1,Local.Ratio,Module.SizeWeight))
Particles.Color.rgb *= max(0,lerp(1,Local.Ratio,Module.BrightnessWeight))
Particles.Glowing *= max(0,lerp(1,Local.Ratio,Module.GlowWeight))`}
}
export const layerType=m=>Object.keys(layerTypes).find(k=>m.stage==='particleUpdate'&&m.source===layerTypes[k].source)
const parameter=path=>({mode:'parameter',path})
const own=(obj,k)=>Object.hasOwn(obj,k)
function fresh(pool,kind,key){
 const prefix=kind+key.replace(/[^a-z0-9_]/gi,'_').slice(0,83)
 let id=prefix
 for(let n=2;own(pool,id);n++)id=prefix+'_'+n
 return id
}
export function duplicateInstance(original,id,pool,source=pool){
 const copy=clone(original),curves=new Map()
 copy.id=id;copy.label=original.label?original.label.slice(0,54)+' · 副本':''
 function channel(k){
  if(typeof k!=='string'||!/^([ds]i_)/.test(k)||!own(source,k))return k
  if(!curves.has(k)){
   const name=fresh(pool,k.slice(0,3),id+'_'+k.slice(3))
   pool[name]=clone(source[k]);curves.set(k,name)
  }
  return curves.get(k)
 }
 for(const [k,b] of Object.entries(copy.bindings||{}))copy.bindings[k]=mapInputCurves(b,channel)
 return copy
}
export function expandLayer(p,a,selected){
 const target=a.id||selected,e=p.emitters.find(v=>v.id===target)
 if(!e||e.receiver)throw Error('Choose a source emitter for particle layers')
 if(typeof a.instance!=='string'||!a.instance)throw Error('A layer needs a stable instance id')
 const old=e.scripts.find(x=>x.id===a.instance)
 if(a.op==='layerKey'){
  const b=old?.bindings?.[a.input]
  if(!b||b.mode!=='curve'||!b.channel?.startsWith('di_'))throw Error('Choose a private scalar layer curve. Edit shared curves explicitly by channel.')
  const framed=a.frame!==undefined
  if(framed=== (a.at!==undefined))throw Error('Use at or frame for one key')
  if(framed&&(b.index?.path!=='Engine.Time'||!Number.isInteger(a.frame)||a.frame<0||a.frame>p.duration*p.sequence.fps))throw Error('frame requires an Engine.Time curve and a valid frame')
  if(!framed&&!Number.isFinite(a.at))throw Error('Invalid curve key time')
  return {op:'curveKey',id:e.id,key:b.channel,time:framed?a.frame/p.sequence.fps:a.at,value:a.value,mode:a.mode,remove:a.remove}
 }
 if(a.type!==undefined&&!own(layerTypes,a.type))throw Error('Unknown layer type. See catalog /layers.')
 if(!old&&!a.type)throw Error('Unknown layer. Supply type when adding a new layer.')
 let script=old?.script
 if(old&&a.type&&layerType(p.library.find(m=>m.id===script))!==a.type)throw Error('Layer type conflict. Choose a new instance id.')
 if(!old){
  const def=layerTypes[a.type]
  script=p.library.find(m=>m.stage==='particleUpdate'&&m.source===def.source)?.id
  if(!script){
   const base='sfx_'+a.type
   script=base
   for(let n=2;p.library.some(m=>m.id===script);n++)script=base+'_'+n
   p.library.push({id:script,...def,stage:'particleUpdate'})
  }
 }
 const links={...a.links},bindings={...a.bindings}
 for(const k of Object.keys(a.inputs||{})){
  if(!own(links,k))links[k]=null
  if(!own(bindings,k))bindings[k]=null
 }
 for(const [key,spec] of Object.entries(a.curves||{})){
  if(!spec||typeof spec!=='object'||own(a.bindings||{},key)||own(a.links||{},key)||own(a.inputs||{},key))throw Error('Conflicting curve input '+key)
  const v=Array.isArray(spec)?{points:spec}:spec
  const framed=v.frames!==undefined
  if(framed&&(!Array.isArray(v.frames)||v.index!==undefined||v.points!==undefined))throw Error('Specify frames or points')
  const points=framed?v.frames.map(([frame,value,l,r,mode])=>{
   if(!Number.isInteger(frame)||frame<0||frame>p.duration*p.sequence.fps)throw Error('Invalid frame on '+key)
   const slope=x=>x==null?null:x*p.sequence.fps
   return [frame/p.sequence.fps,value,...(l!=null||r!=null||mode?[slope(l),slope(r),...(mode?[mode]:[])]:[])]
  }):v.points
  if(!Array.isArray(points)||!points.length||!['smooth','linear','step'].includes(v.type??'smooth'))throw Error('Invalid layer curve '+key)
  const prior=old?.bindings?.[key]?.channel
  const channel=prior?.startsWith('di_')&&prior.startsWith('di_'+a.instance.replaceAll('-','_')+'_')?prior:fresh(e.curves,'di_',a.instance+'_'+key)
  e.curves[channel]={...curve(clone(points)),type:v.type??'smooth'}
  bindings[key]={mode:'curve',channel,index:parameter(framed?'Engine.Time':v.index||'Particles.NormalizedAge'),scale:v.scale??1}
  links[key]=null
 }
 return {op:'instance',id:e.id,instance:a.instance,script,inputs:a.inputs,links,bindings,enabled:a.enabled,label:a.label,note:a.note,index:a.index,reset:a.reset,remove:a.remove}
}
export const layersCatalog={
 types:layerTypes,
 editing:'Add op:layer to an existing source emitter. Give each instance a stable id, label and a short artistic note. Edit by id and instance. Multiple instances can use one script. Inputs accept constants, links and dynamic bindings. Use instance.copyFrom to duplicate. Private curves are copied, User channels stay shared.',
 units:'Curl Noise Force uses analytic simplex curl. FieldOffset and FieldVelocity are in particle-local units and units/s, NoiseFrequency is inverse local units. NoiseStrength multiplies acceleration by 0.01. Seed is an integer. Envelope modulates strength. The force is accumulated before the analytic velocity solve.',
 keys:'curves accepts scalar points indexed by Particles.NormalizedAge by default. frames binds to Engine.Time and stores seconds at project fps. Use layerKey for one private key. Use curveKey with a named channel for shared curves.',
 example:[
  {op:'layer',type:'curl',id:'em1',instance:'roll',label:'大尺度卷动',note:'保持主体轮廓，出生时轻推，消散前松开',inputs:{NoiseStrength:8,NoiseFrequency:.6,FieldVelocity:[.14,.03,0],Seed:17},curves:{Envelope:[[0,0],[.2,.9],[.46,1],[.85,.22],[1,0]]}},
  {op:'layer',type:'curl',id:'em1',instance:'grain',label:'边缘细扰动',note:'只在中后段破开边缘',inputs:{NoiseStrength:1.6,NoiseFrequency:4.8,FieldVelocity:[-.085,.16,0],Seed:41},curves:{Envelope:[[0,0],[.32,.04],[.58,.85],[.76,1],[1,0]]}},
  {op:'layer',type:'life',id:'em1',instance:'mass',label:'长寿颗粒更大更亮',inputs:{ReferenceLifetime:3.2}},
  {op:'layer',type:'glow',id:'em1',instance:'light',label:'亮度节拍',curves:{Intensity:{frames:[[0,.3],[24,1.6],[26,2.1],[30,.9],[48,.3]]}}},
  {op:'layerKey',id:'em1',instance:'light',input:'Intensity',frame:26,value:1.95}
 ]
}
