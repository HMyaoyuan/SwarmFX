// Repack offline from the shipped archives or pass the two pinned source folders.
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {createNoise4D} from 'simplex-noise'
import {unzipSync,zipSync} from 'fflate'
import {folders,textures} from './src/vfx-catalog.js'
const dir='resources/vfx/',size=512,pi=Math.PI*2,clamp=x=>Math.min(1,Math.max(0,x))
let seed=73492618
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
const noise=createNoise4D(random),points=Array.from({length:49},()=>[.08+.84*random(),.08+.84*random()])
function fields(){
 const data={},potential=new Float32Array(size*size)
 for(const t of textures)if(t.source==='SwarmFX')data[t.key]=new Uint8ClampedArray(size*size*4)
 const write=(key,i,v,a=1,g=v,b=v)=>data[key].set([v*255,g*255,b*255,a*255],4*i)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const u=(x+.5)/size,v=(y+.5)/size,i=y*size+x,dx=u*2-1,dy=v*2-1,r=Math.hypot(dx,dy)
  const a=Math.sin(pi*u),b=Math.cos(pi*u),c=Math.sin(pi*v),d=Math.cos(pi*v)
  const n=(f,h=f)=>noise(f*a,f*b,h*c,h*d)
  let cloud=0,turb=0,streaks=0
  for(let f=1;f<=8;f*=2){
   const value=n(f)
   cloud+=value/f;turb+=Math.abs(value)/f;streaks+=n(5*f,.55*f)/f
  }
  potential[i]=n(.85)+.22*n(1.7)
  write('Clouds',i,.5+cloud*.56);write('Turbulence',i,turb*1.07);write('Streaks',i,.5+streaks*.57)
  let near=10,far=10
  const px=u*7,py=v*7
  for(let cy=Math.floor(py)-1;cy<=Math.floor(py)+1;cy++)for(let cx=Math.floor(px)-1;cx<=Math.floor(px)+1;cx++){
   const [ox,oy]=points[(cy+7)%7*7+(cx+7)%7],dist=Math.hypot(px-cx-ox,py-cy-oy)
   if(dist<near){far=near;near=dist}else far=Math.min(far,dist)
  }
  write('Cells',i,near);write('Cracks',i,Math.exp((near-far)*24))
  write('SoftDisc',i,1,clamp(1-r*r)**3);write('SoftRing',i,1,Math.exp(-((r-.73)**2)*440))
  write('BeamMask',i,1,.64*Math.exp(-dy*dy*220)+.36*clamp(1-Math.abs(dy))**3)
  write('TrailMask',i,1,Math.sin(v*Math.PI)**4*clamp(u*15)*clamp(1-u)**.67)
  write('Ramp',i,u);write('Radial',i,1-r)
 }
 const at=(x,y)=>potential[((y+size)%size)*size+(x+size)%size]
 for(let y=0;y<size;y++)for(let x=0;x<size;x++)
  write('Flow',y*size+x,.5+7*(at(x,y+1)-at(x,y-1)),1,.5-7*(at(x+1,y)-at(x-1,y)),0)
 // 4 x 4 top-left-first flipbook. Disturb the radial front with angular harmonics.
 const atlas=data.ShockAtlas=new Uint8ClampedArray(1024*1024*4)
 for(let frame=0;frame<16;frame++)for(let y=0;y<256;y++)for(let x=0;x<256;x++){
  const u=(x-127.5)/128,v=(y-127.5)/128,r=Math.hypot(u,v),theta=Math.atan2(v,u)
  const t=(frame+.5)/16,front=.105+.75*(1-(1-t)**2)
  const jitter=.025*Math.sin(7*theta+t*4)+.033*Math.sin(15*theta-4*t)+.015*Math.cos(35*theta+t*3)
  const dist=r-front-jitter,band=Math.exp(-(dist**2)/(.0016+.007*t))
  const glow=Math.exp(-(r**2)*8)*(1-t)**3
  const rays=Math.max(0,Math.cos(24*theta+Math.sin(7*theta)))**5*Math.exp(-(dist**2)*30)
  const alpha=clamp((.95*band+glow+.4*rays)*(1-t*t)*clamp((1-r)*14))
  atlas.set([255,255,255,255*alpha],((Math.floor(frame/4)*256+y)*1024+frame%4*256+x)*4)
 }
 return data
}
const generated=fields(),manifest={},sha=png=>createHash('sha256').update(png).digest('hex')
const previous=fs.existsSync(dir+'hashes.json')?JSON.parse(fs.readFileSync(dir+'hashes.json','utf8')):{}
for(const folder of Object.keys(folders)){
 const path=dir+folder+'.zip',old=fs.existsSync(path)?unzipSync(fs.readFileSync(path)):{},pack={}
 for(const t of textures.filter(t=>t.folder===folder)){
  const key=t.key,file=key+'.png',input=t.source==='Kenney'?process.argv[2]:process.argv[3]
  let png
  if(generated[key]){
   const canvas=createCanvas(t.size,t.size),ctx=canvas.getContext('2d'),im=ctx.createImageData(t.size,t.size)
   im.data.set(generated[key]);ctx.putImageData(im,0,0);png=canvas.toBuffer('image/png')
  }else{
   png=input?fs.readFileSync(input+'/'+file):old[file]
   if(previous[key]&&previous[key]!==sha(png))throw Error('Unexpected upstream change: '+file)
  }
  const img=await loadImage(Buffer.from(png))
  if(img.width!==t.size||img.height!==t.size)throw Error(file)
  const ctx=createCanvas(96,96).getContext('2d')
  ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,96,96)
  const bytes=ctx.getImageData(0,0,96,96).data
  for(let i=0;i<bytes.length;i+=4){
   if(t.channel!=='A')bytes[i+3]=bytes[i]
   bytes[i]=bytes[i+1]=bytes[i+2]=255
  }
  pack[file]=[png,{level:0}];pack[key+'.rgba']=new Uint8Array(bytes.buffer)
  manifest[key]=sha(png)
 }
 const zip=zipSync(pack,{mtime:new Date(2020,0,1),level:8})
 fs.writeFileSync(path,zip);console.log(folder,Object.keys(pack).length/2,zip.length)
}
fs.writeFileSync(dir+'hashes.json',JSON.stringify(manifest,null,2)+'\n')
