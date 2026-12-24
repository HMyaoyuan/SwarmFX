// Editable normalized Hermite knots. Slopes are values per unit time.
const key=(t,y,s=0)=>[t,y,s,s]
const linear=(a,b)=>({type:'linear',points:[[0,a],[1,b]]})
const smooth=(...points)=>({type:'smooth',points})
export const curveTemplates={
 LinearRampUp:linear(0,1),LinearRampDown:linear(1,0),
 DropOff:smooth([0,1,0,0,'linear'],key(.700852,1,-.0405182),key(1,0,-8.00890064)),
 EaseIn:smooth(key(0,0,4.178524),key(.20422022,.62282062,1.1179204),key(1,1,.02238598)),
 PulseOut:smooth(key(0,0,9.072481),key(.14076732,.98466045,-2.524905),key(1,0,-.0405182)),
 SmoothRampUp:smooth(key(0,0),key(1,1)),SmoothRampDown:smooth(key(0,1),key(1,0)),
 RampUpDown:smooth(key(0,0),key(.5,1),key(1,0))
}
export const keyModes={smart:'智能自动',auto:'自动',user:'用户',break:'断开',linear:'线性',step:'常量'}
export const keyShortcuts=[...Object.keys(keyModes),'flatten']
export function editKeyMode(points,i,mode){
 if(!points[i]||!(Object.hasOwn(keyModes,mode)||mode==='flatten'))throw Error('请选择关键帧')
 const a=points[i],p=points[Math.max(i-1,0)],n=points[Math.min(i+1,points.length-1)]
 const s=(n[1]-p[1])/Math.max(.00001,n[0]-p[0])
 const slope=mode==='flatten'?0:mode==='user'||mode==='break'?a[2]??a[3]??s:null
 points[i]=[a[0],a[1],slope,mode==='break'?a[3]??slope:slope,mode==='flatten'?'user':mode]
 return points
}
