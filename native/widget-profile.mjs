// Extract the numeric Slate constants used by the web widgets. No engine
// files or images are copied into the portable application.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
const root=process.env.UE59_ENGINE||'E:/UEWork/UnrealEngine-5.9.0-release/Engine'
const read=file=>readFileSync(join(root,'Source',file),'utf8')
const edit=file=>read('Editor/'+file)
const style=edit('EditorStyle/Private/StarshipStyle.cpp')
const config=edit('GraphEditor/Private/GraphEditorSettings.cpp')
const graph=edit('UnrealEd/Private/MaterialGraph.cpp')
const pin=edit('UnrealEd/Private/MaterialGraphSchema.cpp')
const expr=read('Runtime/Engine/Private/Materials/MaterialExpressions.cpp')
const body=edit('MaterialEditor/Private/MaterialNodes/SGraphNodeMaterialBase.cpp')
const header=edit('GraphEditor/Public/SGraphNode.h')
const cols=edit('PropertyEditor/Private/UserInterface/PropertyEditor/PropertyEditorConstants.cpp')
const details=edit('PropertyEditor/Private/UserInterface/PropertyEditor/PropertyEditorConstants.h')
const core=read('Runtime/SlateCore/Private/Styling/StarshipCoreStyle.cpp')
const dock=read('Runtime/Slate/Private/Framework/Docking/SDockingCross.cpp')
const get=(text,re)=>{const m=text.match(re);if(!m)throw Error('UE widget declaration missing '+re);return m[1]}
const number=(text,key)=>parseFloat(get(text,new RegExp('\\b'+key+'\\s*(?:=|\\()\\s*([\\d.]+)')))
const values=str=>str.split(',').map(x=>x.split('/').map(s=>parseFloat(s)).reduce((a,b)=>a/b))
const srgb=v=>Math.round((v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055)*255).toString(16).padStart(2,'0')
const color=s=>{const [r,g,b,alpha=1]=values(s);return {hex:'#'+[r,g,b].map(srgb).join(''),alpha}}
const colors={}
for(const m of config.matchAll(/(\w+(?:PinTypeColor|NodeTitleColor))\s*=\s*FLinearColor\(([^)]+)\)/g))colors[m[1]]=color(m[2])
for(const m of style.matchAll(/"Graph.Panel.(Grid\w+Color)",\s*FLinearColor\(([^)]+)\)/g))colors[m[1]]=color(m[2])
for(const m of pin.matchAll(/::((?:Inactive|Alpha)PinColor) = FLinearColor\(([^)]+)\)/g))colors[m[1]]=color(m[2])
const brushes={}
for(const m of style.matchAll(/"Graph.Node.(Body|TitleGloss|ColorSpill|TitleHighlight|ShadowSelected|Shadow)",\s*new BOX_BRUSH\(\s*"\/Graph\/(\w+)",\s*FMargin\(([^)]+)\)/g))brushes[m[1]]={path:m[2],margin:values(m[3])}
for(const m of style.matchAll(/"Graph.Pin.(Connected|Disconnected)_VarA",\s*new IMAGE_BRUSH\(\s*"\/Graph\/(\w+)",\s*FVector2f\(([^)]+)\)/g))brushes[m[1]]={path:m[2],size:values(m[3])}
brushes.Grid={path:get(style,/"Graph.Panel.SolidBackground",\s*new IMAGE_BRUSH\(\s*"\/Graph\/(\w+)"/)}
const outputs={}
const collapsed={Default:get(expr,/UMaterialExpression::UMaterialExpression\([^\{]+\{[\s\S]*?bCollapsed\s*=\s*(true|false)/)==='true'},shaderInputs=[]
for(const m of expr.matchAll(/UMaterialExpression(\w+)::UMaterialExpression\1\([^{]+\{([\s\S]*?)\n\}/g)){
 const pins=[...m[2].matchAll(/Outputs\.Add\(FExpressionOutput\(TEXT\("([^"]*)"\)/g)].map(x=>x[1])
 if(pins.length&&['VectorParameter','Constant2Vector','Constant3Vector','Constant4Vector','VertexColor','TextureSample','ParticleColor'].includes(m[1]))outputs[m[1]]=pins
 const v=m[2].match(/\bbCollapsed\s*=\s*(true|false)/)
 if(v)collapsed[m[1]]=v[1]==='true'
 if(/bShaderInputData\s*=\s*true|SetupShaderInputData\s*\(/.test(m[2]))shaderInputs.push(m[1])
}
const rawPorts=[...graph.matchAll(/^\s*MaterialInputs\.Add\([^\n]*?\bMP_(\w+)/gm)].map(m=>m[1])
const extract=(s,keys)=>Object.fromEntries(keys.split(' ').map(k=>[k,number(s,k)]))
const data={
 dock:{fraction:number(dock,'ZoneFraction'),min:number(dock,'MinZoneSize'),max:number(dock,'MaxZoneSize')},
 rows:{
  height:number(details,'PropertyRowHeight'),
  offsets:get(cols,/ColorOffsets\[\]\s*=\s*\{([^}]+)\}/).split(',').map(x=>x.match(/\d+/g).map(Number).reduce((a,b)=>a+b)),
  checkboxRadius:number(core,'CheckboxCornerRadius'),outline:number(core,'CheckboxOutlineThickness'),
  checkSize:+get(core,/SetCheckedImage\(IMAGE_BRUSH_SVG\("Starship\/CoreWidgets\/CheckBox\/check", Icon(\d+)x/),
  boxSize:+get(core,/CheckboxOutlineThickness, Icon(\d+)x/),spinPadding:values(get(core,/FSpinBoxStyle DefaultSpinBox[\s\S]*?SetTextPadding\(FMargin\(([^)]+)\)/))
 },
 graph:{
  colors,brushes,collapsed,shaderInputs,outputs,rawPorts,
  titlePadding:values(get(header,/TitleBorderMargin = FMargin\(([^)]+)\)/)),
  titleFont:+get(style.slice(style.lastIndexOf('FTextBlockStyle GraphNodeTitle =')),/FTextBlockStyle GraphNodeTitle = [^\n]+\s*.SetFont\( DEFAULT_FONT\( "Bold", (\d+)/),
  pinFont:+get(style,/"Graph.Node.PinName", [^\n]+\s*.SetFont\( DEFAULT_FONT\( "Regular", (\d+)/),
  preview:number(body,'ExpressionPreviewSize'),previewPadding:number(body,'CentralPadding'),
  ...extract(config,'PaddingAbovePin PaddingBelowPin PaddingLeftOfOutput PaddingRightOfInput PaddingTowardsNodeEdge DefaultDataWireThickness ForwardSplineHorizontalDeltaRange ForwardSplineVerticalDeltaRange ForwardSplineTangentFromHorizontalDelta ForwardSplineTangentFromVerticalDelta BackwardSplineHorizontalDeltaRange BackwardSplineVerticalDeltaRange BackwardSplineTangentFromHorizontalDelta BackwardSplineTangentFromVerticalDelta')
 }
}
if(Object.keys(brushes).length!==9||!colors.ResultNodeTitleColor||rawPorts.length<20||!colors.GridRuleColor||JSON.stringify(data).includes('null'))throw Error('Incomplete Slate widget metadata')
writeFileSync(new URL('../src/widget-profile.json',import.meta.url),JSON.stringify(data,null,2)+'\n')
console.log('UE Slate',Object.keys(brushes).length,'brush definitions,',rawPorts.length,'material input declarations,',data.rows.height,'px property rows')
