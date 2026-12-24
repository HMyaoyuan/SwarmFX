import * as T from 'three/webgpu'
import {uniform,vec3,lightTargetDirection} from 'three/tsl'
import {RectAreaLightTexturesLib} from 'three/addons/lights/RectAreaLightTexturesLib.js'
import {luminousIntensity,surfaceArea} from './photometry.js'
import {actorClass} from './detail-model.js'
const rad=Math.PI/180
export function lightingMask(s={}){return (s['LightingChannels.bChannel0']!==false?1:0)|(s['LightingChannels.bChannel1']?2:0)|(s['LightingChannels.bChannel2']?4:0)}
const bound=(x,a,b)=>Math.max(a,Math.min(b,x))
export const lightOptions=a=>a.ue?.[actorClass(a)]||{}
// FLinearColor::MakeFromColorTemperature, Core/Private/Math/Color.cpp. Linear BT.709.
export function temperatureRGB(kelvin){
 const t=bound(kelvin,1000,15000),s=t*t
 const u=(.860117757+.000154118254*t+1.28641212e-7*s)/(1+.000842420235*t+7.08145163e-7*s)
 const v=(.317398726+.0000422806245*t+4.20481691e-8*s)/(1-.0000289741816*t+1.61456053e-7*s)
 const x=1.5*u/v,z=(4-u-10*v)/(2*v)
 return [3.2404542*x-1.5371385-.4985314*z,-.969266*x+1.8760108+.041556*z,.0556434*x-.2040259+1.0572252*z].map(c=>Math.max(0,c))
}
// ComputeLightBrightness works in cm². The web viewport works in metres.
export function brightness(a){
 const s=lightOptions(a),i=a.intensity
 if(!['point','spot','rect'].includes(a.kind)||s.bUseInverseSquaredFalloff===false||a.temperature==null)return i
 const b=luminousIntensity(a,s.IntensityUnits||'UNITLESS')
 return a.kind==='rect'?b/Math.max(.0001,surfaceArea(a)):b
}
// DeferredLightingCommon.ush + DynamicLightingCommon.ush. Position is in view space.
// Keep the engine's radial mask and squared cone separate from the inverse-square term.
const localNode=Base=>class extends Base{
 constructor(light){
  super(light)
  this.inverse=uniform(1);this.exponent=uniform(8);this.areaTerm=uniform(0)
 }
 update(frame){
  super.update(frame)
  const s=this.light.userData
  this.inverse.value=s.inverse?1:0
  this.exponent.value=s.exponent
  this.areaTerm.value=s.areaTerm
 }
 setupDirect(builder){
  const vec=this.getLightVector(builder),dir=vec.normalize(),d2=vec.dot(vec)
  const dist=d2.div(this.cutoffDistanceNode.max(.0001).pow(2))
  const inv=dist.mul(dist).oneMinus().saturate().pow(2).div(d2.add(this.areaTerm).max(.0001))
  const legacy=dist.oneMinus().saturate().pow(this.exponent.max(.0001))
  let scale=this.inverse.greaterThan(.5).select(inv,legacy)
  if(this.light.isSpotLight){
   const cosine=dir.dot(lightTargetDirection(this.light))
   const cone=cosine.sub(this.coneCosNode).div(this.penumbraCosNode.sub(this.coneCosNode).max(.000001)).saturate()
   scale=scale.mul(cone.mul(cone))
  }
  return {lightDirection:dir,lightColor:this.colorNode.mul(scale)}
 }
}
class LocalPoint extends T.PointLight {}
class LocalSpot extends T.SpotLight {}
LocalPoint.registerNode(localNode(T.PointLightNode))
LocalSpot.registerNode(localNode(T.SpotLightNode))
class RectNode extends T.RectAreaLightNode{
 constructor(light){super(light);this.range=uniform(1)}
 update(frame){super.update(frame);this.range.value=this.light.userData.range}
 setupDirectRectArea(builder){
  const data=super.setupDirectRectArea(builder),toLight=this.getLightVector(builder)
  data.lightColor=data.lightColor.mul(toLight.dot(toLight).div(this.range.max(.001).pow(2)).pow(2).oneMinus().saturate().pow(2))
  return data
 }
}
class LocalRect extends T.RectAreaLight {}
LocalRect.registerNode(RectNode)
let ltc=false
export function createLight(kind){
 if(kind==='rect'){
  if(!ltc){T.RectAreaLightNode.setLTC(RectAreaLightTexturesLib.init());ltc=true}
  const l=new LocalRect()
  l.quaternion.setFromUnitVectors(new T.Vector3(0,0,-1),new T.Vector3(-.45,-1,.25).normalize())
  return l
 }
 return kind==='sun'?new T.DirectionalLight():kind==='sky'?new T.HemisphereLight(0xffffff,0x425475):kind==='point'?new LocalPoint():new LocalSpot()
}
export function updateLight(a,l,root,camera){
 const s=lightOptions(a)
 l.visible=s.bAffectsWorld!==false
 const max=s.MaxDrawDistance||0,fade=s.MaxDistanceFadeRange||0,distance=root.position.distanceTo(camera.position)*100
 const attenuation=max<=0?1:fade>0?bound((max-distance)/fade,0,1):+(distance<max)
 l.intensity=brightness(a)*attenuation;l.color.set(a.color)
 if(s.bUseTemperature)l.color.multiply(new T.Color(...temperatureRGB(a.temperature)))
 if(l.isHemisphereLight)l.groundColor.set(s.bLowerHemisphereIsBlack===false?a.color:s.LowerHemisphereColor||'#000000')
 if(l.isRectAreaLight){l.width=a.sourceWidth*.01;l.height=a.sourceHeight*.01;l.userData.range=a.distance*.01}
 if(l.distance!==undefined){
  l.distance=a.distance*.01;l.decay=a.decay
  l.userData.inverse=s.bUseInverseSquaredFalloff!==false
  l.userData.exponent=s.LightFalloffExponent??8
  l.userData.areaTerm=(((a.sourceRadius||0)+(a.softSourceRadius||0))**2+(a.sourceLength||0)**2/12)*.0001
 }
 if(l.isSpotLight){l.angle=Math.max(.01,a.cone)*rad;l.penumbra=1-bound((a.innerCone||0)/Math.max(.01,a.cone),0,.99999)}
 if(l.target){l.target.position.copy(root.position).add(new T.Vector3(-.45,-1,.25).applyEuler(root.rotation).multiplyScalar(6));l.target.updateMatrixWorld()}
 if(l.shadow){
  l.castShadow=!!a.shadow&&s.CastDynamicShadows!==false
  const size=2**bound(Math.round(Math.log2((l.isPointLight?512:1024)*Math.max(.01,s.ShadowResolutionScale??1))),6,11)
  l.shadow.mapSize.set(size,size)
  l.shadow.bias=-.001*(s.ShadowBias??.5);l.shadow.normalBias=.036*(s.ShadowSlopeBias??.5)
  l.shadow.radius=Math.max(.05,(a.sunAngle??.5357)/.5357*(1-bound(s.ShadowSharpen||0,0,.95))+(a.sourceRadius||0)*.01)
 }
}
// Scale only this light's direct contributions. Previous lights and the environment are untouched.
class ScaledLighting extends T.PhysicalLightingModel{
 direct(data,builder){this.evaluate('direct',data,builder)}
 directRectArea(data,builder){this.evaluate('directRectArea',data,builder)}
 evaluate(fn,data,builder){
  const {lightNode,reflectedLight:r}=data,opts=lightNode.light.userData
  if(!((opts.channelMask??7)&(builder.material.userData.channelMask??1)))return
  const diff=opts.diffuse??1,spec=opts.specular??1
  if(diff===1&&spec===1){super[fn](data,builder);return}
  const d=vec3(0).toVar(),s=vec3(0).toVar()
  super[fn]({...data,reflectedLight:{...r,directDiffuse:d,directSpecular:s}},builder)
  r.directDiffuse.addAssign(d.mul(diff));r.directSpecular.addAssign(s.mul(spec))
 }
}
export function litMaterial(opts,mask=1){
 const m=new T.MeshPhysicalNodeMaterial(opts)
 m.userData.channelMask=mask
 const cacheKey=m.customProgramCacheKey.bind(m)
 m.customProgramCacheKey=()=>cacheKey()+'|channels='+mask
 m.setupLightingModel=function(){return new ScaledLighting(this.useClearcoat,this.useSheen,this.useIridescence,this.useAnisotropy,this.useTransmission,this.useDispersion,this.useRetroreflection,this.useDiffuseRoughness)}
 return m
}
