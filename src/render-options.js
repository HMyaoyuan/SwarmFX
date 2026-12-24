import {activeLevel} from './authoring.js'

export const renderLimits={maxFrames:12,minSide:64,maxSide:1920,maxPixels:16777216}
export function renderOptions(project,args){
 const level=activeLevel(project.production),fps=project.sequence.fps
 const {view='level',camera='cuts',width=960,height=540}=args
 if(!['level','particles'].includes(view))throw Error('view must be level or particles')
 if(typeof camera!=='string'||!['cuts','editor'].includes(camera)&&!level.actors.some(a=>a.id===camera&&a.kind==='camera'))throw Error('Unknown camera. Read the project summary for camera IDs.')
 if(view==='particles'&&args.camera!==undefined)throw Error('camera applies only to the level view')
 const {maxFrames,minSide,maxSide,maxPixels}=renderLimits
 if(![width,height].every(n=>Number.isInteger(n)&&n>=minSide&&n<=maxSide))throw Error('Frame width and height must each be 64–1920')
 if(args.times!==undefined&&args.frames!==undefined)throw Error('Specify seconds or frame numbers, not both')
 const frames=args.frames!==undefined,values=frames?args.frames:args.times??[0]
 if(!Array.isArray(values)||!values.length||values.length>maxFrames)throw Error('Choose 1–12 samples')
 const times=values.map(n=>{
  if(!Number.isFinite(n)||n<0||frames&&!Number.isInteger(n))throw Error('Invalid sample. Use non-negative seconds or integer frames.')
  const time=frames?n/fps:n
  if(time>project.duration)throw Error('Time exceeds the project duration of '+project.duration+' seconds')
  return time
 })
 const cols=Math.min(3,times.length===4?2:times.length),rows=Math.ceil(times.length/cols)
 if(width*cols*(height+24)*rows>maxPixels)throw Error('Contact sheet too large. Reduce the dimensions or use fewer samples.')
 return {view,camera,width,height,times,cols,rows,fps}
}
export function metrics(rgba){
 let white=0,black=0,total=0
 const count=rgba.length/4
 for(let i=0;i<rgba.length;i+=4){
  const r=rgba[i],g=rgba[i+1],b=rgba[i+2]
  white+=Math.min(r,g,b)>=250;black+=Math.max(r,g,b)<=5
  total+=.2126*r+.7152*g+.0722*b
 }
 const pct=n=>+(n/count*100).toFixed(3)
 return {nearWhitePct:pct(white),nearBlackPct:pct(black),meanLuma:+(total/count).toFixed(2)}
}
