import {textureByKey} from './vfx-catalog.js'
import {bytesFor,isLibraryTexture} from './vfx-media.js'
import {decodeProject,encodeProject,toBase64,fromBase64} from './project-file.js'
import {poseAt} from './movie.js'
import * as T from 'three/webgpu'
import {instancedBufferAttribute,uniform,uv,varying} from 'three/tsl'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {OBJLoader} from 'three/addons/loaders/OBJLoader.js'
import {FBXLoader} from 'three/addons/loaders/FBXLoader.js'
import {STLLoader} from 'three/addons/loaders/STLLoader.js'
import {PLYLoader} from 'three/addons/loaders/PLYLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {clone as skeletonClone} from 'three/addons/utils/SkeletonUtils.js'
import {zipSync,unzipSync,strToU8,strFromU8} from 'fflate'
import {readPointCache,sampleCache} from './cache.js'
import {uid} from './model.js'
const ext=k=>k.toLowerCase().split('.').pop()
const safe=n=>n.length<=260&&!n.startsWith('/')&&!n.includes('\\')&&!n.includes(':')&&!n.split('/').includes('..')
const media=new Map(),sources=new Map()
let database
async function db(){
 if(!database)database=new Promise((ok,no)=>{
  const req=indexedDB.open('flux-vfx-content',1)
  req.onupgradeneeded=()=>req.result.createObjectStore('content')
  req.onsuccess=()=>ok(req.result);req.onerror=()=>no(req.error)
 })
 return database
}
async function store(id,files){
 const ref=await db()
 return new Promise((ok,no)=>{
  const tx=ref.transaction('content',files?'readwrite':'readonly'),sl=tx.objectStore('content')
  const r=files?sl.put(files,id):sl.get(id)
  tx.oncomplete=()=>ok(r.result);tx.onerror=()=>no(tx.error);tx.onabort=()=>no(tx.error)
 })
}
async function getSource(asset){
 if(sources.has(asset.id))return sources.get(asset.id)
 let files=await store(asset.id)
 if(!files&&isLibraryTexture(asset)){
  files={[asset.file]:await bytesFor(asset.library)}
  await store(asset.id,files)
 }
 if(!files)throw Error('本机缺少 '+asset.name+'，请导入包含资源的项目包')
 sources.set(asset.id,files);return files
}
function unpack(bytes){
 let size=0,n=0
 return unzipSync(bytes,{filter:f=>{
   if(!safe(f.name)||++n>800||(size+=f.originalSize)>320*1024*1024)throw Error('压缩包路径异常、文件过多或解压后超过 320 MiB')
   return !f.name.endsWith('/')
 }})
}
export async function serializeProject(p){
 const files=Object.create(null)
 let length=0
 for(const asset of p.production.assets){
  const bundle=files[asset.id]=Object.create(null)
  for(const [k,v] of Object.entries(await getSource(asset))){
   if((length+=v.byteLength)>96*1024*1024)throw Error('资源较大，请导出含资源的工程包')
   bundle[k]=toBase64(v)
  }
 }
 return encodeProject(p,files)
}
export async function readProject(text){
 const {project,files}=decodeProject(text)
 for(const asset of project.production.assets){
  if(!Object.hasOwn(files,asset.id)){await getSource(asset);continue}
  const data=Object.create(null)
  for(const [name,s] of Object.entries(files[asset.id]))data[name]=fromBase64(s)
  const old=sources.get(asset.id)||await store(asset.id)
  if(old){
   if(Object.keys(old).length!==Object.keys(data).length||Object.keys(data).some(k=>!Object.hasOwn(old,k)||old[k].length!==data[k].length||old[k].some((b,i)=>b!==data[k][i])))throw Error('资源 ID 已被另一份内容使用，请用新 ID 导入 '+asset.name)
  }else await store(asset.id,data)
  sources.set(asset.id,data)
 }
 return project
}
export async function exportPack(p){
 const data={'project.flux.json':strToU8(JSON.stringify(p))}
 for(const a of p.production.assets)for(const [k,v] of Object.entries(await getSource(a)))data['assets/'+a.id+'/'+k]=v
 return new Blob([zipSync(data,{level:2})],{type:'application/zip'})
}
export async function importFiles(files,validate){
 let data=Object.create(null)
 if([...files].reduce((n,f)=>n+f.size,0)>320*1024*1024)throw Error('导入包超过 320 MiB')
 for(const f of files){
  if(!safe(f.name))throw Error('文件名无效')
  const bytes=new Uint8Array(await f.arrayBuffer())
  if(ext(f.name)==='zip')Object.assign(data,unpack(bytes));else data[f.name]=bytes
 }
 if(files.length===1&&files[0].name.toLowerCase().endsWith('.swarmfx.json'))return {project:await readProject(strFromU8(data[files[0].name]))}
 if(files.length===1&&files[0].name.toLowerCase().endsWith('.flux.json')){
   return {project:validate(JSON.parse(strFromU8(data[files[0].name])))}
 }
 if(data['project.flux.json']){
  const project=validate(JSON.parse(strFromU8(data['project.flux.json'])))
  const mapping=new Map()
  for(const asset of project.production.assets){
    const prefix='assets/'+asset.id+'/',part=Object.create(null)
    for(const [k,v] of Object.entries(data))if(k.startsWith(prefix))part[k.slice(prefix.length)]=v
    if(!Object.hasOwn(part,asset.file))throw Error('资源包缺少 '+asset.name)
    const next='a'+uid();mapping.set(asset.id,next);asset.id=next
    await store(next,part);sources.set(next,part)
  }
  for(const level of project.production.levels)for(const a of level.actors)if(a.asset)a.asset=mapping.get(a.asset)
  for(const e of project.emitters)if(e.spriteAsset)e.spriteAsset=mapping.get(e.spriteAsset)
  for(const mat of project.production.materials)for(const n of mat.nodes)if(n.type==='TextureSample'&&n.value){
   n.value=mapping.get(n.value)||''
   if(mat.parent&&Object.hasOwn(mat.overrides,n.id))mat.overrides[n.id]=n.value
  }
  return {project}
 }
 const names=Object.keys(data),filesOf=list=>names.find(n=>list.includes(ext(n)))
 const model=filesOf(['glb','gltf','obj','fbx','stl','ply']),cache=filesOf(['hjson','geo','json']),file=model||cache||filesOf(['png','jpg','jpeg','webp'])
 if(!file)throw Error('选择 GLB / glTF / FBX / OBJ / STL / PLY、图片、Houdini .hjson / .geo 或工程 ZIP')
 const asset={file,name:file.split('/').pop(),kind:model?'model':cache?'cache':'texture',id:'a'+uid()}
 sources.set(asset.id,data)
 try{await loadAsset(asset);await store(asset.id,data)}catch(e){sources.delete(asset.id);media.delete(asset.id);throw e}
 return {asset}
}
export async function loadAsset(asset){
 if(!media.has(asset.id))media.set(asset.id,load(asset).catch(e=>{media.delete(asset.id);throw e}))
 return media.get(asset.id)
}
async function load(asset){
 return parseAsset(asset,await getSource(asset))
}
export async function parseAsset(asset,files){
 const data=files[asset.file],type=ext(asset.file)
 if(!data)throw Error('资源文件缺失 '+asset.file)
 if(asset.kind==='cache')return {cache:readPointCache(JSON.parse(strFromU8(data)),type)}
 const manager=new T.LoadingManager(),urls=[],root=asset.file.slice(0,asset.file.lastIndexOf('/')+1)
 const url=(bytes,mime)=>{const v=URL.createObjectURL(new Blob([bytes],{type:mime}));urls.push(v);return v}
 manager.setURLModifier(s=>{
   if(/^blob:|^data:(?:image|application)\//i.test(s))return s
   const path=decodeURIComponent(s).replaceAll('\\','/').replace(/^\.\//,'')
   const bytes=files[root+path]||files[path]||files[path.split('/').pop()]
   if(!bytes)throw Error('请同时导入关联资源 '+path.slice(0,140))
   return url(bytes,'application/octet-stream')
 })
 try{
   if(asset.kind==='texture'){
    if((isLibraryTexture(asset)||typeof document==='undefined')&&typeof createImageBitmap==='function'&&typeof OffscreenCanvas==='function'){
     const expected=isLibraryTexture(asset)?textureByKey.get(asset.library).size:null
     const image=await createImageBitmap(new Blob([data],{type:'image/'+(type==='jpg'?'jpeg':type)}),{colorSpaceConversion:'none'})
     const {width,height}=image
     let canvas,ctx
     try{
      if(expected&&(width!==expected||height!==expected))throw Error('内置贴图尺寸不符 '+asset.name)
      if(!width||!height||width*height>16777216)throw Error('离线纹理尺寸超限 '+asset.name)
      canvas=new OffscreenCanvas(width,height);ctx=canvas.getContext('2d')
      ctx.drawImage(image,0,0)
     }finally{image.close?.()}
     const pixels=new Uint8Array(ctx.getImageData(0,0,width,height).data.buffer)
     const tex=new T.DataTexture(pixels,width,height)
     tex.flipY=true;tex.generateMipmaps=true;tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter
     tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.colorSpace=asset.linear?T.NoColorSpace:T.SRGBColorSpace;tex.needsUpdate=true
     return {texture:tex,canvas}
    }
    const tex=await new T.TextureLoader().loadAsync(url(data,'image/'+(type==='jpg'?'jpeg':type)))
    tex.colorSpace=asset.linear?T.NoColorSpace:T.SRGBColorSpace;tex.wrapS=tex.wrapT=T.RepeatWrapping;return {texture:tex}
   }
   let scene,animations=[]
   const buf=data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength)
   if(type==='glb'||type==='gltf'){
     const gltf=await new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).parseAsync(buf,'')
     scene=gltf.scene;animations=gltf.animations
   }else if(type==='fbx'){scene=new FBXLoader(manager).parse(buf,'');animations=scene.animations}
   else if(type==='obj')scene=new OBJLoader(manager).parse(strFromU8(data))
   else {
     const geo=type==='ply'?new PLYLoader(manager).parse(buf):new STLLoader(manager).parse(buf)
     if(!geo.getAttribute('normal'))geo.computeVertexNormals()
     scene=new T.Mesh(geo,new T.MeshStandardMaterial({color:'#b1c2d0',roughness:.48,vertexColors:!!geo.getAttribute('color')}))
   }
   const box=new T.Box3().setFromObject(scene),size=box.getSize(new T.Vector3()),scale=2.4/Math.max(size.x,size.y,size.z,.0001)
   if(box.isEmpty()||!Number.isFinite(scale))throw Error('模型没有可显示的几何体')
   return {scene,animations,center:box.getCenter(new T.Vector3()),scale}
 }finally{for(const v of urls)setTimeout(()=>URL.revokeObjectURL(v),6000)}
}
function glider(){
 const root=new T.Group(),bones=[new T.Bone()],pos=[],idx=[],skin=[],weight=[],colors=[],tracks=[]
 bones[0].name='Body'
 function panel(part,points,col){
  const begin=pos.length/3
  for(const xyz of points){pos.push(...xyz);skin.push(part,0,0,0);weight.push(1,0,0,0);colors.push(...new T.Color(col).toArray())}
  for(let i=2;i<points.length;i++)idx.push(begin,begin+i-1,begin+i)
 }
 for(const side of [-1,1]){
  const base=new T.Bone(),tip=new T.Bone()
  base.name=side<0?'Wing_L':'Wing_R';tip.name=base.name+'_Tip'
  base.position.set(.16*side,0,0);tip.position.x=.86*side
  bones[0].add(base);base.add(tip);const k=bones.length;bones.push(base,tip)
  panel(k,[[.1*side,0,-.48],[1.03*side,.02,-.25],[1.02*side,.01,.38],[.14*side,0,.62]],'#43799b')
  panel(k,[[.15*side,.01,-.45],[1.02*side,.03,-.23],[.91*side,.035,-.14],[.12*side,.01,-.3]],'#7affff')
  panel(k+1,[[1.02*side,.01,-.25],[1.85*side,.08,.3],[1.06*side,0,.38]],'#c8dfea')
  panel(k+1,[[1.06*side,0,.41],[1.8*side,.08,.33],[1.2*side,-.005,.55]],'#2ed7f2')
  for(const b of [base,tip]){
    const times=[0,.35,.7,1.05,1.4],values=times.flatMap(t=>new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),side*(b===base?.66*Math.sin(t*2*Math.PI/1.4):.52*Math.cos(t*2*Math.PI/1.4))).toArray())
    tracks.push(new T.QuaternionKeyframeTrack(b.name+'.quaternion',times,values))
  }
 }
 const geom=new T.BufferGeometry()
 geom.setAttribute('position',new T.Float32BufferAttribute(pos,3));geom.setAttribute('skinIndex',new T.Uint16BufferAttribute(skin,4));geom.setAttribute('skinWeight',new T.Float32BufferAttribute(weight,4));geom.setAttribute('color',new T.Float32BufferAttribute(colors,3));geom.setIndex(idx);geom.computeVertexNormals()
 const mesh=new T.SkinnedMesh(geom,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.36,metalness:.22}))
 mesh.add(bones[0]);mesh.bind(new T.Skeleton(bones));root.add(mesh)
 const body=new T.Mesh(new T.OctahedronGeometry(.26,1),new T.MeshStandardMaterial({color:'#103a5c',metalness:.41,roughness:.3}));body.scale.set(1,.7,3.1);root.add(body)
 return {scene:root,animations:[new T.AnimationClip('翼展 · Wing Cycle',1.4,tracks)],scale:1,center:new T.Vector3()}
}
export function instantiate(data){
 const root=new T.Group(),info={root,clips:[],vertices:0,triangles:0,bones:[],boneNodes:[],morphs:[],materials:new Set()}
 if(data?.cache){
  const cache=data.cache,attr=()=>new T.InstancedBufferAttribute(new Float32Array(cache.cap*3),3).setUsage(T.DynamicDrawUsage),p=attr(),c=attr(),width=uniform(.02)
  const mat=new T.SpriteNodeMaterial({transparent:true,depthWrite:false,blending:T.AdditiveBlending}),points=new T.Sprite(mat)
  mat.positionNode=instancedBufferAttribute(p);mat.scaleNode=width
  mat.colorNode=varying(instancedBufferAttribute(c))
  mat.opacityNode=uv().sub(.5).length().mul(2).oneMinus().mul(3).saturate()
  info.materials.add(mat)
  points.frustumCulled=false;root.add(points);info.vertices=cache.cap;info.frames=cache.frames.length
  info.update=(a,t)=>{const time=t*a.rate+a.offset,d=cache.duration,tm=a.loop&&d?((time%d)+d)%d:Math.max(0,Math.min(d,time))
    width.value=a.size*.01;points.count=sampleCache(cache,tm,p.array,c.array);p.needsUpdate=c.needsUpdate=true}
  return info
 }
 data=data||glider()
 const source=skeletonClone(data.scene),pivot=new T.Group();root.add(pivot);pivot.add(source)
 pivot.scale.setScalar(data.scale);pivot.position.copy(data.center).multiplyScalar(-data.scale)
 source.traverse(n=>{
  if(n.isBone){info.bones.push(n.name||'Bone');info.boneNodes.push(n)}
  if(n.morphTargetDictionary)for(const [name,index] of Object.entries(n.morphTargetDictionary))info.morphs.push({name,index,mesh:n})
  if(n.isMesh){
    n.castShadow=n.receiveShadow=true
    const count=n.geometry.getAttribute('position')?.count||0
    info.vertices+=count;info.triangles+=Math.floor((n.geometry.index?.count||count)/3)
    const dup=m=>{const c=m.clone();info.materials.add(c);return c}
    n.material=Array.isArray(n.material)?n.material.map(dup):dup(n.material)
    n.userData.fluxOriginal=n.material
  }
 })
 const help=new T.SkeletonHelper(source)
 if(info.bones.length){root.add(help);help.material.depthTest=false;help.renderOrder=99;help.visible=false}
 const mixer=new T.AnimationMixer(source)
 info.mixer=mixer;info.clips=data.animations.map((c,i)=>({name:c.name||'Clip '+i,duration:c.duration,tracks:c.tracks.map(t=>({name:t.name,times:Array.from(t.times)}))}))
 info.parents=info.boneNodes.map(b=>info.boneNodes.indexOf(b.parent))
 const unkeyed=new Map(),delta=new T.Quaternion(),rot=new T.Euler(),offset=new T.Vector3(),scale=new T.Vector3()
 const rootBone=info.boneNodes.find(b=>!b.parent?.isBone),snapshot=b=>({p:b.position.clone(),q:b.quaternion.clone(),s:b.scale.clone()})
 const rest=rootBone&&snapshot(rootBone),zero={p:new T.Vector3(),q:new T.Quaternion(),s:new T.Vector3(1,1,1)}
 const stepped=new Map()
 let last=-1,lastLoop,lastStep,first
 info.update=(a,t)=>{
  // Restore the evaluated pose even when the mixer skips unchanged properties.
  for(const [b,s] of unkeyed){b.position.copy(s.p);b.quaternion.copy(s.q);b.scale.copy(s.s)}
  unkeyed.clear()
  help.visible=!!a.skeleton
  const cfg=a.ue?.AnimSequence||{},step=cfg.Interpolation==='STEP',clip=data.animations[a.clip]
  if(a.clip!==last||lastLoop!==a.loop||step!==lastStep){
   lastLoop=a.loop;lastStep=step;last=a.clip;mixer.stopAllAction()
   if(clip){
    if(step&&!stepped.has(clip)){
     const steppedClip=clip.clone()
     for(const track of steppedClip.tracks)track.setInterpolation(T.InterpolateDiscrete)
     stepped.set(clip,steppedClip)
    }
    const action=mixer.clipAction(step?stepped.get(clip):clip)
    action.reset();action.clampWhenFinished=true;action.setLoop(a.loop?T.LoopRepeat:T.LoopOnce,a.loop?Infinity:1);action.play()
    mixer.setTime(0)
   }
   first=rootBone&&snapshot(rootBone)
  }
  const d=clip?.duration||1,s=a.sectionTime??(t*a.rate+a.offset)
  let at=a.loop?((s%d)+d)%d:Math.max(0,Math.min(d-.00001,s))
  if(a.reverseSection)at=Math.max(0,d-at-.00001)
  if(clip)mixer.setTime(at)
  // FRootMotionReset::ResetRootBoneForRootMotion is evaluated before additive pose tracks.
  if(rootBone&&(cfg.bForceRootLock||cfg.bEnableRootMotion)){
   const pose=cfg.RootMotionRootLock==='ZERO'?zero:cfg.RootMotionRootLock==='ANIM_FIRST_FRAME'?first:rest
   unkeyed.set(rootBone,snapshot(rootBone))
   rootBone.position.copy(pose.p);rootBone.quaternion.copy(pose.q);rootBone.scale.copy(pose.s)
  }
  info.time=at
  for(const track of a.boneTracks||[]){
   const b=info.boneNodes[info.bones.indexOf(track.bone)]
   if(!b)continue
   if(!unkeyed.has(b))unkeyed.set(b,snapshot(b))
   const [x,y,z,rx,ry,rz,sx,sy,sz]=poseAt(track.keys,at),rad=Math.PI/180
   b.position.add(offset.set(x/100,y/100,z/100))
   b.quaternion.multiply(delta.setFromEuler(rot.set(rx*rad,ry*rad,rz*rad)))
   b.scale.multiply(scale.set(sx,sy,sz))
  }
 }
 return info
}
