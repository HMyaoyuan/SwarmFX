import * as T from 'three/webgpu'
import {meshMaterial,clock} from './materials.js'

// Offscreen material previews use the stage's GPU and the graph compiler.
// A single target services visible thumbnails, with at most one pending read.
export function expressionPreviews(renderer,textures){
 const side=128,cam=new T.OrthographicCamera(-1,1,1,-1,.1,10),scene=new T.Scene()
 const quad=new T.Mesh(new T.PlaneGeometry(2,2))
 scene.add(quad);cam.position.z=2
 const cache=new Map()
 let target,graph,tiles=[],pending=false,textureCount=-1,position=0
 function clear(){
  for(const m of cache.values())m.dispose()
  cache.clear()
 }
 function set(m,els){
  clear();graph=m;tiles=Array.from(els);position=0
  if(!tiles.length&&target){target.dispose();target=null}
  for(const el of tiles){
   el.onpointermove=e=>{
    const r=el.getBoundingClientRect(),x=Math.floor((e.clientX-r.x)*side/r.width),y=Math.floor((e.clientY-r.y)*side/r.height)
    const rgba=el.getContext('2d').getImageData(x,y,1,1).data
    el.title='UV ('+(x/side).toFixed(3)+', '+(y/side).toFixed(3)+')   sRGB '+Array.from(rgba).join(', ')
   }
  }
 }
 function tick(t){
  if(!tiles.length||pending)return
  if(textures.size!==textureCount){
   textureCount=textures.size;clear();for(const el of tiles)el.drawn=false
  }
  let el
  const now=performance.now()
  for(let i=0;i<tiles.length;i++){
   const item=tiles[position++%tiles.length]
   if(!item.isConnected||item.failed||item.drawn&&(!item.live||now-item.drawn<120))continue
   const r=item.getBoundingClientRect()
   if(!r.width||r.right<0||r.left>innerWidth||r.bottom<0||r.top>innerHeight)continue
   el=item;break
  }
  if(!el)return
  const id=el.dataset.mnPreview
  try{
   if(!cache.has(id)){
    const nodes=graph.nodes.map(n=>n.type==='Output'?{...n,inputs:{base:id}}:n)
    const mat=meshMaterial({...graph,nodes,shading:'unlit',blend:'opaque',doubleSided:true},textures,false,1,false)
    mat.toneMapped=false;mat.wireframe=false;mat.fog=false
    const isLive=key=>{
     const n=nodes.find(n=>n.id===key.split('.')[0])
     return n&&(['Time','Panner'].includes(n.type)||Object.values(n.inputs).some(isLive))
    }
    el.live=isLive(id);cache.set(id,mat)
   }
   quad.material=cache.get(id);clock.value=t
   target??=new T.RenderTarget(side,side,{colorSpace:T.SRGBColorSpace,depthBuffer:false})
   const prev=renderer.getRenderTarget()
   try{renderer.setRenderTarget(target);renderer.render(scene,cam)}finally{renderer.setRenderTarget(prev)}
   pending=true;el.drawn=now
   renderer.readRenderTargetPixelsAsync(target,0,0,side,side).then(px=>{
    if(!el.isConnected)return
    const ctx=el.getContext('2d',{willReadFrequently:true})
    const pixels=new Uint8ClampedArray(px.buffer,px.byteOffset,side*side*4)
    ctx.putImageData(new ImageData(pixels,side,side),0,0)
   }).catch(err=>{el.failed=true;el.title=err.message}).finally(()=>{pending=false})
  }catch(err){el.failed=true;el.title=err.message}
 }
 return {tick,set}
}
