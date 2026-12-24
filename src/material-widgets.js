import widgets from './widget-profile.json' with {type:'json'}
import {materialDefaults,nodePorts,portEnabled,outputChannels} from './authoring.js'
const g=widgets.graph,c=g.colors
const nativeType=n=>({Color:'Constant3Vector',Scalar:'Constant',Parameter:'ScalarParameter',Lerp:'LinearInterpolate'})[n.type]||n.type
export const defaultPreview=n=>n.type!=='Output'&&!(g.collapsed[nativeType(n)]??g.collapsed.Default)
const scalar=['Scalar','Parameter','Time','Fresnel','ParticleAlpha','Length','DotProduct','Distance','Noise','RadialGradient']
const vector=['Color','VectorParameter','Constant2Vector','Constant4Vector','TextureSample','TextureCoordinate','VertexColor','ParticleColor','WorldPosition','NormalWS','CameraVector','Panner','BumpOffset','CrossProduct','AppendVector','ReflectionVectorWS']
const short=(v,k=3)=>String(+Number(v).toPrecision(k))
const rgb=hex=>[1,3,5].map(i=>{const x=parseInt(hex.slice(i,i+2),16)/255;return x<=.04045?x/12.92:((x+.055)/1.055)**2.4})
export function graphTitle(n,m){
 const d={...materialDefaults(n),...n.constants},v=n.value
 switch(n.type){
  case 'Output':return [m.name]
  case 'Scalar':return [short(v,4)]
  case 'Parameter':return ["'"+n.name+"'","Param ("+short(v,4)+")"]
  case 'VectorParameter':return ["'"+n.name+"'","Param ("+[...rgb(v),d.A].map(x=>short(x)).join(',')+")"]
  case 'Color':return [rgb(v).map(x=>short(x)).join(',')]
  case 'Constant2Vector':return [[d.R,d.G].map(x=>short(x)).join(',')]
  case 'Constant4Vector':return [[d.R,d.G,d.B,d.A].map(x=>short(x,2)).join(',')]
  case 'TextureCoordinate':return ['TexCoord['+(n.ue?.MaterialExpressionTextureCoordinate?.CoordinateIndex||0)+']']
  case 'TextureSample':return ['Texture Sample']
  case 'MaterialFunctionCall':return [n.fn||'MakeFloat2']
  case 'OneMinus':return ['1-x']
  case 'RadialGradient':return ['RadialGradientExponential']
  case 'ComponentMask':return ['Mask ('+['R','G','B','A'].filter(k=>n.ue?.MaterialExpressionComponentMask?.[k]).join('')+')']
  default:return [n.type]
 }
}
export function titleColor(n,preview){
 if(preview)return c.PreviewNodeTitleColor.hex
 if(n.type==='Output')return c.ResultNodeTitleColor.hex
 if(['Scalar','Parameter'].includes(n.type))return c.FloatPinTypeColor.hex
 if(['Constant2Vector','Constant4Vector','Color','VectorParameter'].includes(n.type))return c.VectorPinTypeColor.hex
 if(n.type==='TextureSample')return c.ObjectPinTypeColor.hex
 if(g.shaderInputs.includes(nativeType(n)))return c.EventNodeTitleColor.hex
 if(['MaterialFunctionCall','RadialGradient'].includes(n.type))return c.FunctionCallNodeTitleColor.hex
 return c.PureFunctionCallNodeTitleColor.hex
}
export function pinTypes(m){
 const memo=new Map(),nodes=new Map(m.nodes.map(n=>[n.id,n]))
 function output(key){
  if(memo.has(key))return memo.get(key)
  const [id,mask]=key.split('.'),n=nodes.get(id)
  if(!n)return c.WildcardPinTypeColor
  const vec=mask?mask.length>1:scalar.includes(n.type)?false:vector.includes(n.type)?true:Object.values(n.inputs).some(v=>output(v)===c.VectorPinTypeColor)
  const color=vec?c.VectorPinTypeColor:c.FloatPinTypeColor
  memo.set(key,color);return color
 }
 function input(n,k){
  if(n.type==='Output'){
   if(!portEnabled(m,k))return c.InactivePinColor
   return ['base','emission','normal','offset','subsurface','tangent'].includes(k)?c.VectorPinTypeColor:c.FloatPinTypeColor
  }
  if(n.inputs[k])return output(n.inputs[k])
  if(['UV','Position','Speed','Normal','CustomWorldNormal'].includes(k))return c.VectorPinTypeColor
  if(['A','B','Input','Base','X','Y','Z'].includes(k)&&!Object.hasOwn(materialDefaults(n),k))return c.WildcardPinTypeColor
  return c.FloatPinTypeColor
 }
 return {input,output}
}
export function pinRows(n){
 const rows=outputChannels(n),left=nodePorts(n).length
 return {rows,previewSide:left===rows.length?'under':left<rows.length?'left':'right'}
}
// Slate's FInterpCurve tangents are derivatives. SVG's corresponding cubic
// Bezier control points are displaced by one third of the derivative.
export function wire(a,b,x,y){
 const prefix=x>=a?'ForwardSpline':'BackwardSpline'
 const d=(Math.min(Math.abs(x-a),g[prefix+'HorizontalDeltaRange'])*g[prefix+'TangentFromHorizontalDelta']+
          Math.min(Math.abs(y-b),g[prefix+'VerticalDeltaRange'])*g[prefix+'TangentFromVerticalDelta'])/3
 return `M ${a} ${b} C ${a+d} ${b} ${x-d} ${y} ${x} ${y}`
}
export const wireWidth=col=>g.DefaultDataWireThickness*col.alpha
