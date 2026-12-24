import {Vector4,Color} from 'three/webgpu'
import {Fn,If,Loop,uniform,uniformArray,vec3,vec4,float,cameraPosition,cameraWorldMatrix,screenUV,cameraProjectionMatrixInverse,getViewPosition} from 'three/tsl'

// Web preview: integrate single scattering up to the depth buffer. The light phase
// follows VolumetricFog.usf. No voxel history, multiple scattering or shadow atlas.
export function volumeFog(scenePass){
 const maxLights=8,steps=12,vectors=()=>Array.from({length:maxLights},()=>new Vector4())
 const positions=vectors(),rgb=vectors(),directions=vectors()
 const source=uniformArray(positions),energy=uniformArray(rgb),axes=uniformArray(directions)
 const count=uniform(0,'int'),g=uniform(0),density=uniform(0),start=uniform(0),limit=uniform(60),fade=uniform(0)
 const albedo=uniform(new Color()),emission=uniform(new Color())
 const depth=scenePass.getTextureNode('depth')
 const evaluate=Fn(()=>{
  const color=vec3(0).toVar()
  If(density.greaterThan(0),()=>{
   const view=getViewPosition(screenUV,depth,cameraProjectionMatrixInverse).toVar()
   const ray=cameraWorldMatrix.mul(vec4(view.normalize(),0)).xyz.toVar()
   const step=view.length().min(limit).sub(start).max(0).div(steps).toVar()
   const trans=float(1).toVar()
   Loop(steps,({i})=>{
    const t=float(i).add(.5).mul(step).add(start).toVar()
    const p=cameraPosition.add(ray.mul(t)).toVar()
    const lighting=emission.toVar()
    Loop({start:0,end:count,type:'int',condition:'<',name:'j'},({j})=>{
     const pos=source.element(j),power=energy.element(j),axis=axes.element(j)
     const local=pos.w.greaterThan(0)
     const diff=local.select(pos.xyz.sub(p),pos.xyz).toVar()
     const dir=diff.normalize().toVar(),d2=diff.dot(diff).toVar()
     const range=d2.div(pos.w.mul(pos.w).max(.0001))
     const falloff=range.mul(range).oneMinus().saturate().pow(2).div(d2.max(.08))
     const cone=dir.dot(axis.xyz).sub(axis.w).mul(power.w).saturate().pow(2)
     const scale=local.select(falloff.mul(cone),float(1))
     const phase=g.mul(g).oneMinus().div(g.mul(g).add(1).sub(g.mul(2).mul(dir.dot(ray))).max(.001).pow(1.5).mul(4*Math.PI))
     lighting.addAssign(power.xyz.mul(scale).mul(phase))
    })
    const opacity=t.sub(start).div(fade.max(.001)).saturate().mul(density).mul(step).negate().exp().oneMinus().toVar()
    color.addAssign(lighting.mul(albedo).mul(trans).mul(opacity))
    trans.mulAssign(opacity.oneMinus())
   })
  })
  return color
 })
 function update(a,objects){
  const s=a?.ue?.ExponentialHeightFogComponent
  density.value=s?.bEnableVolumetricFog?a.density*Math.max(0,s.VolumetricFogExtinctionScale??1):0
  if(!density.value)return
  g.value=Math.max(-.98,Math.min(.98,s.VolumetricFogScatteringDistribution??.2))
  albedo.value.set(s.VolumetricFogAlbedo||'#ffffff');emission.value.set(s.VolumetricFogEmissive||'#000000')
  limit.value=(s.VolumetricFogDistance??6000)/100;start.value=(s.VolumetricFogStartDistance||0)/100;fade.value=(s.VolumetricFogNearFadeInDistance||0)/100
  let n=0
  for(const item of objects.values()){
   const l=item.light
   if(!l||!l.visible||!item.root.visible||!l.intensity||l.isHemisphereLight||l.isRectAreaLight||!item.volume)continue
   const p=item.root.position,z=l.isDirectionalLight?p.clone().sub(l.target.position).normalize():p
   positions[n].set(z.x,z.y,z.z,l.isDirectionalLight?-1:Math.max(.001,l.distance))
   const k=l.intensity*item.volume
   rgb[n].set(l.color.r*k,l.color.g*k,l.color.b*k,1)
   directions[n].set(0,0,0,-1)
   if(l.isSpotLight){
    const d=p.clone().sub(l.target.position).normalize(),outer=Math.cos(l.angle)
    directions[n].set(d.x,d.y,d.z,outer)
    rgb[n].w=1/Math.max(.00001,Math.cos(l.angle*(1-l.penumbra))-outer)
   }
   if(++n===maxLights)break
  }
  count.value=n
 }
 return {evaluate,update}
}
