// Level sequence data is local to its owning level. Times are seconds at the API
// boundary. A section owns its start frame but does not own its end frame.
import {clamp,clone} from './math.js'
export const movieOps=['cameraCut','animationSection','markFrame','boneKey','playbackRange']
const validTime=t=>Number.isFinite(t)&&t>=0&&t<=60
const match=(a,b)=>Math.abs(a-b)<1e-7
const ordered=(a,t=x=>x)=>Array.isArray(a)&&a.length<=2048&&a.every((k,i)=>validTime(t(k))&&(!i||t(a[i-1])<t(k)))
const requireValid=(ok,message)=>{if(!ok)throw Error(message)}
const empty=()=>({cuts:[],clips:[],bones:[],marks:[]})
export function validateMovie(l){
 const m=l.movie
 if(m===undefined)return
 const kind=id=>l.actors.find(a=>a.id===id)?.kind,mesh=id=>['rig','model'].includes(kind(id))
 const clip=c=>Number.isInteger(c)&&c>=0&&c<=500
 requireValid(m&&ordered(m.cuts,k=>k.time)&&m.cuts.every(k=>kind(k.id)==='camera'),'镜头切换需要有效摄影机和有序的时间')
 requireValid(ordered(m.marks),'标记帧无效')
 requireValid(!m.range||(Array.isArray(m.range)&&m.range.length===2&&ordered(m.range)),'播放区间无效')
 const end=new Map()
 requireValid(Array.isArray(m.clips)&&m.clips.length<=512&&m.clips.every(c=>{
   const ok=mesh(c.id)&&clip(c.clip)&&validTime(c.start)&&validTime(c.end)&&c.start<c.end&&(end.get(c.id)??0)<=c.start&&Number.isFinite(c.rate)&&c.rate>0&&c.rate<=32&&validTime(c.offset)&&typeof c.reverse==='boolean'
   end.set(c.id,c.end);return ok
 }),'动画片段需要有效的网格体、片段和不重叠的起止时间')
 const seen=new Set()
 requireValid(Array.isArray(m.bones)&&m.bones.length<=1024&&m.bones.every(b=>{
   const key=JSON.stringify([b.id,b.clip,b.bone])
   if(seen.has(key))return false
   seen.add(key)
   return mesh(b.id)&&clip(b.clip)&&typeof b.bone==='string'&&b.bone.length>0&&b.bone.length<=256&&ordered(b.keys,k=>k[0])&&b.keys.length&&b.keys.every(k=>Array.isArray(k)&&k.length===10&&k.slice(1).every((v,i)=>Number.isFinite(v)&&Math.abs(v)<=1e5&&(i<6||v>0)))
 }),'骨骼变换关键帧无效')
}
export function removeBindings(l,id){
 if(l.movie)for(const k of ['cuts','clips','bones'])l.movie[k]=l.movie[k].filter(b=>b.id!==id)
}
export function editMovie(l,a){
 if(!movieOps.includes(a.op))return false
 const m=l.movie??=empty()
 if(a.op==='cameraCut'){
  m.cuts=m.cuts.filter(c=>!match(c.time,a.from??a.time))
  if(!a.remove){m.cuts=m.cuts.filter(c=>!match(c.time,a.time));m.cuts.push({id:a.id,time:a.time});m.cuts.sort((a,b)=>a.time-b.time)}
 }else if(a.op==='markFrame'){
  m.marks=m.marks.filter(t=>!match(t,a.from??a.time))
  if(!a.remove)m.marks.push(a.time)
  m.marks.sort((a,b)=>a-b)
 }else if(a.op==='animationSection'){
  m.clips=m.clips.filter(c=>c.id!==a.id||!match(c.start,a.from??a.start))
  if(!a.remove)m.clips.push({id:a.id,clip:a.clip??0,start:a.start,end:a.end,rate:a.rate??1,reverse:a.reverse??false,offset:a.offset??0})
  m.clips.sort((a,b)=>a.start-b.start)
 }else if(a.op==='playbackRange'){
  if(a.remove)delete m.range
  else m.range=[a.start,a.end]
 }else{
  const clip=a.clip??0
  let b=m.bones.find(b=>b.id===a.id&&b.clip===clip&&b.bone===a.bone)
  if(!b&&!a.remove){b={id:a.id,clip,bone:a.bone,keys:[]};m.bones.push(b)}
  if(b){
   b.keys=b.keys.filter(k=>!match(k[0],a.from??a.time)&&!match(k[0],a.time))
   if(!a.remove)b.keys.push([a.time,...clone(a.transform)])
   b.keys.sort((a,b)=>a[0]-b[0])
   if(!b.keys.length)m.bones=m.bones.filter(t=>t!==b)
  }
 }
 return true
}
export function sampleMovie(level,actors,t){
 const movie=level.movie
 if(!movie)return
 const camera=movie.cuts.findLast(c=>c.time<=t)?.id
 for(const a of actors.values()){
  if(!['model','rig'].includes(a.kind))continue
  const c=movie.clips.find(c=>c.id===a.id&&t>=c.start&&t<c.end)
  if(c){a.clip=c.clip;a.sectionTime=(t-c.start)*c.rate+c.offset;a.reverseSection=c.reverse;a.loop=true}
  a.boneTracks=movie.bones.filter(b=>b.id===a.id&&b.clip===a.clip)
 }
 return camera
}
export const identityPose=[0,0,0,0,0,0,1,1,1]
export function poseAt(keys,t){
 if(!keys?.length)return identityPose.slice()
 const i=keys.findIndex(k=>k[0]>=t)
 if(i<=0)return (i===0?keys[0]:keys.at(-1)).slice(1)
 const a=keys[i-1],b=keys[i],f=clamp((t-a[0])/(b[0]-a[0]))
 return a.slice(1).map((v,j)=>v+(b[j+1]-v)*f)
}
