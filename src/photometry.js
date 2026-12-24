// See FLightComponentDetails::OnIntensityUnitsChanged and the point, spot
// and rectangular light implementations of Compute/SetLightBrightness.
const pi=Math.PI
export function surfaceArea(a){
 return (a.kind==='rect'?a.sourceWidth*a.sourceHeight:4*pi*a.sourceRadius*(a.sourceRadius+.5*a.sourceLength))/10000
}
function multiplier(a,unit){
 switch(unit){
  case 'CANDELAS':return 1
  case 'NITS':return surfaceArea(a)
  case 'LUMENS':return 1/(a.kind==='rect'?pi:a.kind==='spot'?Math.max(.0001,2*pi*(1-Math.cos(a.cone*pi/180))):4*pi)
  default:return .0016
 }
}
export function luminousIntensity(a,unit){
 // RenderUtils.h uses LuminanceMax = 1 for light EV100.
 return unit==='EV'?2**Math.min(40,a.intensity):a.intensity*multiplier(a,unit)
}
export function convertIntensity(a,from,to){
 if(from===to)return a.intensity
 const cd=luminousIntensity(a,from)
 if(to==='EV')return Math.max(-32,Math.log2(Math.max(2**-32,cd)))
 const scale=multiplier(a,to)
 if(!scale)throw Error('尼特需要非零发光面积，请先设置源半径或矩形尺寸')
 return cd/scale
}
