const object=v=>{
 if(!Array.isArray(v))return v||{}
 const obj=Object.create(null)
 for(let i=0;i<v.length;i+=2)if(typeof v[i]==='string')obj[v[i]]=v[i+1]
 return obj
}
function geoTuples(input){
 const attrs=object(object(input).attributes).pointattributes||[]
 const lists={}
 for(const item of attrs){
  const name=object(item[0]).name,d=object(item[1]),val=object(d.values)
  if(val.tuples)lists[name]=val.tuples
  else if(val.arrays&&val.arrays[0]){const flat=val.arrays[0],stride=+d.size||3;lists[name]=Array.from({length:flat.length/stride},(_,i)=>flat.slice(i*stride,(i+1)*stride))}
 }
 if(!lists.P)throw Error('需要带 P 点属性的 Houdini ASCII .geo')
 return lists.P.map((p,i)=>({P:p,Cd:lists.Cd?.[i],id:lists.id?.[i]?.[0]??i}))
}
export function readPointCache(data,ext='hjson'){
 const h=data.header||{},names=h.attrib_name||h.attrib_names||h.attribname||h.attribute_names||['P','Cd','id'],sizes=h.attrib_size||h.attrib_sizes||h.attribsize||h.attribute_sizes||[3,3,1]
 const index=new Map()
 let cursor=0
 for(let i=0;i<names.length;i++){
  const n=Number(sizes[i]||1);index.set(names[i],[cursor,n]);cursor+=n
 }
 const get=(row,name)=>{
  if(!Array.isArray(row))return row[name]
  const range=index.get(name)
  if(!range)return
  const [k,n]=range
  if(k>=row.length)return
  if(Array.isArray(row[names.indexOf(name)]))return row[names.indexOf(name)]
  return n===1?row[k]:row.slice(k,k+n)
 }
 const frames=ext==='geo'?[{time:0,points:geoTuples(data)}]:data.cache_data?.frames||data.frames||(data.points?[{time:0,points:data.points}]:null)
 if(!Array.isArray(frames)||!frames.length||frames.length>10000)throw Error('未找到 Houdini Point Cache 帧')
 let samples=0,cap=0
 const out=frames.map((f,i)=>{
  const raw=f.frame_data||f.points||f.data
  if(!Array.isArray(raw)||!raw.length)throw Error('帧 '+i+' 缺少采样')
  const rows=typeof raw[0]==='number'?Array.from({length:raw.length/cursor},(_,j)=>raw.slice(j*cursor,(j+1)*cursor)):raw
  samples+=rows.length;if(samples>4000000)throw Error('缓存超过 400 万次采样，请拆分缓存')
  cap=Math.max(cap,rows.length)
  const points=rows.map((row,j)=>{
   const p=get(row,'P')||get(row,'position'),c=get(row,'Cd')||get(row,'color')||[.17,.73,1]
   if(!Array.isArray(p)||p.length<3||!p.slice(0,3).every(Number.isFinite))throw Error('未找到有效的 P 三维坐标')
   const id=Number(get(row,'id')??j)
   if(!Number.isFinite(id)||!Array.isArray(c)||c.length<3||!c.slice(0,3).every(Number.isFinite))throw Error('点缓存 id 或颜色无效')
   return {id,p,c}
  }).sort((a,b)=>a.id-b.id)
  if(points.some((p,i)=>i&&p.id===points[i-1].id))throw Error('同一帧点 ID 不能重复')
  const time=Number(f.time??i/(h.fps||24))
  if(!Number.isFinite(time))throw Error('无效缓存时间')
  return {time,points}
 }).sort((a,b)=>a.time-b.time)
 if(out.some((f,i)=>i&&f.time===out[i-1].time))throw Error('缓存帧时间不能重复')
 const start=out[0].time
 for(const frame of out)frame.time-=start
 return {frames:out,cap,samples,duration:out.at(-1).time}
}
export function sampleCache(cache,t,positions,colors){
 let lo=0,hi=cache.frames.length-1
 while(lo<hi){const mid=(lo+hi+1)>>1;if(cache.frames[mid].time<=t)lo=mid;else hi=mid-1}
 const a=cache.frames[lo],b=cache.frames[lo+1]||a,u=Math.max(0,Math.min(1,(t-a.time)/(b.time-a.time||1)))
 let j=0
 for(let i=0;i<a.points.length;i++){
  const p=a.points[i]
  while(j<b.points.length&&b.points[j].id<p.id)j++
  const q=b.points[j]?.id===p.id?b.points[j]:p
  for(let k=0;k<3;k++){
    positions[3*i+k]=p.p[k]+(q.p[k]-p.p[k])*u
    const c=Number(p.c[k]??1)
    colors[3*i+k]=Math.max(0,c+(Number(q.c[k]??1)-c)*u)
  }
 }
 return a.points.length
}
