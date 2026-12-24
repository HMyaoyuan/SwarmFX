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
 if(args.around!==undefined){
  const center=args.around,last=Math.floor(project.duration*fps)
  if(args.times!==undefined||args.frames!==undefined||!Number.isInteger(center)||center<0||center>last)throw Error('Use --around with one valid project frame instead of --frame or --time')
  args={...args,frames:[-2,-1,0,1,2].map(d=>center+d).filter(f=>f>=0&&f<=last)}
 }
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
 if(args.compare!==undefined&&width*2*(height+24)*times.length>maxPixels)throw Error('Comparison too large. Reduce frame size or sample count.')
 if(width*cols*(height+24)*rows>maxPixels)throw Error('Contact sheet too large. Reduce the dimensions or use fewer samples.')
 return {view,camera,width,height,times,cols,rows,fps}
}
export function videoOptions(project,args){
 if(args.compare!==undefined||args.around!==undefined)throw Error('Layer comparisons and --around require PNG output')
 if(args.frames!==undefined||args.times!==undefined)throw Error('Choose --range for MP4 or --time/--frame for PNG')
 const opts=renderOptions(project,args),fps=args.fps??opts.fps
 if(!Number.isInteger(fps)||fps<1||fps>240)throw Error('Video fps must be an integer from 1 to 240')
 if(opts.width%2||opts.height%2)throw Error('MP4 width and height must be even')
 const pair=args.range
 if(!Array.isArray(pair)||pair.length!==2||!pair.every(Number.isFinite)||pair[0]<0||pair[0]>=pair[1]||pair[1]>project.duration)throw Error('Use --range START:END in seconds within the project duration')
 const [start,end]=pair,count=Math.max(1,Math.ceil((end-start)*fps-1e-8))
 return {...opts,videoFps:fps,times:Array.from({length:count},(_,i)=>start+i/fps)}
}
export function inspectOptions(project,args){
 const {time,frame,emitter,samples=1}=args
 if(time!==undefined&&frame!==undefined)throw Error('Use either --time or --frame')
 if(emitter!==undefined&&!project.emitters.some(e=>e.id===emitter))throw Error('Unknown emitter. Use read --summary for ids.')
 if(!Number.isInteger(samples)||samples<0||samples>8)throw Error('Use 0–8 samples per emitter')
 for(const key of ['particles','performance'])if(args[key]!==undefined&&typeof args[key]!=='boolean')throw Error(key+' must be a boolean')
 const opts=renderOptions(project,{view:'particles',...(frame!==undefined?{frames:[frame]}:{times:[time===undefined?0:time]})})
 const performance=!!args.performance,particles=args.particles??!performance
 if(!particles&&!performance)throw Error('Choose particles or performance')
 return {...opts,particles,performance,emitter,samples}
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
