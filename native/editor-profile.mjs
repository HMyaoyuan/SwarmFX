import {readFileSync,existsSync,writeFileSync,mkdirSync} from 'node:fs'
import {join} from 'node:path'
import assert from 'node:assert/strict'
const root=process.env.UE59_ENGINE||'E:/UEWork/UnrealEngine-5.9.0-release/Engine'
const fx='Plugins/FX/Niagara/Source/',ed=fx+'NiagaraEditor/Private/',widgets=fx+'NiagaraEditorWidgets/Private/'
const get=path=>readFileSync(join(root,path),'utf8').replace(/\/\*[\s\S]*?\*\//g,'').replace(/\/\/[^\n]*/g,'')
const colors={},shortcuts={}
const core=get('Source/Runtime/SlateCore/Private/Styling/StyleColors.cpp')
for(const [,id,hex,alias] of core.matchAll(/SetDefaultColor\(EStyleColor::(\w+),\s*(?:COLOR\("#?([a-fA-F0-9]+)"\)|GetDefaultColor\(EStyleColor::(\w+)\))\)/g)){
 colors[id]=hex?'#'+hex.replace(/^(.{6})FF$/i,'$1'):colors[alias]
}
const styles=get(ed+'NiagaraEditorStyle.cpp')+get(widgets+'NiagaraEditorWidgetsStyle.cpp')
for(const [,key,a,b,c] of styles.matchAll(/Set\("NiagaraEditor\.((?:Parameters|Stack|SystemOverview)\.[\w.]+)",[^\n]*?FColor\((\d+),\s*(\d+),\s*(\d+)\)/g)){
 colors[key.replaceAll('.','-')]='#'+[a,b,c].map(v=>(+v).toString(16).padStart(2,'0')).join('')
}
const layout=get(ed+'Toolkits/SystemToolkitModes/NiagaraSystemToolkitMode_Default.cpp')
const blocks=layout.split('FTabManager::NewStack()').slice(1)
const panels=blocks.map(block=>[...block.matchAll(/->AddTab\((\w+)TabID,\s*ETabState::OpenedTab\)/g)].map(m=>m[1]))
const commands=get(ed+'NiagaraEditorCommands.cpp')
for(const [,name,mods,key] of commands.matchAll(/UI_COMMAND\((\w+),[^\n]*?FInputChord\((?:EModifierKey::(\w+),\s*)?EKeys::(\w+)\)/g))shortcuts[(mods==='Control'?'ctrl+':mods==='Shift'?'shift+':'')+(key==='SpaceBar'?' ':key.toLowerCase())]=name
const input=get(widgets+'Stack/SNiagaraStackFunctionInputValue.cpp')
const dropChecks=['IsStaticParameter','ParameterAllowedInExecutionCategory','AreTypesAssignable','GetPossibleConversionScripts','SetLinkedParameterValue','SetLinkedParameterValueViaConversionScript']
for(const token of dropChecks)assert.ok(input.includes(token),'Missing input rule '+token)
for(const token of ['Primary','Panel','Input','Parameters-ReadColor','Stack-AccentColor-Particle'])assert.ok(colors[token],token)
assert.equal(panels.length,5)
assert.equal(shortcuts['ctrl+f'],'FindInCurrentView')
assert.equal(shortcuts[' '],'ResetSimulation')
// Extract the rules used by the stack editor, not the standalone Curve Asset Editor.
const detail=get(widgets+'DetailCustomizations/NiagaraDataInterfaceCurveDetails.cpp')
const headers=get(widgets+'DetailCustomizations/NiagaraDataInterfaceCurveDetails.h')
const selector=get(widgets+'SNiagaraCurveKeySelector.cpp')
const curves=get('Source/Editor/CurveEditor/Private/CurveEditorCommands.cpp')
const niagara=get('Plugins/FX/Niagara/Config/DefaultNiagara.ini')
const rates=get('Source/Runtime/Core/Public/Misc/FrameRate.h')
const grid=get('Source/Editor/CurveEditor/Private/Views/SInteractiveCurveEditorView.cpp')
const snap=get('Source/Editor/CurveEditor/Private/CurveEditor.cpp').match(/InputSnapRateAttribute\s*=\s*FFrameRate\((\d+),\s*(\d+)\)/)
const prefs=get(fx+'NiagaraEditor/Public/NiagaraEditorSettings.h')
const curveSettings={
 inputRate:+snap[1]/+snap[2],
 snapTime:/bCurveInputSnapEnabled\s*=\s*true/.test(prefs),
 snapValue:/bCurveOutputSnapEnabled\s*=\s*true/.test(prefs),
 gridDivisions:+grid.match(/ConstructYGridLines\(GetViewSpace\(\),\s*(\d+)/)[1],
 minTick:+rates.match(/MinTickPx\s*=\s*([\d.]+)/)[1],
 desiredTick:+rates.match(/DesiredMajorTickPx\s*=\s*([\d.]+)/)[1],
 heights:[...headers.matchAll(/GetDefaultHeight\(\)[^{]*\{\s*return (\d+)/g)].map(m=>+m[1]),
 padding:+detail.match(/ViewInputPadding\s*=\s*ViewInputRange\s*\*\s*([\d.]+)/)[1],
 minView:+detail.match(/MinimumViewPanelHeight\(([\d.]+)/)[1],
 templates:[...niagara.matchAll(/^\+CurveTemplates=.*Templates\/(\w+)\./gm)].map(m=>m[1]),
 modes:{},toolbar:[...detail.matchAll(/AddToolBarButton\(\s*FCurveEditorCommands::Get\(\)\.(\w+)/g)].map(m=>m[1])
}
for(const [,cmd,key] of curves.matchAll(/UI_COMMAND\((Interpolation\w+|FlattenTangents),[^\n]+?FInputChord\(EKeys::(\w+)\)/g)){
 const mode={InterpolationCubicSmartAuto:'smart',InterpolationCubicAuto:'auto',InterpolationCubicUser:'user',InterpolationCubicBreak:'break',InterpolationLinear:'linear',InterpolationConstant:'step',FlattenTangents:'flatten'}[cmd]
 if(mode)curveSettings.modes[['Zero','One','Two','Three','Four','Five','Six'].indexOf(key)]=mode
}
assert.equal(curveSettings.templates.length,8)
assert.equal(Object.keys(curveSettings.modes).length,7)
assert.equal(curveSettings.heights.length,2)
for(const token of ['AddKeyClicked','PreviousKeyClicked','NextKeyClicked','DeleteKeyClicked','ZoomToFitClicked','RCTM_Auto'])assert.ok(selector.includes(token))
// Reflection-compatible names and ordinals from the UE headers used by this project.
const runtime='Source/Runtime/',ni=fx+'Niagara/',typeHeader=get(ni+'Public/NiagaraTypes.h')
const userEnums={}
function extractEnum(source,name){
 const body=source.match(new RegExp('enum\\s+(?:class\\s+)?'+name+'\\b[^\\{]*\\{([^}]*)\\}'))?.[1]
 assert.ok(body,'enum '+name)
 const entries={}
 let ordinal=0
 for(const line of body.split('\n')){
   const match=line.trim().match(/^(\w+)\s*(?:=\s*(\d+))?/)
   if(!match)continue
   if(match[2])ordinal=+match[2]
   if(!/Hidden\b|_MAX\b/.test(line))entries[ordinal]=line.match(/DisplayName\s*=\s*"([^"]+)"/)?.[1]??match[1].replace(/([a-z])([A-Z])/g,'$1 $2')
   ordinal++
 }
 assert.ok(Object.keys(entries).length,'no visible values '+name)
 userEnums[name]=entries
}
extractEnum(get(runtime+'Engine/Classes/Engine/EngineTypes.h'),'ECollisionChannel')
for(const name of ['EFieldIntegerType','EFieldScalarType','EFieldVectorType'])extractEnum(get(runtime+'Experimental/Chaos/Public/Field/FieldSystemTypes.h'),name)
for(const name of ['ENiagaraCoordinateSpace','ENiagaraExecutionState','ENiagaraExecutionStateSource','ENiagaraLegacyTrailWidthMode','ENiagaraOrientationAxis'])extractEnum(name.includes('TrailWidth')?get(ni+'Public/NiagaraCommon.h'):typeHeader,name)
const modeAsset=join(root,'Plugins/FX/Niagara/Content/Enums/ENiagaraRandomnessMode.uasset')
const strings=readFileSync(modeAsset).toString('latin1').match(/[ -~]{4,}/g)
const modes={}
strings.forEach((v,i)=>{const m=v.match(/\.DisplayNameMap\((\d+) - Value\)\.DisplayNameMap$/);if(m)modes[m[1]]=strings[i-2]})
assert.equal(Object.keys(modes).length,3)
userEnums.ENiagaraRandomnessMode=modes
extractEnum(get(runtime+'PhysicsCore/Public/Chaos/ChaosEngineInterface.h'),'EPhysicalSurface')
const structFields={}
function struct(source,name,key){
 const block=source.replaceAll('\r','').split('struct '+name+'\n').at(-1).split('};')[0]
 const fields=[...block.matchAll(/^\s*(int32|float|FVector3f|FVector)\s+(\w+)\s*(?:=\s*([^;]+))?;/gm)].map(([,type,n,def])=>[n,type.startsWith('FVector')?3:1,type==='int32',Number.parseFloat(def)||0])
 assert.ok(fields.length&&fields.length<20,name)
 for(const f of fields){
   const init=block.match(new RegExp('[,:]\\s*'+f[0]+'\\((INDEX_NONE|-?\\d+(?:\\.\\d+)?)\\)'))
   if(init)f[3]=init[1]==='INDEX_NONE'?-1:+init[1]
 }
 structFields[key]=fields
}
struct(typeHeader,'FNiagaraID','id')
struct(typeHeader,'FNiagaraRandInfo','randInfo')
struct(typeHeader,'FNiagaraSpawnInfo','spawnInfo')
struct(get(ni+'Classes/NiagaraEvents.h'),'FNiagaraCollisionEventPayload','collision')
struct(get(ni+'Classes/NiagaraDataInterfaceMeshCommon.h'),'FMeshTriCoordinate','triCoord')
struct(get('Plugins/Experimental/ChaosNiagara/Source/ChaosNiagara/Classes/NiagaraDataInterfaceChaosDestruction.h'),'FChaosDestructionEvent','chaos')
const mesh=get(ni+'Private/NiagaraDataManager_StaticMesh.h')
assert.ok(mesh.includes('FNiagaraSharedDataID_StaticMesh : public FNiagaraID'))
structFields.meshID=structFields.id
assert.equal(structFields.id.length,2)
assert.equal(structFields.spawnInfo.length,4)
assert.equal(structFields.chaos.length,9)
const arrays={}
for(const suffix of ['Float','Int','NiagaraID']){
 const code=get(ni+'Classes/NiagaraDataInterfaceArray'+suffix+'.h')
 for(const [,display,name] of code.matchAll(/UCLASS\([^\n]*DisplayName\s*=\s*"([^"]+)"[^\n]*\)\s*class UNiagaraDataInterface(Array\w+) : public UNiagaraDataInterfaceArray/g))arrays[name]=display
}
assert.equal(Object.keys(arrays).length,12)
const converter=get('Plugins/FX/CascadeToNiagaraConverter/Source/CascadeToNiagaraConverter/Private/NiagaraStackGraphUtilitiesAdapterLibrary.cpp')
const nativeTemplate=converter.match(/AddEmptyEmitter\([^{}]*\)\s*\{[^{}]*AddTemplateEmitter\([^"]+"([^"]+)"/)?.[1]
assert.ok(nativeTemplate&&existsSync(join(root,'Plugins/FX/Niagara/Content',nativeTemplate.slice('/Niagara/'.length)+'.uasset')))
assert.match(readFileSync('native/flux_ue.py','utf8'),/ctx\.add_empty_emitter\(/)
const weights={},utility=get(ed+'NiagaraEditorUtilities.cpp').split('FNiagaraEditorUtilities::GetWeightForItem(')[1].split('bool FNiagaraEditorUtilities::DoesItemMatchFilterText')[0]
for(const [,key,n] of utility.matchAll(/const (?:float|int32) (\w+) = ([\d.]+)f?;/g))weights[key]=Number(n)
for(const [,key,n] of utility.matchAll(/FArrayWithWeight\(&(\w+), \w+, (\d+), StartsWith/g))weights[key+'First']=Number(n)
assert.equal(weights.DisplayNameArrayFirst,10)
assert.equal(weights.CategoryDisplayNameArrayFirst,20)
assert.equal(weights.WholeMatchExponent,4)
const nodePanel=get('Source/Editor/GraphEditor/Private/SNodePanel.cpp')
const graphZoom={
 padding:+nodePanel.match(/DefaultZoomPadding\s*=\s*([\d.]+)/)[1],
 levels:[...nodePanel.matchAll(/ZoomLevels\.Add\(FZoomLevelEntry\(([\d.]+)f,\s*FText::FromString\(TEXT\("([^"]+)"\)\),\s*EGraphRenderingLOD::(\w+)/g)].map(([,amount,label,lod])=>({amount:+amount,label,lod}))
}
assert.equal(graphZoom.levels.length,20)
assert.equal(graphZoom.levels.find(l=>l.amount===1).label,'1:1')
curveSettings.lutWidth=+get(ni+'Classes/NiagaraDataInterfaceCurveBase.h').match(/CurveLUTDefaultWidth\s*=\s*(\d+)/)[1]
assert.equal(curveSettings.lutWidth,128)
const curveInterfaces={}
for(const prefix of ['','Vector2D','Vector','Vector4','Color']){
 const type=prefix+'Curve',base='NiagaraDataInterface'+type
 const header=get(ni+'Classes/'+base+'.h'),code=get(ni+'Private/'+base+'.cpp')
 const title=header.match(/UCLASS\([^\n]+DisplayName\s*=\s*"([^"]+)"/)[1]
 const fields=[...header.matchAll(/FRichCurve\s+(\w+);\s*/g)].map(m=>m[1]).filter(k=>!k.endsWith('CookedEditorCache'))
 const sample=code.match(/::SampleCurveName\((?:TEXT\()?"([^"]+)"/)[1]
 const exposed=code.match(/ExposedName\s*=\s*TEXT\("([^"]+)"\)/)[1]
 const channelColors=[...code.matchAll(/OutCurveData\.Add\(FCurveData\([^\n]*?FLinearColor\(([\d.]+)f,\s*([\d.]+)f,\s*([\d.]+)f\)/g)].map(m=>m.slice(1,4).map(Number))
 assert.equal(channelColors.length,fields.length)
 curveInterfaces[type]={title,fields,sample,exposed,channelColors}
}
assert.deepEqual(Object.values(curveInterfaces).map(c=>c.fields.length),[1,2,3,4,4])
const srgb=x=>Math.round((x<=.0031308?12.92*x:1.055*x**(1/2.4)-.055)*255).toString(16).padStart(2,'0')
curveSettings.colors=curveInterfaces.ColorCurve.channelColors.map(c=>'#'+c.map(srgb).join(''))
for(const item of Object.values(curveInterfaces))assert.deepEqual(item.channelColors,curveInterfaces.ColorCurve.channelColors.slice(0,item.fields.length))
// Resolve the brushes requested by the Niagara details toolbar through the
// three style sets. Record paths and nominal dimensions only, never asset bytes.
const brushes={},glyphs={}
const wanted=new Set(['NiagaraEditor.CurveDetails.Import.Small','NiagaraEditor.CurveDetails.ShowInOverview.Small','PropertyWindow.DiffersFromDefault',
 ...curveSettings.toolbar.map(k=>'GenericCurveEditor.'+k),...Array.from(selector.matchAll(/GetBrush\("(Icons\.\w+)"\)/g),m=>m[1])])
const editorStyle=get('Source/Editor/EditorStyle/Private/StarshipStyle.cpp')
const coreStyle=get('Source/Runtime/SlateCore/Private/Styling/StarshipCoreStyle.cpp')
for(const [text,folder] of [[styles,'Content/Editor/Slate'],[editorStyle,'Content/Editor/Slate'],[coreStyle,'Content/Slate']]){
 for(const [,name,svg,path,size] of text.matchAll(/Set\(\s*"([\w.]+)"\s*,\s*new (?:CORE_)?IMAGE_BRUSH(_SVG)?\(\s*"([\w/-]+)"\s*,\s*Icon(\d+)x\d+/g)){
   if(wanted.has(name))brushes[name]={path:folder+'/'+path+(svg?'.svg':'.png'),size:+size}
 }
}
for(const name of wanted)assert.ok(brushes[name],'Missing Slate brush '+name)
const fontSource=get('Source/Editor/EditorStyle/Private/EditorFontGlyphs.cpp')
for(const [,name,id] of fontSource.matchAll(/FEditorFontGlyphs::(Expand|Database)\(.*?TEXT\("\\x([a-fA-F0-9]+)"\)/g))glyphs[name]=id
assert.ok(glyphs.Expand&&glyphs.Database)
const profile={colors,panels,brushes,glyphs,graphZoom,curveInterfaces,shortcuts,curveSettings,userEnums,structFields,arrays,nativeTemplate,weights,layout:layout.match(/NewLayout\("([^"]+)"/)?.[1]}
writeFileSync('src/editor-profile.json',JSON.stringify(profile,null,2)+'\n')
const audit=join(process.env.FLUX_PROJECT||'E:/UEWork/FluxNiagara58','Audit','Inventory.json')
if(existsSync(audit)){
 const rows=JSON.parse(readFileSync(audit)).rows.flatMap(r=>(r.versions||[]).filter(v=>!v.deprecated).map(v=>({path:r.path,version:v.version,inputs:v.inputs})))
 mkdirSync('test-output',{recursive:true})
 writeFileSync('test-output/input-schema.json',JSON.stringify(rows,null,2))
 console.log(rows.length,'non-deprecated module and function versions with',rows.reduce((n,r)=>n+Object.keys(r.inputs).length,0),'input declarations')
}
console.log(profile.layout,panels.map(a=>a.join(',')).join(' / '),Object.keys(colors).length,'colors',shortcuts)
