import {Vector3} from 'three/webgpu'
import {uniform,vec3} from 'three/tsl'

// PostProcessCombineLUTs.usf, ColorCorrect / ColorCorrectAll, evaluated directly
// in the viewport's working space. No UE display transform or LUT is applied.
const levels=['Shadows','Midtones','Highlights']
const controls=['Saturation','Contrast','Gamma','Gain','Offset']
const key=(name,band)=>'Color'+name+band
export function colorGrading(){
 const bands=levels.map(()=>controls.map((_,i)=>uniform(new Vector3().setScalar(i===4?0:1))))
 const shadows=uniform(.09),low=uniform(.5),high=uniform(1)
 function apply(rgb){
  const y=rgb.dot(vec3(.2126,.7152,.0722))
  const result=bands.map(([sat,contrast,gamma,gain,offset])=>{
   const c=vec3(y).add(rgb.sub(y).mul(sat)).max(0)
   return c.div(.18).pow(contrast.max(.0001)).mul(.18).pow(gamma.max(.0001).reciprocal()).mul(gain).add(offset)
  })
  const s=y.smoothstep(0,shadows.max(.0001)).oneMinus(),h=y.smoothstep(low,high.max(low.add(.0001)))
  return result[0].mul(s).add(result[1].mul(s.oneMinus().sub(h))).add(result[2].mul(h))
 }
 function update(grade){
  const s=grade?.ue?.PostProcessSettings||{},weight=grade?.blendWeight??1
  const blend=(key,n,b,enabled=false)=>b+((s['bOverride_'+key]??enabled)?weight*(n-b):0)
  shadows.value=blend('ColorCorrectionShadowsMax',s.ColorCorrectionShadowsMax??.09,.09)
  low.value=blend('ColorCorrectionHighlightsMin',s.ColorCorrectionHighlightsMin??.5,.5)
  high.value=blend('ColorCorrectionHighlightsMax',s.ColorCorrectionHighlightsMax??1,1)
  for(const [i,name] of controls.entries()){
   const add=i===4,base=add?0:1
   const values=band=>{
    const k=key(name,band),a=s[k],master=!band&&i<2?grade?.[name.toLowerCase()]:undefined
    const w=blend(k,master??a?.[3]??base,base,master!=null)
    const out=[]
    for(let c=0;c<3;c++){
     const x=blend(k,a?.[c]??base,base,master!=null)
     out.push(add?x+w:x*w)
    }
    return out
   }
   const global=values('')
   for(const [j,band] of levels.entries()){
    const part=values(band)
    bands[j][i].value.fromArray(part.map((x,c)=>add?global[c]+x:global[c]*x))
   }
  }
 }
 return {apply,update}
}
