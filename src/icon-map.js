import profile from './editor-profile.json' with {type:'json'}
// UE 5.9 StarshipStyle.cpp, FStarshipCoreStyle and FNiagaraEditorStyle.
// The portable build stores paths and selectors only. No application logo.
const c='Content/Slate/Starship/Common/',s='Content/Editor/Slate/Starship/',n='Plugins/FX/Niagara/Content/Slate/Icons/'
const rows=[]
function group(prefix,entries,color=false){
 for(const [sel,name] of Object.entries(entries)){
  const selector=/^[\w-]+$/.test(sel)?'.i-'+sel:sel
  rows.push({selector,path:prefix+name+'.svg',color})
 }
}
group(c,{
 save:'save',search:'search',check:'check',eye:'visible','eye-off':'hidden',plus:'plus',minus:'minus',
 'undo-2':'Undo','redo-2':'Redo','rotate-ccw':'Undo',settings:'settings','settings-2':'settings',x:'close-small',
 'chevron-left':'chevron-left','chevron-right':'chevron-right','chevron-up':'chevron-up','chevron-down':'chevron-down',
 'arrow-left':'arrow-left','arrow-right':'arrow-right','arrow-up':'arrow-up','arrow-down':'arrow-down',
 'trash-2':'Delete','file-up':'import','file-down':'export','folder-open':'folder-open',copy:'Copy',pencil:'edit',
 'circle-plus':'plus-circle',lock:'lock',unlock:'lock-unlocked',filter:'filter',menu:'menu',help:'help',play:'play',
 square:'stop',terminal:'OutputLog',ellipsis:'ellipsis-horizontal-narrow','ellipsis-vertical':'ellipsis-vertical-narrow',
 'refresh-ccw':'refresh','circle-help':'help','circle-alert':'alert-circle','circle-check':'check-circle',
 '[data-act="dup"] .i':'Duplicate','[data-act="wdDup"] .i':'Duplicate','#wdFileState[data-state="saved"] .i':'AllSavedAssets'
})
group(s,{
 pause:'MainToolbar/pause','pen-line':'Common/Details',image:'Common/SaveThumbnail',pin:'Common/Pinned',
 magnet:'Common/Snap',focus:'Common/FrameActor','repeat':'Common/Loop','grid-3x3':'Common/Grid',
 '[data-act="wdDrawer:content"] .i':'Common/ContentBrowser','[data-act="library"] .i':'Common/ContentBrowser',
 '[data-act="wdMenu:cameras"] .i-box':'Common/ViewPerspective','[data-act="wdMenu:shading"] .i':'Common/LitCube',
 '[data-act="wdDrawer:tracks"] .i':'Common/Cinematics','[data-act="wdMenu:light"] .i':'Common/LightBulb',
 '[data-act="wdMenu:placement"] .i':'Common/PlaceActors','[data-act="bounds"] .i':'Common/SetShowBounds',
 '[data-act="perf"] .i':'Common/Statistics','[data-act="scene"] .i-sun':'Common/LitCube',
 '[data-act="wdGizmo:select"] .i':'Common/TransformSelect_16','[data-act="wdGizmo:translate"] .i':'Common/TransformMove_16',
 '[data-act="wdGizmo:rotate"] .i':'Common/TransformRotate_16','[data-act="wdGizmo:scale"] .i':'Common/TransformScale_16',
 '[data-act="wdSnap:move"] .i':'Common/SnapLocation_16','[data-act="wdSnap:rotate"] .i':'Common/SnapRotation_16',
 '[data-act="wdSnap:scale"] .i':'Common/SnapScale_16','#wdOut .dockTitle .i-list-tree':'Common/WorldOutliner',
 '[data-act="compile"] .i':'Blueprints/CompileStatus_Background'
})
group(n,{
 '.niPanel .i-list-tree':'Tabs/Parameters','[data-act="leftTab:parameters"] .i':'Tabs/Parameters',user:'Tabs/UserParameters',
 'file-code':'Tabs/ScratchPad','[data-act="scaleMode"] .i':'Scalability/Scalability','chart-spline':'Tabs/Curves',
 '[data-act="tab:timeline"] .i':'Tabs/Timeline','[data-act="tab:log"] .i':'Tabs/Log','table-2':'Tabs/ScriptStats',
 '[data-act="previewPane"] .i':'Tabs/Viewport','chart-no-axes-combined':'Tabs/SystemOverview',
 headphones:'Commands/IsolateIcon','[data-act="fxApply"] .i':'Commands/ApplyScratch',
 'square-function':'DynamicInput',link:'LinkedShared'
})
group(n,{atom:'Classes/NiagaraSystem_16'},true)
group(s+'AssetIcons/',{mountain:'Level_16',disc:'Material_16','[data-act="workspace:mesh"] .i':'SkeletalMesh_16',
 '[data-act="workspace:animation"] .i':'AnimSequence_16','[data-instance-tab] .i-disc':'MaterialInstanceConstant_16',
 '[data-act="wdMenu:cameras"] .i-camera':'CineCameraActor_16'},true)
for(const [kind,name] of Object.entries({rect:'RectLight',point:'PointLight',spot:'SpotLight',sky:'SkyLight',sun:'DirectionalLight',model:'StaticMeshActor',rig:'SkeletalMeshActor',camera:'CineCameraActor',fog:'ExponentialHeightFog',post:'PostProcessVolume'})){
 group(s+'AssetIcons/',{[`[data-actor-kind="${kind}"] [data-act^="wdSelect:"] .i`]:name+'_16'},true)
}
const widgetBrushes={
 '.ddEnd .ddReset .i':'PropertyWindow.DiffersFromDefault','.niParam .i-rotate-ccw':'PropertyWindow.DiffersFromDefault',
 '.diTools .i-import':'NiagaraEditor.CurveDetails.Import.Small','.diTools .i-external-link':'NiagaraEditor.CurveDetails.ShowInOverview.Small',
 '.diTools .i-magnet':'GenericCurveEditor.ToggleInputSnapping','.diTools .i-between-horizontal-start':'GenericCurveEditor.ToggleOutputSnapping',
 '.diStack .i-flip-horizontal-2':'GenericCurveEditor.FlipCurveHorizontal','.diStack .i-flip-vertical-2':'GenericCurveEditor.FlipCurveVertical',
 '.diKeyRow .i-chevron-up':'Icons.ArrowUp','.diKeyRow .i-chevron-down':'Icons.ArrowDown',
 '.diKeyRow .i-arrow-left':'Icons.ArrowLeft','.diKeyRow .i-arrow-right':'Icons.ArrowRight',
 '.diKeyRow .i-circle-plus':'Icons.PlusCircle','.diKeyRow .i-trash-2':'Icons.Delete'
}
for(const [selector,name] of Object.entries(widgetBrushes)){
 const brush=profile.brushes[name]
 if(brush)rows.push({selector,path:brush.path,size:brush.size})
}
export const iconBindings=rows.filter(r=>/^(?:Plugins\/FX\/Niagara\/)?Content\/(?:Editor\/)?Slate\/[\w/-]+\.(?:svg|png)$/.test(r.path))
export const iconPaths=[...new Set(iconBindings.map(r=>r.path))]
export function iconCss(images){
 const result=[]
 for(const {selector,path,size,color} of iconBindings){
  const image=images[path]
  if(typeof image!=='string'||!/^data:image\/(?:png|svg\+xml);base64,[\w+/=]+$/.test(image))continue
  const data=`url("${image}") center / contain no-repeat`
  const geometry=size?`width:${size}px!important;height:${size}px!important;`:''
  const fill=color?`background:transparent ${data}!important;mask:none!important`:`background:currentColor!important;mask:${data}!important`
  result.push(`body ${selector}>*{visibility:hidden}body ${selector}{${geometry}${fill}}`)
 }
 return result.join('\n')
}
