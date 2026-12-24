// Semantics from FRichCurve::AutoSetTangents and UE::Curves::WeightedEvalForTwoKeys.
// A knot stores time, value, arrive/leave slopes, mode, optional arrive/leave weights.
import profile from './editor-profile.json' with {type:'json'}
export const curveSettings=profile.curveSettings
// CurveEditor::ConstructYGridLines, FFrameRate::ComputeGridSpacing and FCurveSnapMetrics.
function grid(lo,hi,delta,divisions){
 const lines=[],minor=[]
 const first=Math.floor(lo/delta),last=Math.ceil(hi/delta)
 for(let i=first;i<=last&&lines.length<100;i++){
    lines.push(+(i*delta).toPrecision(12))
    for(let j=1;j<divisions;j++)minor.push(+((i+j/divisions)*delta).toPrecision(12))
 }
 return {delta,lines,minor}
}
export function valueGrid(lo,hi){
 const spacing=(hi-lo)/5,order=10**Math.floor(Math.log10(spacing)),scale=Math.round(spacing/order)
 const base=Math.abs(scale-5)<Math.abs(scale-2)?5:2
 return grid(lo,hi,base**Math.floor(Math.log(scale)/Math.log(base))*order,curveSettings.gridDivisions)
}
export function timeGrid(lo,hi,width){
 const {inputRate,minTick,desiredTick}=curveSettings
 const px=Math.max(1,width)/(hi-lo),desired=desiredTick/px
 const seconds=Math.log(minTick/px)/Math.log(60)>=-.169
 const order=seconds?60**Math.floor(Math.log(desired)/Math.log(60)):1/inputRate
 const bases=seconds?[1,2,5,10,30,60]:[]
 if(!seconds){
   let v=Math.round(inputRate)
   for(;;){
     bases.unshift(v)
     const n=[2,3,5].find(k=>v%k===0)
     if(!n||v<=1)break
     v/=n
   }
 }
 const scale=Math.ceil(desired/order),base=bases.find(x=>x>=scale)||bases.at(-1)
 const steps=seconds?base:Math.ceil(scale/base)*base,delta=steps*order
 const divisor=bases.find(x=>x<base&&base%x===0&&delta*px/(steps/x)>=minTick)
 return grid(lo,hi,delta,divisor?steps/divisor:0)
}
export const snapInput=t=>Math.round(t*curveSettings.inputRate)/curveSettings.inputRate
export function snapOutput(v,grid){
 return [...grid.lines,...grid.minor].reduce((best,y)=>Math.abs(y-v)<Math.abs(best-v)?y:best,grid.lines[0]??v)
}
export function slopeAt(points,i,side=1){
 const p=points[i],s=p[side<0?2:3]
 if(s!=null)return s
 const n=points.length-1,a=points[Math.max(0,i-1)],b=points[Math.min(n,i+1)]
 if(p[4]==='linear'||p[4]==='step')return 0
 if(['auto','smart'].includes(p[4])&&(!i||i===n))return 0
 if(i&&i<n&&p[4]!=='auto'){
    if((p[1]-a[1])*(b[1]-p[1])<=0)return 0
    if(p[4]==='smart'){
      const d=(p[1]-a[1])/(p[0]-a[0]),e=(b[1]-p[1])/(b[0]-p[0])
      return 2*d*e/(d+e)
    }
 }
 return (b[1]-a[1])/Math.max(1e-8,b[0]-a[0])
}
function bezier(a,b,c,d,u){
 const v=1-u
 return a*v*v*v+3*b*u*v*v+3*c*v*u*u+d*u*u*u
}
export function weightedAt(a,b,u,m,n){
 const d=b[0]-a[0]
 const x=a[6]==null?d/3:a[6]/Math.hypot(1,m),y=b[5]==null?d/3:b[5]/Math.hypot(1,n)
 const l=x/d,r=1-y/d
 // Split the cubic into monotone intervals. UE selects the largest in-range root.
 const A=1+3*(l-r),B=2*(r-2*l),C=l,D=B*B-4*A*C
 const cuts=[0,1]
 if(D>=0){
   for(const t of Math.abs(A)<1e-12?[-C/B]:[(-B-Math.sqrt(D))/(2*A),(-B+Math.sqrt(D))/(2*A)])if(t>0&&t<1)cuts.push(t)
   cuts.sort((a,b)=>a-b)
 }
 const f=t=>bezier(0,l,r,1,t)-u
 for(let j=cuts.length-1;j>0;j--){
   let lo=cuts[j-1],hi=cuts[j],v=f(lo)
   if(Math.abs(f(hi))<1e-12){u=hi;break}
   if(v*f(hi)>0)continue
   for(let i=0;i<36;i++){
     const t=(lo+hi)/2
     if(f(t)*v>0)lo=t;else hi=t
   }
   u=(lo+hi)/2;break
 }
 return bezier(a[1],a[1]+m*x,b[1]-n*y,b[1],u)
}
// SNiagaraDataInterfaceCurveEditor::InitializeView
export function bounds(points){
 const range=i=>{
  const a=points.map(p=>p[i])
  let min=a.length?Math.min(...a):0,max=a.length?Math.max(...a):1
  if(Math.abs(min-max)<1e-7){
    if(min>=0&&min<=1){min=0;max=1}else{min-=.5;max+=.5}
  }
  const pad=(max-min)*curveSettings.padding
  return [min-pad,max+pad]
 }
 return [...range(0),...range(1)]
}
// SNiagaraCurveKeySelector::NavigateToAdjacentKey / GetOrderedActiveCurveModelIds.
// The tree selection restricts navigation. With no selected keys both arrows
// choose the first key on the active curve, even when travelling backwards.
export function adjacentKey(counts,axis,selection,direction,axes=[]){
 const active=axes.length?axes:counts.map((_,i)=>i)
 if(!active.includes(axis))axis=active.at(-1)
 if(!selection.length)return counts[axis]?[axis,0]:null
 const j=direction>0?Math.max(...selection)+1:Math.min(...selection)-1
 if(j>=0&&j<counts[axis])return [axis,j]
 const start=active.indexOf(axis)
 for(let i=1;i<=active.length;i++){
   const next=active[(start+direction*i+active.length)%active.length]
   if(counts[next])return [next,direction>0?0:counts[next]-1]
 }
 return null
}
export function adjacentAxis(count,axes,direction){
 if(!axes.length)return 0
 const edge=direction>0?Math.max(...axes):Math.min(...axes)
 return (edge+direction+count)%count
}
// SNiagaraCurveKeySelector::AddKeyClicked uses the last selected key in time order.
export function nextPoint(points,indices=[]){
 const i=indices.length?Math.max(...indices):points.length-1
 if(!points.length)return [0,0,null,null,'auto']
 const p=points[i]
 if(points.length===1)return [p[0]+1,p[1],null,null,'auto']
 const pair=points[i+1],v=j=>pair?(p[j]+pair[j])/2:2*p[j]-points[i-1][j]
 return [v(0),v(1),null,null,'auto']
}
export function flipPoints(points,axis){
 const values=points.map(p=>p[axis]),mirror=Math.min(...values)+Math.max(...values)
 return points.map(p=>{
   const q=[...p];q[axis]=mirror-q[axis]
   if(q.length>2){
     q[2]=p[axis?2:3]==null?null:-p[axis?2:3]
     q[3]=p[axis?3:2]==null?null:-p[axis?3:2]
     if(q.length>5&&!axis){q[5]=p[6]??null;q[6]=p[5]??null}
   }
   return q
 }).sort((a,b)=>a[0]-b[0])
}
export function toggleWeights(points,i){
 const p=points[i]
 if(p[5]!=null||p[6]!=null){p.length=5;return}
 const a=slopeAt(points,i,-1),b=slopeAt(points,i,1)
 p[2]=a;p[3]=b;p[4]=a===b?'user':'break'
 p[5]=i?(p[0]-points[i-1][0])*Math.hypot(1,a)/3:null
 p[6]=i<points.length-1?(points[i+1][0]-p[0])*Math.hypot(1,b)/3:null
}
