import {editorURL} from './editor-url.js'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import {DataTexture,FloatType,HalfFloatType,RGBAFormat,LinearSRGBColorSpace,EquirectangularReflectionMapping,LinearFilter,DataUtils} from 'three/webgpu'
// Retain linear HDR for the PBR scene and a display-referred copy for the
// Niagara 2D backdrop. The preview floor, sun and sky are independent.
let pixels,width,height,texture=null
export const previewImage=()=>texture
export function decodeEnvironment(buffer,local=false){
 const hdr=new HDRLoader().setDataType(FloatType).parse(buffer)
 if(hdr.width!==2*hdr.height||hdr.width>4096)throw Error('无效的全景图')
 const linear=hdr.data,half=new Uint16Array(linear.length),display=new Uint8ClampedArray(linear.length)
 // The photographed sun is very bright. Preserve a high range for reflections
 // without double-counting direct sunlight from the editor preview rig.
 const white=local?[1,1,1]:[.83,.96,1.18]
 for(let i=0;i<linear.length;i+=4){
  const peak=Math.max(linear[i],linear[i+1],linear[i+2])
  const k=local?1:Math.min(1,8/Math.max(.001,peak))
  for(let j=0;j<3;j++){
   const radiance=linear[i+j]*k*white[j],v=radiance*2.35
   half[i+j]=DataUtils.toHalfFloat(radiance)
   display[i+j]=255*Math.pow(Math.max(0,v*(2.51*v+.03)/(v*(2.43*v+.59)+.14)),1/2.2)
  }
  half[i+3]=0x3c00;display[i+3]=255
 }
 const t=new DataTexture(half,hdr.width,hdr.height,RGBAFormat,HalfFloatType)
 t.name=local?'Local preview':'Quadrangle Sunny · Poly Haven'
 t.colorSpace=LinearSRGBColorSpace;t.mapping=EquirectangularReflectionMapping
 t.flipY=true;t.magFilter=t.minFilter=LinearFilter;t.needsUpdate=true
 texture?.dispose()
 texture=t;pixels=display;width=hdr.width;height=hdr.height
 return t
}
export async function loadAppearance(redraw){
 const base='http://127.0.0.1:4841/'
 const load=async url=>{
   const response=await fetch(url,{credentials:'omit',redirect:'error',signal:AbortSignal.timeout(15000)})
   if(!response.ok)throw Error('环境资源未加载 '+response.status)
   return response
 }
 if(['127.0.0.1:4838','127.0.0.1:4827'].includes(editorURL.host)||editorURL.hostname==='127.0.0.1'&&document.getElementById('fluxStyle')?.textContent.includes('/*LOCAL_SLATE_'+'BEGIN*/')){
  load(base+'editor.css').then(r=>r.text()).then(css=>{
    if(/@import|https?:|javascript:|expression\(/i.test(css))return
    const style=document.createElement('style');style.textContent=css;document.head.append(style)
  }).catch(()=>{})
  try{decodeEnvironment(await (await load(base+'preview.hdr')).arrayBuffer(),true);redraw();return}catch{}
 }
 try{
  const entry=document.getElementById('swarmfx-hdr')
  const buf=entry?Uint8Array.from(atob(entry.textContent),c=>c.charCodeAt(0)).buffer:await (await load(new URL('assets/quadrangle_sunny_1k.hdr',editorURL))).arrayBuffer()
  decodeEnvironment(buf);redraw()
 }catch(e){console.warn('HDR 环境加载失败，使用默认光源',e.message)}
}
export function courtyard(g,w,h,cam,scene){
 if(!pixels)return false
 const img=g.createImageData(w,h),dst=img.data,f=Math.max(w,h)*.58*cam.zoom,pitch=cam.pitch-.32,sp=Math.sin(pitch),cp=Math.cos(pitch),sin=Math.sin(cam.roll),cos=Math.cos(cam.roll)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
   const dx=(x-w*.5-cam.panX)/f,dy=(h*.5-y+cam.panY)/f
   const u=dx*cos+dy*sin,v=dy*cos-dx*sin,z=cp+sp*v,alt=cp*v-sp
   const sx=((Math.atan2(u,z)+cam.yaw)/(2*Math.PI)+1.5)%1
   const sy=.5-Math.atan2(alt,Math.hypot(u,z))/Math.PI
   const k=4*(Math.min(height-1,Math.floor(sy*height))*width+Math.floor(sx*width)),i=4*(x+y*w)
   const r=Math.hypot(dx,dy),ground=alt<0&&-alt/Math.hypot(u,z)>.16+scene.ground*.02
   for(let j=0;j<3;j++)dst[i+j]=scene.brightness*(ground?193-Math.min(34,r*23)+Math.min(10,(-alt-.3)*14):pixels[k+j])
   dst[i+3]=255
 }
 g.putImageData(img,0,0)
 return true
}
