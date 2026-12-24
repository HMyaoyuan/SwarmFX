import {bindRefraction} from './refraction.js'
import {litMaterial} from './lighting.js'
import {expressionClass} from './detail-model.js'
import * as T from 'three/webgpu'
import {vec3,normalLocal,positionWorldDirection,TBNViewMatrix,uv,normalView,normalWorld,normalMap,positionLocal,positionWorld,positionViewDirection,texture,vertexColor,uniform,mx_noise_float} from 'three/tsl'
import {checkMaterial,materialDefaults} from './authoring.js'

export const clock=uniform(0)
const white=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1)
white.needsUpdate=true
export function compileGraph(graph,textures=new Map(),context={}){
 checkMaterial(graph)
 const expr=new Map(),alpha=new Map(),items=new Map(graph.nodes.map(n=>[n.id,n]))
 function gen(id){
  if(expr.has(id))return expr.get(id)
  if(id.includes('.')){
   const [key,ch]=id.split('.'),rgb=gen(key)
   const output=ch==='rgb'||ch==='rgba'?rgb:vec3(ch==='a'?(alpha.get(key)??1):rgb[ch])
   if(ch==='rgba')alpha.set(id,alpha.get(key)??1)
   expr.set(id,output);return output
  }
  const n=items.get(id),v=n.value,constants={...materialDefaults(n),...n.constants}
  const cfg=n.ue?.[expressionClass(n.type)]||{}
  const read=(port,f=0)=>n.inputs[port]?gen(n.inputs[port]):Object.hasOwn(constants,port)?vec3(constants[port]):typeof f==='number'?vec3(f):f
  const a=()=>read('A'),b=()=>read('B',v),x=()=>read('Input',v),st=()=>read('UV',vec3(uv(),0))
  let r
  if(n.type==='VectorParameter'||n.type==='Constant4Vector')alpha.set(id,constants.A)
  if(n.type==='ParticleColor'&&context.particle)alpha.set(id,context.particle.a)
  if(n.type==='VertexColor'&&context.hasColor)alpha.set(id,vertexColor(0).a)
  switch(n.type){
   case 'Constant2Vector':case 'Constant4Vector':r=vec3(constants.R,constants.G,constants.B??0);break
   case 'Reroute':r=read('Input');break
   case 'If':{
    const d=a().x.sub(b().x),greater=read('AGreaterThanB'),less=read('ALessThanB')
    r=n.inputs.AEqualsB?d.abs().lessThanEqual(constants.EqualsThreshold).select(read('AEqualsB'),d.greaterThan(0).select(greater,less)):d.greaterThanEqual(0).select(greater,less)
    break
   }
   case 'MaterialFunctionCall':{
    switch(n.fn||'MakeFloat2'){
     case 'MakeFloat2':r=vec3(read('X').x,read('Y').x,0);break
     case 'MakeFloat3':r=vec3(read('X').x,read('Y').x,read('Z').x);break
     case 'VectorLength':r=vec3(read('Input').length());break
     case 'SmoothStep':r=read('Value').smoothstep(read('Min'),read('Max',1));break
    }
    break
   }
   case 'ReflectionVectorWS':r=positionWorldDirection.negate().reflect(read('CustomWorldNormal',normalWorld).normalize());break
   case 'BumpOffset':{
    const view=TBNViewMatrix.transpose().mul(positionViewDirection)
    const amount=read('Height').x.sub(constants.ReferencePlane).mul(read('HeightRatioInput').x)
    r=vec3(read('Coordinate',vec3(uv(),0)).xy.add(view.xy.mul(amount)),0);break
   }
   case 'Color':case 'VectorParameter':{const c=new T.Color(v);r=vec3(c.r,c.g,c.b);break}
   case 'Scalar':case 'Parameter':r=vec3(v);break
   case 'ParticleColor':r=context.particle?.rgb||vec3(1);break
   case 'ParticleAlpha':r=vec3(context.particle?.a||1);break
   case 'VertexColor':r=context.hasColor?vertexColor(0).rgb:vec3(1);break
   case 'TextureCoordinate':r=vec3(uv().x.mul(constants.UTiling),uv().y.mul(constants.VTiling),0);break
   case 'TextureSample':{const sample=texture(textures.get(v)||white,st().xy);r=sample.rgb;alpha.set(id,sample.a);break}
   case 'Time':r=vec3(cfg.bOverride_Period&&cfg.Period>0?clock.mul(v).mod(cfg.Period):clock.mul(v));break
   case 'Panner':r=st().add(read('Speed',vec3(constants.SpeedX,constants.SpeedY,0)).mul(read('Time',vec3(clock)).x));if(cfg.bFractionalPart)r=r.fract();break
   case 'RadialGradient':r=vec3(st().xy.sub(.5).length().mul(2).oneMinus().saturate().pow(Math.max(.01,v)));break
   case 'Noise':r=vec3(mx_noise_float(read('Position',vec3(uv(),clock.mul(.12))).mul(v)).mul(.5).add(.5).mul((cfg.OutputMax??1)-(cfg.OutputMin??0)).add(cfg.OutputMin??0));break
   case 'CameraVector':r=positionViewDirection;break
   case 'WorldPosition':r=positionWorld;break
   case 'NormalWS':r=normalWorld;break
   case 'Fresnel':{
    const f=read('BaseReflectFraction').x,d=n.inputs.Normal?read('Normal').dot(positionWorldDirection):normalView.dot(positionViewDirection)
    r=vec3(d.max(0).oneMinus().saturate().pow(read('Exponent',v).x.max(.01)).mul(f.oneMinus()).add(f));break
   }
   case 'Add':r=a().add(b());break
   case 'Subtract':r=a().sub(b());break
   case 'Multiply':r=a().mul(b());break
   case 'Divide':r=a().div(b().abs().max(.00001)).mul(b().sign());break
   case 'Max':r=read('A',cfg.ConstA??0).max(read('B',cfg.ConstB??v));break
   case 'Min':r=read('A',cfg.ConstA??0).min(read('B',cfg.ConstB??v));break
   case 'DotProduct':r=vec3(a().dot(b()));break
   case 'Distance':r=vec3(a().distance(b()));break
   case 'CrossProduct':r=a().cross(b());break
   case 'Power':r=read('Base').abs().max(.00001).pow(read('Exp',v).clamp(-64,64));break
   case 'Lerp':{const t=read('Alpha',.5);r=a().mul(t.oneMinus()).add(b().mul(t));break}
   case 'Saturate':r=x().saturate();break
   case 'Clamp':{
    const lo=read('Min',cfg.MinDefault??0),hi=read('Max',cfg.MaxDefault??1)
    r=cfg.ClampMode==='CMODE_CLAMP_MIN'?x().max(lo):cfg.ClampMode==='CMODE_CLAMP_MAX'?x().min(hi):x().clamp(lo,hi);break
   }
   case 'OneMinus':r=x().oneMinus();break
   case 'Sine':r=x().mul(Math.PI*2/(cfg.Period||1)).sin();break
   case 'Cosine':r=x().mul(Math.PI*2/(cfg.Period||1)).cos();break
   case 'Abs':r=x().abs();break
   case 'Frac':r=x().fract();break
   case 'Floor':r=x().floor();break
   case 'Normalize':r=x().normalize();break
   case 'Length':r=vec3(x().length());break
   case 'ComponentMask':{
    const channels=['R','G','B','A'].filter(k=>cfg[k]).map(k=>k==='A'?(alpha.get(n.inputs.Input)??1):x()[k.toLowerCase()])
    r=channels.length>1?vec3(channels[0],channels[1],channels[2]??0):vec3(channels[0]??x()[['x','y','z'][Math.abs(Math.round(v))%3]])
    if(channels.length===4)alpha.set(id,channels[3]);break
   }
   case 'AppendVector':r=vec3(read('X').x,read('Y').x,read('Z').x);break
   case 'SmoothStep':{const lo=read('Min',cfg.ConstMin??0),t=read('Value',cfg.ConstValue??0).sub(lo).div(read('Max',cfg.ConstMax??1).sub(lo).max(.0001)).saturate();r=t.mul(t).mul(t.mul(-2).add(3));break}
   default:throw Error('无法生成节点 '+n.type)
  }
  expr.set(id,r);return r
 }
 const output=graph.nodes.find(n=>n.type==='Output').inputs,result={}
 for(const [port,target] of Object.entries(output))result[port]=gen(target)
 return result
}
export function meshMaterial(graph,textures,hasColor=false,mask=1,evaluateOffset=true){
 const lit=graph.shading!=='unlit',cfg=graph.ue?.Material||{}
 const m=lit?litMaterial(undefined,mask):new T.MeshBasicNodeMaterial()
 const p=compileGraph(graph,textures,{hasColor})
 const base=p.base||vec3(lit ? .18 : 0),emit=p.emission||vec3(0)
 m.colorNode=lit?base:base.add(emit)
 if(lit){
  if(graph.shading==='clearcoat'){
   m.clearcoat=1;m.clearcoatRoughness=.15
   if(p.custom0)m.clearcoatNode=p.custom0.x.saturate()
   if(p.custom1)m.clearcoatRoughnessNode=p.custom1.x.saturate()
  }
  if(graph.shading==='cloth'){
   m.sheen=1;m.sheenColor.set(0xffffff);m.sheenRoughness=.55
   if(p.subsurface||p.custom0)m.sheenNode=(p.subsurface||vec3(1)).mul(p.custom0?.x.saturate()||1)
  }
  if(p.anisotropy){m.anisotropy=1;m.anisotropyNode=vec3(p.anisotropy.x.clamp(-1,1),0,0).xy}
  m.metalnessNode=p.metal?.x.saturate()||null;m.roughnessNode=cfg.bFullyRough?vec3(1).x:p.rough?.x.clamp(.04,1)||null
  if(p.specular)m.specularIntensityNode=p.specular.x.saturate()
  m.emissiveNode=emit
  if(p.normal)m.normalNode=cfg.bTangentSpaceNormal===false?p.normal.normalize():normalMap(p.normal)
  if(p.ao)m.aoNode=p.ao.x
 }
 const max=cfg.MaxWorldPositionOffsetDisplacement||0
 if(p.offset&&evaluateOffset)m.positionNode=positionLocal.add((max>0?p.offset.clamp(-max,max):p.offset).mul(.01))
 if(p.displacement&&evaluateOffset)m.positionNode=(m.positionNode||positionLocal).add(normalLocal.mul(p.displacement.x.mul(.01)))
 m.wireframe=m.userData.wire=!!cfg.Wireframe
 m.side=graph.doubleSided?T.DoubleSide:T.FrontSide
 m.transparent=!['opaque','masked'].includes(graph.blend)
 m.depthTest=!(m.transparent&&cfg.bDisableDepthTest)
 m.fog=!m.transparent||cfg.bUseTranslucencyVertexFog!==false
 m.alphaToCoverage=!!cfg.bUseAlphaToCoverage&&graph.blend==='masked'
 if(graph.blend==='modulate')m.blending=T.MultiplyBlending
 if(graph.blend==='composite')m.premultipliedAlpha=true
 if(graph.blend==='holdout'){m.blending=T.CustomBlending;m.blendSrc=T.ZeroFactor;m.blendDst=T.OneMinusSrcAlphaFactor}
 const alphaInput=graph.blend==='masked'?p.mask||p.opacity:p.opacity
 if(graph.blend!=='opaque'&&alphaInput)m.opacityNode=alphaInput.x.saturate()
 m.depthWrite=!m.transparent
 if(graph.blend==='masked')m.alphaTest=cfg.OpacityMaskClipValue??.333
 if(graph.blend==='additive')m.blending=T.AdditiveBlending
 bindRefraction(m,graph,p)
 m.name=graph.name
 return m
}
