import * as T from 'three/webgpu'
import {meshMaterial} from './materials.js'
import {instantiate,loadAsset} from './content.js'
import {createCPU} from './cpu.js'
import {previewImage} from './environment.js'
import {camera} from './gpu.js'
const size=192
export function assetThumbnails(renderer,textures){
 const scene=new T.Scene(),view=new T.PerspectiveCamera(35,1,.01,500)
 const key=new T.DirectionalLight('#fff5ea',3.5),edge=new T.DirectionalLight('#aecbff',3.2)
 key.position.set(4,6,4);edge.position.set(-4,3,-2)
 scene.background=new T.Color('#313338')
 scene.add(key,edge,new T.HemisphereLight(0xeaf3ff,0x564e46,1.8))
 scene.environmentIntensity=1.1
 const sphere=new T.SphereGeometry(1,64,40),card=new T.PlaneGeometry(2,2),cache=new Map(),cpu=createCPU()
 let target,queue=Promise.resolve(),lastProject=null
 async function frame(obj){
  const bounds=new T.Box3().setFromObject(obj),center=bounds.getCenter(new T.Vector3())
  const radius=obj.geometry===sphere||obj.geometry===card?1:Math.max(.1,bounds.getSize(new T.Vector3()).length()*.5)
  view.position.set(.65,.45,1.4).normalize().multiplyScalar(radius*3.56).add(center);view.lookAt(center)
  if(obj.geometry===card)obj.quaternion.copy(view.quaternion)
  scene.background.set(obj.geometry===card?'#16191f':'#313338')
  target??=new T.RenderTarget(size,size,{colorSpace:T.SRGBColorSpace})
  scene.environment=previewImage()
  const prev=renderer.getRenderTarget()
  scene.add(obj)
  try{renderer.setRenderTarget(target);renderer.render(scene,view)}
  finally{renderer.setRenderTarget(prev);scene.remove(obj)}
  const raw=await renderer.readRenderTargetPixelsAsync(target,0,0,size,size)
  const pixels=new Uint8ClampedArray(raw.buffer,raw.byteOffset,size*size*4)
  if(renderer.backend.isWebGPUBackend)return new ImageData(pixels,size,size)
  const inverted=new Uint8ClampedArray(pixels.length),stride=4*size
  for(let i=0;i<size;i++)inverted.set(pixels.subarray(i*stride,(i+1)*stride),(size-1-i)*stride)
  return new ImageData(inverted,size,size)
 }
 async function draw(el,p){
  const ctx=el.getContext('2d'),{thumb:kind,key:id}=el.dataset,w=p.production
  const asset=w.assets.find(a=>a.id===id)
  if(kind==='fx'){
   const cam={...camera(),pitch:.36,zoom:.79}
   cpu.draw(ctx,{...p,quality:Math.min(p.quality,.48)},p.duration*.42,cam,size,size,1,1/60,1,null)
  }else if(kind==='level'){
   const l=w.levels.find(a=>a.id===id),c=document.querySelector('#wdCanvas')
   if(w.level===id&&c.width>1&&c.height>1&&document.querySelector('#desk')?.dataset.mode==='level'&&!document.querySelector('#desk').hidden){
    const d=Math.min(c.width,c.height)
    ctx.drawImage(c,(c.width-d)/2,(c.height-d)/2,d,d,0,0,size,size)
   }else{
    const grp=new T.Group(),g=new T.SphereGeometry(.14,12,8),mats=[]
    for(const a of l.actors.filter(a=>a.visible&&a.kind!=='floor')){
     const mat=new T.MeshBasicMaterial({color:a.color}),obj=new T.Mesh(g,mat);mats.push(mat)
     obj.position.set(a.x/100,a.z/100,-a.y/100);grp.add(obj)
    }
    try{ctx.putImageData(await frame(grp),0,0)}finally{g.dispose();mats.forEach(m=>m.dispose())}
   }
  }else if(kind==='mat'){
   const graph=w.materials.find(m=>m.id===id),maps=new Map(textures)
   for(const n of graph.nodes)if(n.type==='TextureSample'&&n.value&&!maps.has(n.value)){
    const source=w.assets.find(a=>a.id===n.value);if(source)maps.set(n.value,(await loadAsset(source)).texture)
   }
   const mat=meshMaterial(graph,maps,false,1,false)
   const shape=graph.library&&!['Shield','Fresnel','Dissolve'].includes(graph.library)?card:sphere
   try{ctx.putImageData(await frame(new T.Mesh(shape,mat)),0,0)}finally{mat.dispose()}
  }else if(kind==='texture'){
   const media=await loadAsset(asset),image=media.canvas||media.texture.image,r=size/Math.max(image.width,image.height)
   ctx.drawImage(image,(size-image.width*r)/2,(size-image.height*r)/2,image.width*r,image.height*r)
  }else if(kind==='cache'){
   const cache=(await loadAsset(asset)).cache,sample=cache.frames[Math.floor(cache.frames.length/2)].points
   const box=new T.Box3(),v=new T.Vector3()
   for(const item of sample)box.expandByPoint(v.fromArray(item.p))
   const c=box.getCenter(new T.Vector3()),s=size*.85/Math.max(.01,box.getSize(v).length())
   for(const item of sample){ctx.fillStyle=new T.Color(...item.c).getStyle();ctx.fillRect(size*.5+(item.p[0]-c.x)*s,size*.5-(item.p[1]-c.y)*s,3,3)}
  }else{
   const item=instantiate(asset?await loadAsset(asset):null)
   try{ctx.putImageData(await frame(item.root),0,0)}finally{item.materials.forEach(m=>m.dispose());if(!asset)item.root.traverse(o=>o.geometry?.dispose())}
  }
 }
 return {populate(panel,p){
  if(p!==lastProject){cache.clear();lastProject=p;cpu.dispose()}
  for(const el of panel.querySelectorAll('[data-thumb]')){
   const key=el.dataset.thumb+'-'+el.dataset.key+'-'+(previewImage()?.name||'')
   const render=async()=>{
    if(!el.isConnected)return
    if(cache.has(key))el.getContext('2d').putImageData(cache.get(key),0,0)
    else{
     await draw(el,p)
     if(el.isConnected&&p===lastProject&&cache.size<100)cache.set(key,el.getContext('2d').getImageData(0,0,size,size))
    }
    el.dataset.ready='true'
   }
   queue=queue.then(render).catch(e=>{el.title=e.message;el.dataset.ready='error';const c=el.getContext('2d');c.font='20px sans-serif';c.fillStyle='#ddd';c.fillText('预览不可用',42,100)})
  }
  return queue
 }}
}
