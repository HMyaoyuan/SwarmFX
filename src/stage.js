import {bindRefraction,distortionPass} from './refraction.js'
import {assetThumbnails} from './asset-thumbnails.js'
import {expressionPreviews} from './expression-preview.js'
import {colorGrading} from './grading.js'
import {volumeFog} from './volume-fog.js'
import {actorClass} from './detail-model.js'
import {createLight,updateLight,litMaterial,lightOptions,lightingMask} from './lighting.js'
import {previewImage} from './environment.js'
import {resolveReferences} from './user-schema.js'
import * as T from 'three/webgpu'
import {pass,texture,uniform,screenUV,vec4,vec3,vec2,instanceIndex,uint,storage,varying,uv,positionWorld,positionView,fog as fogNode} from 'three/tsl'
import {dof} from 'three/addons/tsl/display/DepthOfFieldNode.js'
import {bloom} from 'three/addons/tsl/display/BloomNode.js'
import {OrbitControls} from 'three/addons/controls/OrbitControls.js'
import {TransformControls} from 'three/addons/controls/TransformControls.js'
import {meshMaterial,clock,compileGraph} from './materials.js'
import {loadAsset as browserAsset,instantiate} from './content.js'
import {activeLevel,frameLevel,primitives,lights} from './authoring.js'
import {clamp} from './math.js'

const rad=Math.PI/180
const pos=a=>new T.Vector3(a.x/100,a.z/100,-a.y/100)
const rotation=a=>new T.Euler(a.rx*rad,-a.rz*rad,a.ry*rad,'YXZ')
const transform=o=>({x:o.position.x*100,y:-o.position.z*100,z:o.position.y*100,rx:o.rotation.x/rad,ry:o.rotation.z/rad,rz:-o.rotation.y/rad,sx:o.scale.x,sy:o.scale.z,sz:o.scale.y})
const geometry=k=>({sphere:()=>new T.SphereGeometry(.5,64,36),cube:()=>new T.BoxGeometry(1,1,1),cylinder:()=>new T.CylinderGeometry(.5,.5,1,96),cone:()=>new T.ConeGeometry(.5,1,64),ring:()=>new T.TorusGeometry(1,.018,10,128).rotateX(-Math.PI/2),plane:()=>new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),floor:()=>new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)})[k]()
function spriteLayer(engine,layer,graph,textures){
 const count=layer.cap||layer.n,arr=new T.StorageBufferAttribute(count*4,4),buffer=storage(arr,'vec4').toReadOnly()
 const k=instanceIndex.mul(uint(4)),p=buffer.element(k),c=varying(buffer.element(k.add(uint(1))))
 const glow=varying(buffer.element(k.add(uint(2))).x).max(0)
 const d=uv().sub(.5).length().mul(2),fade=d.oneMinus().saturate(),m=new T.SpriteNodeMaterial()
 const out=graph?compileGraph(graph,textures,{particle:c}):{}
 m.positionNode=p.xyz
 const size=uniform(1)
 m.scaleNode=vec2(p.w.max(0).mul(.018).mul(size))
 const source=!graph&&layer.e.material==='texture'&&textures.get(layer.e.spriteAsset)
 const sample=source?texture(source,uv()):null
 const alpha=sample?(source.colorSpace===T.NoColorSpace?sample.r:sample.a):fade.pow(1.8)
 m.colorNode=(out.base||(out.emission?vec3(0):c.rgb)).add(out.emission||vec3(0)).mul(graph?1:1.75).mul(glow.mul(.42).add(1))
 const usesParticleAlpha=graph?.nodes.some(n=>n.type==='ParticleAlpha'||Object.values(n.inputs).some(link=>link.endsWith('.a')&&graph.nodes.find(o=>o.id===link.split('.')[0])?.type==='ParticleColor'))
 m.opacityNode=out.opacity?out.opacity.x.mul(usesParticleAlpha?1:c.a).saturate():c.a.mul(alpha).saturate()
 m.transparent=true;m.depthTest=true;m.depthWrite=false;m.blending=(graph?graph.blend==='translucent':layer.e.blend==='normal')?T.NormalBlending:T.AdditiveBlending
 bindRefraction(m,graph,out,c)
 const sprite=new T.Sprite(m)
 sprite.frustumCulled=false;sprite.count=0;sprite.renderOrder=2
 return {object:sprite,capacity:count,arr,size,dispose(){const buf=engine.backend.get(arr).buffer;buf?.destroy();m.dispose()}}
}
export async function createStage(api,canvas,events){
 const {st,ui}=api,source=api.view.engine(),loadAsset=api.loadAsset||browserAsset
 const renderer=new T.WebGPURenderer({canvas,antialias:true,...(source?.device?{device:source.device}:{})})
 await renderer.init()
 renderer.setPixelRatio(Math.min(1.65,window.devicePixelRatio||1))
 renderer.outputColorSpace=T.SRGBColorSpace
 renderer.toneMapping=T.ACESFilmicToneMapping
 renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(41,1,.03,2000)
 const orbit=new OrbitControls(camera,canvas)
 orbit.enableDamping=true;orbit.dampingFactor=.14;orbit.minDistance=.08;orbit.maxDistance=800
 orbit.mouseButtons={LEFT:T.MOUSE.ROTATE,MIDDLE:T.MOUSE.PAN,RIGHT:T.MOUSE.ROTATE}
 const gizmo=new TransformControls(camera,canvas);gizmo.setSize(.68)
 const axes=gizmo.getHelper();scene.add(axes)
 const grid=new T.GridHelper(100,100,0x516178,0x536075)
 grid.position.y=.008;grid.material.transparent=true;grid.material.opacity=.27;grid.material.depthWrite=false;scene.add(grid)
 const domeMat=new T.MeshBasicNodeMaterial({side:T.BackSide,depthWrite:false,fog:false})
 const background=uniform(new T.Color('#152440'))
 domeMat.colorNode=background.mul(positionWorld.y.div(240).clamp(-.2,1).oneMinus().mul(2).add(.4))
 const dome=new T.Mesh(new T.SphereGeometry(350,32,16),domeMat);dome.renderOrder=-5;scene.add(dome)
 // AdvancedPreviewScene keeps the preview floor and environment independent of the level.
 const floor=new T.Mesh(new T.PlaneGeometry(200,200).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:'#929292',roughness:.85}))
 floor.visible=false;floor.receiveShadow=true;scene.add(floor)
 const swatchBackground=new T.Color('#14161c')
 function previewScene(active){
  const environment=active&&manual.environment?previewImage():null
  const dark=mode==='material'&&previewKind==='plane'&&previewOverride?.library&&manual.darkBackdrop
  scene.environment=environment
  scene.background=dark?swatchBackground:environment
  scene.backgroundIntensity=1.55
  scene.environmentIntensity=1.1
  dome.visible=!scene.background
  floor.visible=active&&manual.floor&&!dark
  floor.position.y=mode==='material'?-1.253:-1.05
 }
 const fogRGB=uniform(new T.Color()),fogDensity=uniform(0),fogStart=uniform(0),fogHeight=uniform(0),fogRate=uniform(0)
 const fogDist=positionView.length().sub(fogStart).max(0)
 const fogStrength=positionWorld.y.sub(fogHeight).mul(fogRate).negate().clamp(-8,8).exp2().mul(fogDensity).mul(fogDist)
 scene.fogNode=fogNode(fogRGB,fogStrength.mul(fogStrength).negate().exp().oneMinus())
 const scenePass=pass(scene,camera),surface=scenePass.getTextureNode('output')
 const scattering=volumeFog(scenePass)
 const bloomNode=bloom(surface,.25,.38,1)
 const grading=colorGrading(),tint=uniform(new T.Color()),vignette=uniform(.1)
 const focusDistance=uniform(10),bokeh=uniform(1),focalRange=uniform(5)
 const blurred=dof(surface,scenePass.getViewZNode(),focusDistance,focalRange,bokeh)
 function graded(src,glow=bloomNode){
 const light=src.rgb.add(glow.rgb).add(scattering.evaluate())
 const rgb=grading.apply(light).mul(tint).max(0)
 return new T.RenderPipeline(renderer,vec4(rgb.mul(screenUV.sub(.5).length().pow(2).mul(vignette).mul(1.6).oneMinus().max(0)),1))
 }
 const pipeline=graded(surface),cinematic=graded(blurred)
 let refraction,refracting=0
 function createRefraction(){
  const pass=distortionPass(camera,scenePass,surface)
  const glow=bloom(pass.color,.25,.38,1)
  const blur=dof(pass.color,scenePass.getViewZNode(),focusDistance,focalRange,bokeh)
  return {...pass,glow,regular:graded(pass.color,glow),cinematic:graded(blur,glow)}
 }
 const objects=new Map(),textures=new Map(),materials=new Map()
 const previews=expressionPreviews(renderer,textures),thumbnails=assetThumbnails(renderer,textures)
 let width=0,height=0,selected='',mode='level',state=null,overview=null,rev=-1,refresh=true,worldKey='',previewOverride=null,previewKind='sphere',previewActor='',view='perspective',pilot='',busy=0,drawCount=0,reason='',usingPost=true
 const manual={grid:true,helpers:false,mode:'translate',evaluateSequence:true,cameraCuts:false,darkBackdrop:true,environment:true,floor:true,snaps:{move:0,rotate:0,scale:0},snap:false,wire:false,showFX:true}
 const webgpu=renderer.backend.isWebGPUBackend&&source?.device===renderer.backend.device
 function home(){
   if(mode==='level'||mode==='blueprint'){camera.position.set(7.3,5.45,8.1);orbit.target.set(0,1.35,0);camera.fov=42}
   else if(mode==='material'&&previewKind==='plane'&&previewOverride?.library){
     const aspect=Math.min(1,(canvas.clientWidth||1)/(canvas.clientHeight||1))
     camera.position.set(0,0,4.3/aspect);orbit.target.set(0,0,0);camera.fov=39
   }
   else{camera.position.set(...(mode==='mesh'?[1.15,1.3,4.6]:[3.6,1.3,4.6]));orbit.target.set(0,0,0);camera.fov=39}
   camera.up.set(0,1,0);camera.updateProjectionMatrix();orbit.update();pilot='';view='perspective'
 }
 home()
 const objectFor=id=>objects.get(id)
 function focus(id){
  const item=objects.get(id);if(!item)return
  pilot='';const center=item.root.position.clone()
  const box=new T.Box3().setFromObject(item.root),bounds=item.bounds
  if(bounds&&!box.isEmpty()){
   const plus=bounds.PositiveBoundsExtension||[0,0,0],minus=bounds.NegativeBoundsExtension||[0,0,0]
   box.max.add(new T.Vector3(plus[0],plus[2],minus[1]).multiplyScalar(.01))
   box.min.sub(new T.Vector3(minus[0],minus[2],plus[1]).multiplyScalar(.01))
  }
  const size=box.isEmpty()?2:box.getSize(new T.Vector3()).length()*(item.renderSettings?.BoundsScale??1)
  if(!box.isEmpty()&&item.kind!=='fx')box.getCenter(center)
  const dir=camera.position.clone().sub(orbit.target).normalize()
  orbit.target.copy(center);camera.position.copy(center).addScaledVector(dir,clamp(size*1.18,2,70));orbit.update()
 }
 function select(id){
  selected=id
  const item=objects.get(id)
  if(item&&mode==='level'&&item.root.visible&&!['post','fog','sky'].includes(item.kind)&&!pilot&&!manual.cameraCuts&&manual.mode!=='select'){
   if(gizmo.object!==item.root)gizmo.attach(item.root)
   gizmo.setMode(manual.mode)
  }else gizmo.detach()
 }
 const picker=new T.Raycaster(),pt=new T.Vector2()
 let down,dragging=false
 gizmo.addEventListener('dragging-changed',e=>{orbit.enabled=!e.value&&!pilot;if(e.value)dragging=true})
 gizmo.addEventListener('mouseUp',()=>{
  if(!gizmo.object)return
  const values=transform(gizmo.object)
  for(const k of Object.keys(values))values[k]=+values[k].toFixed(5)
  events.transform(selected,values);refresh=true
 })
 canvas.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];dragging=!!gizmo.dragging})
 canvas.addEventListener('pointerup',e=>{
   if(e.button||!down||dragging||mode!=='level'||Math.hypot(e.clientX-down[0],e.clientY-down[1])>4)return
   const b=canvas.getBoundingClientRect()
   pt.set((e.clientX-b.x)/b.width*2-1,1-(e.clientY-b.y)/b.height*2);picker.setFromCamera(pt,camera)
   const hits=picker.intersectObjects(Array.from(objects.values()).filter(i=>i.root.visible&&i.kind!=='fx').map(i=>i.root),true)
   if(hits.length){
     let n=hits[0].object;while(n&&!n.userData.actor)n=n.parent
     if(n)events.pick(n.userData.actor)
   }
 })
 function move(a,item){
  if(gizmo.dragging&&item.root===gizmo.object)return
  const obj=item.root
  obj.position.copy(pos(a));obj.scale.set(a.sx,a.sz,a.sy);obj.rotation.copy(rotation(a))
  obj.visible=a.visible;item.bounds=a.ue?.SkeletalMesh
  const cfg=item.renderSettings=a.ue?.[actorClass(a)]||{}
  item.mainPass=cfg.bRenderInMainPass!==false&&cfg.bVisibleInSceneCaptureOnly!==true
  if(item.light){
   updateLight(a,item.light,obj,camera);item.volume=a.volumetric??1
   if(item.helper)item.helper.visible=!manual.cameraCuts&&(manual.helpers||a.id===selected&&manual.mode!=='select')
  }
  if(item.helper&&!item.light)item.helper.visible=!manual.cameraCuts&&(manual.helpers||a.id===selected&&manual.mode!=='select')
  if(item.mesh&&!a.material){item.mesh.material.color.set(a.color);item.mesh.material.opacity=a.opacity;item.mesh.material.transparent=a.opacity<1}
  if(item.mesh){item.mesh.castShadow=a.shadow&&cfg.bCastDynamicShadow!==false&&a.kind!=='floor';item.mesh.renderOrder=cfg.TranslucencySortPriority||0;item.mesh.receiveShadow=true;item.mesh.material.wireframe=manual.wire||!!item.mesh.material.userData.wire}
 }
 function disposeItem(item){
  scene.remove(item.root);if(item.light?.target)scene.remove(item.light.target)
  for(const part of item.particles?.values()||[])part.dispose()
  item.light?.dispose();item.helper?.geometry?.dispose();item.helper?.material?.dispose()
  if(item.mesh){item.mesh.geometry.dispose();if(!item.assigned)item.mesh.material.dispose()}
  for(const m of item.info?.materials||[])m.dispose()
  item.info?.mixer?.stopAllAction()
  if(item.kind==='rig')item.info?.root.traverse(o=>{o.geometry?.dispose();if(o.isPoints)o.material?.dispose()})
 }
 function invalidate(){
   refresh=true;rev=-1
 }
 function materialOf(mat,hasColor,cfg){
  const mask=lightingMask(cfg),offset=cfg?.bEvaluateWorldPositionOffset!==false
  const key=[mat.id,!!hasColor,mask,offset].join('_')
  if(!materials.has(key))materials.set(key,meshMaterial(mat,textures,hasColor,mask,offset))
  return materials.get(key)
 }
 function build(a,w,graph){
  const root=new T.Group(),item={root,kind:a.kind,assigned:!!graph}
  root.name=a.name;root.userData.actor=a.id
  const opts=a.ue?.[actorClass(a)]
  if(primitives.includes(a.kind)){
   const mat=graph?materialOf(graph,false,opts):litMaterial({color:a.color,side:T.DoubleSide,roughness:.58,metalness:.12},lightingMask(opts))
   item.mesh=new T.Mesh(geometry(a.kind),mat);root.add(item.mesh)
  }else if(lights.includes(a.kind)){
   const l=item.light=createLight(a.kind),opts=lightOptions(a)
   l.userData.channelMask=lightingMask(opts)
   l.userData.diffuse=opts.DiffuseScale??1;l.userData.specular=opts.SpecularScale??1
   if(l.target)scene.add(l.target)
   root.add(l)
  }else if(a.kind==='fx')item.particles=new Map()
  if(lights.includes(a.kind)||a.kind==='camera'){
    item.helper=new T.Mesh(a.kind==='camera'?new T.BoxGeometry(.32,.21,.24):new T.OctahedronGeometry(.15),new T.MeshBasicMaterial({color:a.color,wireframe:true}));root.add(item.helper)
  }
  if(['model','rig','cache'].includes(a.kind)){
    const start=data=>{
     if(objects.get(a.id)!==item)return
     const info=item.info=instantiate(data)
     info.root.traverse(n=>{
       if(!n.isMesh)return
       if(graph)n.material=materialOf(graph,!!n.geometry.getAttribute('color'),opts)
       const cfg=a.ue?.SkeletalMeshComponent||{}
       n.castShadow=a.shadow&&cfg.bCastDynamicShadow!==false;n.renderOrder=cfg.TranslucencySortPriority||0
       for(const m of [n.material].flat())m.wireframe=!!a.wireframe||manual.wire||!!m.userData.wire
     })
     root.add(info.root);events.loaded(a.id)
    }
    if(a.kind==='rig')queueMicrotask(()=>start(null))
    else if(a.asset)loadAsset(w.assets.find(v=>v.id===a.asset)).then(start).catch(e=>events.error(e.message))
  }
  scene.add(root);move(a,item);return item
 }
 function rebuild(w,level){
   const ready=new Set()
   for(const a of level.actors){
    const graph=w.materials.find(m=>m.id===a.material)
    const key=JSON.stringify([a.kind,a.asset,a.wireframe,a.loop,a.material,manual.wire,graph,lightingMask(a.ue?.[actorClass(a)]),a.ue?.[actorClass(a)]?.bEvaluateWorldPositionOffset,lights.includes(a.kind)?[a.shadow,a.ue]:[a.shadow,a.ue?.SkeletalMeshComponent?.bCastDynamicShadow,a.ue?.SkeletalMeshComponent?.TranslucencySortPriority]])
    ready.add(a.id)
    const last=objects.get(a.id)
    if(last?.key===key){move(a,last);continue}
    if(last)disposeItem(last)
    const obj=build(a,w,graph);obj.key=key;objects.set(a.id,obj)
   }
   for(const [key,item] of objects)if(!ready.has(key)){disposeItem(item);objects.delete(key)}
   select(selected)
 }
 function previewLevel(){
  const w=st.p.production,level=activeLevel(w)
  const lights=[['sun',360,-450,600,2.65,'#ffebce'],['sky',0,0,400,1.65,'#badfff'],['point',-300,200,300,38,'#61adff']]
  const actors=lights.map(([kind,x,y,z,intensity,color],i)=>({name:kind,id:'stage'+i,kind,x,y,z,rx:0,ry:0,rz:0,sx:1,sy:1,sz:1,visible:true,color,intensity,shadow:kind==='sun',distance:1800,decay:2}))
  const model=typeof previewActor==='object'?previewActor:level.actors.find(v=>v.id===previewActor)
  if(mode==='mesh'&&model)actors.push({...model,x:0,y:0,z:0,sx:1,sy:1,sz:1,rx:0,ry:0,rz:0,visible:typeof previewActor==='object'?model.visible:true})
  else actors.push({name:'Preview',id:'matPreview',kind:previewKind,material:previewOverride?.id,x:0,y:0,z:0,rx:previewKind==='plane'?90:0,ry:0,rz:0,sx:2.5,sy:2.5,sz:2.5,visible:true,shadow:true,opacity:1,color:'#aaaaaa'})
  return {id:'preview',actors,background:'#303642',tracks:[],movie:mode==='mesh'&&level.movie?{cuts:[],clips:[],bones:level.movie.bones}:undefined}
 }
 function particleUpdate(item,a,w){
   if(!item.particles)return
   const engine=api.view.engine(),seen=new Set()
   if(!engine?.layers||!item.inView||item.renderSettings.bAutoActivate===false||!manual.showFX){item.root.visible=false;return}
   item.root.visible=true
   const graph=w.materials.find(m=>m.id===a.material)
   for(const [id,l] of engine.layers){
    const n=l.activeCount??l.n
    if(!n||!l.e?.enabled)continue
    seen.add(id);let part=item.particles.get(id)
    const style=graph?textures.size:[l.e.material,l.e.blend,l.e.spriteAsset,textures.has(l.e.spriteAsset)].join('/')
    if(part&&(part.graph!==graph||part.style!==style||part.capacity<n||part.gpu!==!!(webgpu&&l.state))){item.root.remove(part.object);part.dispose();part=null}
    if(!part){
     if(webgpu&&l.state){part=spriteLayer(renderer,l,graph,textures);part.gpu=true}
     else if(l.debug){
      const g=new T.BufferGeometry(),mat=new T.PointsMaterial({vertexColors:true,size:.029,transparent:true,depthWrite:false,blending:T.AdditiveBlending})
      const p=new T.BufferAttribute(new Float32Array(n*3),3),c=new T.BufferAttribute(new Float32Array(n*3),3)
      g.setAttribute('position',p);g.setAttribute('color',c);const object=new T.Points(g,mat);object.frustumCulled=false
      part={object,capacity:n,p,c,gpu:false,dispose(){g.dispose();mat.dispose()}}
     }else continue
     part.graph=graph;part.style=style;item.particles.set(id,part);item.root.add(part.object)
    }
    part.object.renderOrder=2+(item.renderSettings.TranslucencySortPriority||0)
    if(part.gpu){
      part.size.value=a.size;part.object.count=n
      const buf=renderer.backend.get(part.arr).buffer
      if(buf){
       const cmd=engine.device.createCommandEncoder()
       cmd.copyBufferToBuffer(l.state,0,buf,0,n*64);engine.device.queue.submit([cmd.finish()])
      }
    }else{
      for(let i=0;i<n;i++){
       const d=l.debug,j=i*12
       part.p.setXYZ(i,d[j],d[j+1],d[j+2]);const f=d[j+11]<0?0:d[j+7]
       part.c.setXYZ(i,d[j+4]*f,d[j+5]*f,d[j+6]*f)
      }
      part.p.needsUpdate=part.c.needsUpdate=true;part.object.geometry.setDrawRange(0,n);part.object.material.size=.028*a.size
    }
   }
   for(const [id,part] of item.particles)if(!seen.has(id)){item.root.remove(part.object);part.dispose();item.particles.delete(id)}
 }
 const textureWait=new Set()
 function ensureTextures(w){
   for(const a of w.assets.filter(a=>a.kind==='texture'&&(!api.assetFilter||api.assetFilter(a))))if(!textureWait.has(a.id)){
    textureWait.add(a.id)
    loadAsset(a).then(t=>{textures.set(a.id,t.texture);worldKey='';invalidate()}).catch(e=>events.error(e.message))
   }
 }
 function render(){
  if(mode==='material'&&typeof document!=='undefined'){
   if(!canvas.clientWidth)ensureTextures(st.p.production)
   previews.tick(ui.time)
  }
  if(!canvas.isConnected||!canvas.clientWidth||!canvas.clientHeight||busy>2)return
  const W=canvas.clientWidth,H=canvas.clientHeight
  if(W!==width||H!==height){width=W;height=H;renderer.setSize(W,H,false);camera.aspect=W/H;camera.updateProjectionMatrix()}
  const w=st.p.production,time=mode==='mesh'&&ui.animTime!=null?ui.animTime:ui.time
  clock.value=time
  const matPreview=mode==='material'||mode==='mesh'
  if(rev!==st.rev||refresh){
   ensureTextures(w)
   state=matPreview?previewLevel():resolveReferences(activeLevel(w),st.p)
   overview=previewOverride&&mode==='material'?{...w,materials:[previewOverride]}:w
   const next=JSON.stringify([state.id,overview.materials,mode,textures.size])
   if(next!==worldKey){
    for(const m of materials.values())m.dispose()
    materials.clear()
    for(const item of objects.values())if(item.assigned)item.key=''
    worldKey=next
   }
   rebuild(overview,state);rev=st.rev;refresh=false
  }
  previewScene(matPreview)
  const level=mode==='level'&&!manual.evaluateSequence?frameLevel({...state,tracks:[],movie:state.movie&&{bones:state.movie.bones,cuts:[],clips:[]}},time):frameLevel(state,time)
  background.value.set(level.background);dome.position.copy(camera.position)
  grid.visible=manual.grid&&!matPreview&&!manual.cameraCuts
  for(const a of level.actors){
    const item=objects.get(a.id)
    if(!item)continue
    if(level.tracks.length||item.helper||(!manual.evaluateSequence&&state.tracks.length))move(a,item)
    const cfg=item.renderSettings,distance=camera.position.distanceTo(item.root.position)*100
    item.inView=a.visible&&item.mainPass&&(!cfg.MinDrawDistance||distance>=cfg.MinDrawDistance)&&(!cfg.LDMaxDrawDistance||distance<=cfg.LDMaxDrawDistance)
    item.root.visible=item.inView
    if(item.info&&item.inView&&!cfg.bPauseAnims&&!cfg.bNoSkeletonUpdate)item.info.update(mode==='mesh'&&ui.animTime!=null?{...a,rate:1,offset:0,loop:false,boneTracks:ui.previewPose?.id===a.id?[...(a.boneTracks||[]).filter(t=>t.bone!==ui.previewPose.bone),ui.previewPose]:a.boneTracks}:a,mode==='mesh'?time:time*(cfg.GlobalAnimRateScale??1))
    particleUpdate(item,a,overview)
  }
  const cameraId=manual.cameraCuts&&mode==='level'?level.activeCamera:pilot
  const current=level.actors.find(a=>a.id===cameraId&&a.kind==='camera')
  if(current){
   orbit.enabled=false;camera.position.copy(pos(current))
   const pitch=current.ry*rad,yaw=current.rz*rad
   camera.up.set(0,1,0);camera.lookAt(camera.position.clone().add(new T.Vector3(Math.cos(yaw)*Math.cos(pitch),Math.sin(pitch),-Math.sin(yaw)*Math.cos(pitch))))
   camera.rotateZ(current.rx*rad)
   const c=current.ue?.CineCameraComponent||{}
   camera.near=c.bOverride_CustomNearClippingPlane?Math.max(.001,(c.CustomNearClippingPlane??10)/100):.03
   const sensor=(c['Filmback.SensorWidth']??23.76)/23.76
   const focal=Math.max(.01,current.focalLength??35)
   camera.fov=2*Math.atan(Math.tan(current.fov*rad/2)*sensor*35/focal*(1+(c.Overscan||0)))/rad
   camera.updateProjectionMatrix()
  }else{if(camera.near!==.03){camera.near=.03;camera.updateProjectionMatrix()}orbit.enabled=!gizmo.dragging;orbit.update()}
  const fogActor=level.actors.find(a=>a.kind==='fog'&&a.visible)
  scattering.update(fogActor,objects)
  fogDensity.value=fogActor?.density||0
  if(fogActor){fogRGB.value.set(fogActor.color);fogHeight.value=fogActor.z*.01;fogStart.value=(fogActor.startDistance||0)*.01;fogRate.value=(fogActor.heightFalloff||0)*.1}
  const grade=level.actors.filter(a=>a.kind==='post'&&a.visible&&a.ue?.PostProcessVolume?.bEnabled!==false).sort((a,b)=>(b.ue?.PostProcessVolume?.Priority||0)-(a.ue?.PostProcessVolume?.Priority||0))[0]
  const settings=grade?.ue?.PostProcessSettings||{},weight=grade?.blendWeight??1
  const mix=(k,n,base=0,initial=true)=>base+((settings['bOverride_'+k]??initial)?weight*(n-base):0)
  renderer.toneMappingExposure=2**mix('AutoExposureBias',grade?.exposure||0)
  if(!refraction&&overview.materials.some(m=>m.ue?.Material?.RefractionMethod&&m.ue.Material.RefractionMethod!=='RM_NONE'))refraction=createRefraction()
  refracting=refraction?.sync(objects,W*renderer.getPixelRatio(),H*renderer.getPixelRatio())||0
  if((refracting||grade||fogActor?.ue?.ExponentialHeightFogComponent?.bEnableVolumetricFog)&&usingPost){
   grading.update(grade)
   tint.value.set('#ffffff')
   if(settings.bOverride_SceneColorTint&&settings.SceneColorTint)tint.value.lerp(new T.Color(settings.SceneColorTint),weight)
   vignette.value=mix('VignetteIntensity',grade?.vignette??0)
   bloomNode.strength.value=mix('BloomIntensity',grade?.bloom??0);bloomNode.threshold.value=mix('BloomThreshold',grade?.threshold??1,1)
   if(current){
    focusDistance.value=Math.max(.01,(current.focus+(current.ue?.CineCameraComponent?.['FocusSettings.FocusOffset']||0))*.01)
    focalRange.value=Math.max(.08,current.focus*.0035)
    bokeh.value=3.2/current.aperture
   }
   try{
    if(refracting){
     refraction.glow.strength.value=bloomNode.strength.value
     refraction.glow.threshold.value=bloomNode.threshold.value
     ;(current&&grade?refraction.cinematic:refraction.regular).render()
    }else (current?cinematic:pipeline).render()
   }catch(e){usingPost=false;events.error(e.message);renderer.render(scene,camera)}
  }else renderer.render(scene,camera)
  drawCount++
  if(webgpu){busy++;source.device.queue.onSubmittedWorkDone().finally(()=>busy--)}
 }
 function cameraView(key){
   const center=orbit.target.clone(),r=Math.max(2,center.distanceTo(camera.position))
   if(key==='perspective')home()
   else if(['top','front','right'].includes(key)){
     pilot='';view=key;camera.up.set(0,1,0);camera.position.copy(center).add(new T.Vector3(...({top:[0,r,.0001],front:[0,0,r],right:[r,0,0]})[key]));orbit.update()
   }else{pilot=key;view='camera';select(selected)}
 }
 return {renderer,manual,camera,objects,render,focus,select,previews,thumbnails,cameraView,home,invalidate,
  screen(){busy=0;render();return canvas.toDataURL('image/jpeg',.88)},
  inspect(){return {mode,environment:scene.environment?.name||'',activeCamera:manual.cameraCuts&&state?frameLevel(state,ui.time).activeCamera:pilot,snaps:{...manual.snaps},backend:renderer.backend.isWebGPUBackend?'WebGPU':'WebGL 2',draws:drawCount,selected,camera:camera.position.toArray(),level:state?.id,actors:objects.size,refracting,particleBuffers:[...objects.values()].filter(x=>x.particles).map(x=>[...x.particles.values()].map(v=>[v.gpu,v.object.count])),post:usingPost&&!!state?.actors.some(a=>a.kind==='post'&&a.visible),error:reason}},
  setMode(value,graph,kind,id){
    const changed=mode!==value||value==='material'&&kind!==previewKind;mode=value;previewOverride=graph;previewKind=kind||'sphere';previewActor=id
    if(changed)home()
    invalidate()
  },
  setGizmo(m){manual.mode=m;select(selected)},
  setSnap(b){this.snapAxes(b?{move:10,rotate:10,scale:.1}:{move:0,rotate:0,scale:0})},
  snapAxes(values){Object.assign(manual.snaps,values);const {move,rotate,scale}=manual.snaps;manual.snap=!!(move||rotate||scale);gizmo.setTranslationSnap(move?move/100:null);gizmo.setRotationSnap(rotate?rotate*rad:null);gizmo.setScaleSnap(scale||null)},
  placeCamera(){const d=camera.getWorldDirection(new T.Vector3());return {x:camera.position.x*100,y:-camera.position.z*100,z:camera.position.y*100,rx:0,ry:Math.asin(d.y)/rad,rz:Math.atan2(-d.z,d.x)/rad,fov:camera.fov}},
  get view(){return pilot||view},get mode(){return mode}
 }
}
