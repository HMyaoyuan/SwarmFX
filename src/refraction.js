import * as T from 'three/webgpu'
import {Fn,pass,screenUV,screenSize,texture,uniform,normalMap,normalView,positionView,uv,vec2,vec3,vec4,float,cameraProjectionMatrix,cameraNear,cameraFar,perspectiveDepthToViewZ,convertToTexture} from 'three/tsl'

// DistortionCommon / DistortAccumulatePS / DistortApplyScreenPS (UE 5.9).
// Keep the distortion vectors signed in a floating-point target. Never read
// from the color attachment being written by an individual translucent object.
export function bindRefraction(material,graph,ports,particle){
 const cfg=graph?.ue?.Material,mode=cfg?.RefractionMethod
 if(!mode||mode==='RM_NONE'||!material.transparent||!['translucent','additive','composite','colored'].includes(graph.blend))return
 if(!ports.refraction&&mode!=='RM_INDEX_OF_REFRACTION_FROM_F0')return
 material.swarmRefraction={cfg,ports,mode,particle}
}

function distortionMaterial(original,depth){
 const {cfg,ports:p,mode,particle}=original.swarmRefraction
 const m=particle?new T.SpriteNodeMaterial():new T.MeshBasicNodeMaterial()
 m.positionNode=original.positionNode
 if(particle){m.scaleNode=original.scaleNode;m.rotationNode=original.rotationNode}
 m.side=particle?original.side:T.FrontSide
 m.transparent=true;m.depthWrite=false;m.depthTest=false;m.fog=false
 m.blending=T.AdditiveBlending;m.forceSinglePass=true
 m.fragmentNode=Fn(()=>{
  const input=p.refraction||vec3(1)
  const base=particle?vec3(0,0,1):normalView
  const disk=uv().sub(.5).mul(2)
  const normal=p.normal?(particle?p.normal.mul(2).sub(1).normalize():cfg.bTangentSpaceNormal===false?p.normal.normalize():normalMap(p.normal)):particle?vec3(disk,disk.dot(disk).oneMinus().max(0).sqrt()):base
  let delta
  if(mode==='RM_2D_OFFSET')delta=input.xy
  else if(mode==='RM_PIXEL_NORMAL_OFFSET')delta=base.xy.sub(normal.xy).mul(input.x.sub(1))
  else{
   let ior=input.x
   if(mode==='RM_INDEX_OF_REFRACTION_FROM_F0'){
    const dielectric=(p.specular?.x??float(.5)).mul(.08)
    const metal=p.metal?.x.saturate()??float(0)
    const f=dielectric.mix((p.base||vec3(.18)).dot(vec3(.2126,.7152,.0722)),metal).clamp(0,.96).sqrt()
    ior=f.add(1).div(f.oneMinus())
   }
   delta=normal.xy.mul(ior.sub(1))
  }
  const lens=vec2(cameraProjectionMatrix.element(0).x,cameraProjectionMatrix.element(1).y.negate())
  const shift=delta.mul(lens).mul(screenSize).mul(.00023).toVar()
  const depthAt=coord=>perspectiveDepthToViewZ(texture(depth,coord).r,cameraNear,cameraFar).negate()
  const z=positionView.z.negate().toVar(),bias=cfg.RefractionDepthBias||0
  const visible=depthAt(screenUV).add(.0001).greaterThanEqual(z)
  const fade=depthAt(screenUV.add(shift)).sub(z).mul(100/Math.max(1,Math.min(50,Math.abs(bias)*.5))).sub(bias).saturate()
  const coverage=cfg.RefractionCoverageMode==='RCM_COVERAGE_IGNORED'?(particle?particle.a:float(1)):(original.opacityNode||float(1))
  const mask=particle?disk.dot(disk).oneMinus().saturate():float(1)
  return vec4(visible.select(shift.mul(fade).mul(coverage.saturate()).mul(mask),vec2(0)),0,1)
 })()
 return m
}

export function distortionPass(camera,scenePass,surface){
 const scene=new T.Scene(),offsets=pass(scene,camera,{type:T.HalfFloatType,samples:0})
 scene.background=new T.Color(0)
 const proxies=new Map(),depth=scenePass.getTexture('depth')
 const vectors=offsets.getTextureNode('output')
 const texel=uniform(new T.Vector2())
 const color=convertToTexture(Fn(()=>{
  // Schedule the color/depth prepass before the offset accumulation pass.
  const base=surface.toVar(),coord=screenUV.add(vectors.xy).toVar()
  const valid=coord.greaterThanEqual(texel).all().and(coord.lessThanEqual(texel.oneMinus()).all())
  return valid.select(surface.sample(coord),base)
 })())
 function sync(items,width,height){
  texel.value.set(.5/width,.5/height)
  const seen=new Set()
  for(const item of items.values()){
   if(!item.assigned||!item.root.visible)continue
   item.root.updateWorldMatrix(true,true)
   item.root.traverseVisible(source=>{
    if(!source.material?.swarmRefraction)return
    let proxy=proxies.get(source)
    if(!proxy){
     proxy=source.clone(false)
     proxy.material=distortionMaterial(source.material,depth)
     proxy.matrixAutoUpdate=false;proxy.frustumCulled=false
     proxy.castShadow=false;proxy.receiveShadow=false
     proxies.set(source,proxy);scene.add(proxy)
    }
    proxy.matrix.copy(source.matrixWorld);proxy.matrixWorldNeedsUpdate=true
    if(source.isSprite)proxy.count=source.count
    seen.add(source)
   })
  }
  for(const [source,proxy] of proxies)if(!seen.has(source)){
   scene.remove(proxy);proxy.material.dispose();proxies.delete(source)
  }
  return seen.size
 }
 return {sync,color}
}
