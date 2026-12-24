// UE property keys remain stable across UI, automation, undo and native export.
// The source defines the declaration. An installed CDO supplies a typed default.
import {convertIntensity} from './photometry.js'
import profile from './details-profile.json' with {type:'json'}
const {classes,defaults}=profile
export const nativeVersion=defaults.version
export const actorClasses={point:'PointLightComponent',spot:'SpotLightComponent',sun:'DirectionalLightComponent',sky:'SkyLightComponent',rect:'RectLightComponent',fog:'ExponentialHeightFogComponent',camera:'CineCameraComponent',post:'PostProcessVolume',fx:'NiagaraComponent',rig:'SkeletalMeshComponent',model:'SkeletalMeshComponent',cache:'SceneComponent'}
export const ownerClasses={point:'PointLight',spot:'SpotLight',sun:'DirectionalLight',rect:'RectLight',sky:'SkyLight',camera:'CineCameraActor',fog:'ExponentialHeightFog',fx:'NiagaraActor',model:'SkeletalMeshActor',rig:'SkeletalMeshActor',post:'PostProcessVolume',cache:'Actor'}
export const actorOwner=a=>ownerClasses[a.kind]||'StaticMeshActor'
const aliases={Color:'Constant3Vector',Scalar:'Constant',Parameter:'ScalarParameter',Lerp:'LinearInterpolate',CameraVector:'CameraVectorWS',NormalWS:'VertexNormalWS'}
export const expressionClass=type=>'MaterialExpression'+(aliases[type]||type)
export const actorClass=a=>actorClasses[a.kind]||'StaticMeshComponent'
export const materialModes={BlendMode:{opaque:'BLEND_OPAQUE',masked:'BLEND_MASKED',translucent:'BLEND_TRANSLUCENT',additive:'BLEND_ADDITIVE',modulate:'BLEND_MODULATE',composite:'BLEND_ALPHA_COMPOSITE',holdout:'BLEND_ALPHA_HOLDOUT',colored:'BLEND_TRANSLUCENT_COLORED_TRANSMITTANCE'},ShadingModel:{lit:'MSM_DEFAULT_LIT',unlit:'MSM_UNLIT',clearcoat:'MSM_CLEAR_COAT',subsurface:'MSM_SUBSURFACE',cloth:'MSM_CLOTH'}}
const direct={LightColor:'color',Intensity:'intensity',AttenuationRadius:'distance',OuterConeAngle:'cone',CastShadows:'shadow',CastShadow:'shadow',bVisible:'visible',bHiddenInGame:null,FogDensity:'density',FogInscatteringLuminance:'color',FieldOfView:'fov',CurrentAperture:'aperture',BloomIntensity:'bloom',BloomThreshold:'threshold',AutoExposureBias:'exposure',VignetteIntensity:'vignette',TwoSided:'doubleSided',BlendMode:'blend',ShadingModel:'shading'}
export const actorAnimFields={
 Temperature:['temperature',1000,15000],SourceRadius:['sourceRadius',0,10000],SoftSourceRadius:['softSourceRadius',0,10000],SourceLength:['sourceLength',0,10000],
 InnerConeAngle:['innerCone',0,89],IndirectLightingIntensity:['indirect',0,1000],VolumetricScatteringIntensity:['volumetric',0,1000],
 SourceWidth:['sourceWidth',.01,100000],SourceHeight:['sourceHeight',.01,100000],LightSourceAngle:['sunAngle',0,180],
 CurrentFocalLength:['focalLength',.01,10000],StartDistance:['startDistance',0,10000000],FogHeightFalloff:['heightFalloff',0,100],
 BlendWeight:['blendWeight',0,1]
}
for(const [key,[name]] of Object.entries(actorAnimFields))direct[key]=name
const bool=v=>typeof v==='boolean',finite=Number.isFinite,isColor=t=>t==='FColor'||t==='FLinearColor'
const sat=v=>Math.max(0,Math.min(1,v))
export const toHex=(list,linear=true)=>'#'+list.slice(0,3).map(x=>Math.round(linear?255*(x<=.0031308?12.92*sat(x):1.055*sat(x)**(1/2.4)-.055):x).toString(16).padStart(2,'0')).join('')
export const fromHex=(v,linear=true)=>[1,3,5].map(i=>{const x=parseInt(v.slice(i,i+2),16);return !linear?x:x<=10?x/3294.6:((x/255+.055)/1.055)**2.4})
export const readable=k=>k.replace(/^b(?=[A-Z])/,'').replace(/([a-z0-9])([A-Z])/g,'$1 $2').replaceAll('_',' ')
const groupNames={Material:'材质',Light:'光源',Usage:'用途',Translucency:'半透明',TranslucencySelfShadowing:'半透明自阴影',Blendable:'可混合',PhysicalMaterial:'物理材质',Mobile:'移动设备',RootMotion:'根运动',AdditiveSettings:'叠加设置',Compression:'压缩',Animation:'动画',LightFunction:'光源函数',LightProfiles:'光源配置文件',LightShafts:'光束',Rendering:'渲染',Performance:'性能',RayTracing:'光线追踪',DistanceFieldShadows:'距离场阴影',MaterialExpression:'材质表达式',CameraSettings:'摄像机设置',PostProcessVolumeSettings:'后期处理体积设置',TransformCommon:'变换',Transform:'变换',Activation:'激活',General:'常规',Lens:'镜头',Bloom:'泛光',Exposure:'曝光','Color Grading':'颜色分级',Global:'全局',Shadows:'阴影',Midtones:'中间调',Highlights:'高光',Temperature:'色温',Mesh:'网格体',Navigation:'导航',Cooking:'烘焙',Replication:'复制',Physics:'物理',Lighting:'光照',Collision:'碰撞',StaticMesh:'静态网格体','Image Effects':'图像效果',Film:'胶片',Refraction:'折射'}
const structKeys={Filmback:['SensorWidth','SensorHeight','SensorHorizontalOffset','SensorVerticalOffset'],LensSettings:['MinFocalLength','MaxFocalLength','MinFStop','MaxFStop','MinimumFocusDistance','SqueezeFactor','DiaphragmBladeCount'],FocusSettings:['ManualFocusDistance','bSmoothFocusChanges','FocusSmoothingInterpSpeed','FocusOffset'],LightingChannels:['bChannel0','bChannel1','bChannel2'],LightmassSettings:['IndirectLightingSaturation','ShadowExponent','bUseAreaShadowsForStationaryLight','LightSourceAngle','bUseTwoSidedLighting','DiffuseBoost','EmissiveBoost','ExportResolutionScale'],SecondFogData:['FogDensity','FogHeightFalloff','FogHeightOffset'],PositiveBoundsExtension:[],NegativeBoundsExtension:[]}
const structLabels={ManualFocusDistance:'手动对焦距离',bSmoothFocusChanges:'平滑对焦变化',FocusSmoothingInterpSpeed:'对焦平滑插值速度',FocusOffset:'对焦偏移',SensorWidth:'传感器宽度',SensorHeight:'传感器高度',SensorHorizontalOffset:'传感器水平偏移',SensorVerticalOffset:'传感器垂直偏移',MinFocalLength:'最小焦距',MaxFocalLength:'最大焦距',MinFStop:'最小光圈',MaxFStop:'最大光圈',SqueezeFactor:'挤压系数',MinimumFocusDistance:'最小对焦距离',DiaphragmBladeCount:'光圈叶片数量',bChannel0:'通道 0',bChannel1:'通道 1',bChannel2:'通道 2'}
const cache=new Map()
const allNames=new Set(Object.keys(classes))
export function fieldsFor(type){
 if(cache.has(type))return cache.get(type)
 if(!allNames.has(type))return []
 const chain=[],hide=new Set(),priority=classes[type].priority||[]
 for(let name=type;allNames.has(name);name=classes[name].parent){
  chain.unshift(name)
  for(const g of classes[name].hidden)hide.add(g.toLowerCase())
 }
 const out=[],seen=new Set()
 const cdo=defaults.classes[type]||{}
 for(const owner of chain){
  for(const f of classes[owner].fields){
   if(hide.has(f.group.toLowerCase())||seen.has(f.key)||f.key==='Settings'&&type==='PostProcessVolume')continue
   if(['RelativeLocation','RelativeRotation','RelativeScale3D'].includes(f.key))continue
   const raw=Object.hasOwn(cdo,f.key)?cdo[f.key]:defaults.classes[owner]?.[f.key]
   const item={...f,owner,scope:type,source:classes[owner].path,label:f.label||readable(f.key),category:f.category||f.group.split('|').map(g=>groupNames[g]||readable(g)).join(' / ')}
   if(type==='PostProcessSettings'&&f.group.startsWith('Color Grading|')){
    item.label=({Saturation:'饱和度',Contrast:'对比度',Gamma:'伽马',Gain:'增益',Offset:'偏移',ShadowsMax:'阴影最大值',HighlightsMin:'高光最小值',HighlightsMax:'高光最大值'})[item.label]||item.label
   }
   seen.add(f.key)
   if(raw?.struct&&structKeys[f.key]){
    for(const sub of structKeys[f.key]){
     const v=new RegExp('(?:\\(|,)'+sub+'=([\\w+.-]+)').exec(raw.struct)?.[1]
     if(v===undefined)continue
     const value=v==='True'?true:v==='False'?false:+v
     if(!bool(value)&&!finite(value))continue
     out.push({...item,key:f.key+'.'+sub,label:structLabels[sub]||readable(sub),type:bool(value)?'bool':'float',group:f.group+'|'+f.key,category:item.label,kind:bool(value)?'boolean':'number',initial:value,prop:sub==='ManualFocusDistance'?'focus':undefined})
    }
    continue
   }
   let v=raw,kind=typeof v
   if(v?.enum){item.choices=defaults.enums[v.enum];item.enum=v.enum;v=v.value;kind='enum'}
   else if(Array.isArray(v)&&isColor(f.type)){v=toHex(v,f.type==='FLinearColor');kind='color'}
   else if(Array.isArray(v))kind='vector'
   else if(v===null||v?.asset){kind='asset';v=v?.asset||''}
   else if(v===undefined||typeof v==='object')continue
   if(kind==='string'&&!['FName','FString','FText'].includes(f.type))continue
   if(kind==='enum'&&!item.choices?.length)continue
   if(item.type==='bool'&&!bool(v))continue
   if(kind==='number'&&!finite(v))continue
   item.kind=kind;item.initial=v
   if(direct[f.key]&&(!type.startsWith('MaterialExpression')))item.prop=direct[f.key]
   if(type==='DirectionalLightComponent'&&f.key==='BloomThreshold')delete item.prop
   if(type==='AnimSequence')item.prop=({RateScale:'rate',bLoop:'loop'})[f.key]
   if(type==='Material'&&['ShadingModel','BlendMode'].includes(f.key))item.mode=materialModes[f.key]
   if(type==='PostProcessSettings'&&['ColorContrast','ColorSaturation'].includes(f.key))item.prop=f.key==='ColorContrast'?'contrast':'saturation'
   if(type==='Material'&&f.key==='TwoSided')item.prop='doubleSided'
   if(type==='MaterialExpressionScalarParameter'&&f.key==='DefaultValue')item.prop='value'
   if(type==='MaterialExpressionVectorParameter'&&f.key==='DefaultValue')item.prop='value'
   if(type.startsWith('MaterialExpression')&&f.key==='ParameterName')item.prop='name'
   if(type==='MaterialExpressionConstant'&&f.key==='R'||type==='MaterialExpressionConstant3Vector'&&f.key==='Constant'||type==='MaterialExpressionNoise'&&f.key==='Scale')item.prop='value'
   if(type.startsWith('MaterialExpression')){
    const key=f.key
    if(['ConstA','ConstB','ConstAlpha','ConstExponent','EqualsThreshold','HeightRatio','ReferencePlane','UTiling','VTiling','SpeedX','SpeedY','BaseReflectFraction','Exponent'].includes(key)||type==='MaterialExpressionConstant2Vector'&&['R','G'].includes(key)){
     if(!['MaterialExpressionMin','MaterialExpressionMax'].includes(type))item.constant=({ConstExponent:'Exp',HeightRatio:'HeightRatioInput'})[key]||key.replace(/^Const/,'')
    }
   }
   if(type==='PostProcessSettings'&&f.key==='IndirectLightingIntensity')delete item.prop
   if(f.key==='CurrentFocalLength')item.ClampMin=.01
   if(f.key==='Temperature'){item.ClampMin=1000;item.ClampMax=15000}
   out.push(item)
  }
 }
 const preferred=type.endsWith('LightComponent')?['Mobility','Intensity','IntensityUnits','LightColor','AttenuationRadius','SourceRadius','SoftSourceRadius','SourceLength','InnerConeAngle','OuterConeAngle','bUseTemperature','Temperature','bAffectsWorld','CastShadows','IndirectLightingIntensity','VolumetricScatteringIntensity']:['MaterialDomain','BlendMode','ShadingModel','TwoSided','ParameterName','DefaultValue','RateScale','bLoop','Interpolation']
 const index=(arr,k)=>arr.indexOf(k)<0?9999:arr.indexOf(k)
 const groupOrder=[...new Set([...priority,'Light','Material','Animation','RootMotion','CameraSettings','Current Camera Settings','PostProcessVolumeSettings','ExponentialHeightFogComponent','Rendering',...out.map(f=>f.group)])]
 out.sort((a,b)=>index(groupOrder,a.group)-index(groupOrder,b.group)||index(preferred,a.key)-index(preferred,b.key))
 cache.set(type,out)
 return out
}
export function initializeActorDetails(a,kind){
 const type=actorClasses[kind]
 if(!type)return
 for(const f of fieldsFor(type))if(actorAnimFields[f.key])a[f.prop]=f.initial
}
export function allowedScopes(obj){
 if(obj.nodes)return ['Material']
 if(obj.type)return [expressionClass(obj.type)]
 if(obj.kind==='post')return ['PostProcessVolume','PostProcessSettings']
 if(obj.kind==='model'||obj.kind==='rig')return ['SkeletalMeshComponent','AnimSequence','SkeletalMesh',actorOwner(obj)]
 return [actorClass(obj),actorOwner(obj)]
}
export const getNative=(obj,scope,k,fallback)=>obj?.ue?.[scope]?.[k]??fallback
export function fieldValue(obj,f){
 if(f.constant){
  const legacy=({Panner:['SpeedX'],TextureCoordinate:['UTiling','VTiling'],Constant2Vector:['R','G'],Fresnel:['Exponent'],Power:['Exp'],Add:['B'],Subtract:['B'],Multiply:['B'],Divide:['B']})[obj.type]
  return obj.constants?.[f.constant]??(legacy?.includes(f.constant)?obj.value:f.initial)
 }
 if(f.prop&&Object.hasOwn(obj,f.prop)){
  const v=obj[f.prop]
  if(f.mode)return getNative(obj,f.scope,f.key,f.mode[v]??f.initial)
  if(f.scope==='PostProcessSettings'&&f.kind==='vector')return [...getNative(obj,f.scope,f.key,f.initial).slice(0,3),v]
  return v
 }
 if(f.InlineEditConditionToggle&&f.scope==='PostProcessSettings')return getNative(obj,f.scope,f.key,['BloomIntensity','AutoExposureBias','BloomThreshold','ColorContrast','ColorSaturation','VignetteIntensity'].includes(f.key.slice(10)))
 return getNative(obj,f.scope,f.key,f.initial)
}
export function validateField(f,v){
 const fail=()=>{throw Error('属性值无效 '+f.key)}
 if(f.kind==='number'){
  if(!finite(v)||Math.abs(v)>1e12||v<(f.ClampMin??-Infinity)||v>(f.ClampMax??Infinity)||(/^u?int\d*/.test(f.type)&&!Number.isInteger(v)))fail()
 }else if(f.kind==='boolean'){if(!bool(v))fail()}
 else if(f.kind==='enum'){if(!f.choices.includes(v))fail()}
 else if(f.kind==='color'){if(typeof v!=='string'||!/^#[\da-f]{6}$/i.test(v))fail()}
 else if(f.kind==='vector'){if(!Array.isArray(v)||v.length!==f.initial.length||!v.every(n=>finite(n)&&Math.abs(n)<1e9))fail()}
 else if(f.kind==='asset'){if(typeof v!=='string'||v.length>512||v!==''&&!/^\/[\w./-]+$/u.test(v))fail()}
 else if(typeof v!=='string'||v.length>512||/[\r\n\0]/.test(v))fail()
}
export function validateDetails(obj){
 if(obj.ue===undefined)return
 if(!obj.ue||typeof obj.ue!=='object'||Array.isArray(obj.ue))throw Error('细节数据无效')
 for(const [scope,values] of Object.entries(obj.ue)){
  if(!allowedScopes(obj).includes(scope)||!values||typeof values!=='object'||Array.isArray(values))throw Error('不匹配的属性类型 '+scope)
  for(const [key,v] of Object.entries(values)){
   const f=fieldsFor(scope).find(p=>p.key===key)
   if(!f)throw Error('未知引擎属性 '+key)
   if(f.constant||f.prop&&Object.hasOwn(obj,f.prop)&&(!f.mode&&f.kind!=='vector'||f.mode&&Object.values(f.mode).includes(v)))throw Error('属性应使用已有字段 '+key)
   validateField(f,v)
  }
 }
}
export function writeField(obj,scope,key,value,reset=false){
 if(!allowedScopes(obj).includes(scope))throw Error('此对象不支持 '+scope)
 const f=fieldsFor(scope).find(f=>f.key===key)
 if(!f)throw Error('找不到属性 '+key)
 const v=reset?f.initial:value
 if(!reset)validateField(f,v)
 if(key==='InnerConeAngle')obj.cone=Math.max(v,obj.cone)
 if(key==='OuterConeAngle'&&obj.kind==='spot')obj.innerCone=Math.min(v,obj.innerCone)
 if(key==='bUseInverseSquaredFalloff'&&!v&&obj.ue?.[scope]){delete obj.ue[scope].IntensityUnits;obj.intensity=Math.max(0,obj.intensity)}
 if(key==='LightFalloffExponent'&&v<=0)throw Error('光源衰减指数必须大于零')
 if(key==='IntensityUnits'&&getNative(obj,scope,'bUseInverseSquaredFalloff',true)===false&&v!=='UNITLESS')throw Error('请先启用反平方衰减')
 if(f.key==='ParameterName'&&(!String(v).trim()||v==='None'))throw Error('参数名不能为空')
 const shadow=obj.ue?.[scope]
 if(shadow)delete shadow[key]
 if(f.constant){(obj.constants??={})[f.constant]=v;return}
 if(f.InlineEditConditionToggle&&scope==='PostProcessSettings'){((obj.ue??={})[scope]??={})[key]=v;return}
 if(f.prop&&Object.hasOwn(obj,f.prop)){
  if(f.mode){
   const mapped=Object.keys(f.mode).find(k=>f.mode[k]===v)
   obj[f.prop]=mapped||'lit'
  }else if(f.kind==='vector'){obj[f.prop]=v[3]}
  else obj[f.prop]=v
  if(f.kind!=='vector'&&(f.mode?Object.values(f.mode).includes(v):true))return
 }
 if(!reset&&JSON.stringify(f.initial)!==JSON.stringify(v))((obj.ue??={})[scope]??={})[key]=structuredClone(v)
}
export function detailAction(level,production,a){
 if(a.op!=='setDetails')return false
 const obj=a.material?production.materials.find(m=>m.id===a.material):level.actors.find(o=>o.id===a.id)
 const target=a.node?obj?.nodes?.find(n=>n.id===a.node):obj
 if(!target)throw Error('细节目标不存在')
 if(!allowedScopes(target).includes(a.scope))throw Error('此对象不支持 '+a.scope)
 if(!a.values&&!a.reset||a.values&&(typeof a.values!=='object'||Array.isArray(a.values))||a.reset&&!Array.isArray(a.reset))throw Error('未提供细节值或格式错误')
 const has=(key)=>Object.hasOwn(a.values||{},key)||a.reset?.includes(key)
 const previous=getNative(target,a.scope,'IntensityUnits','UNITLESS')
 for(const [k,v] of Object.entries(a.values||{}))if(k!=='IntensityUnits')writeField(target,a.scope,k,v)
 for(const k of a.reset||[])if(k!=='IntensityUnits')writeField(target,a.scope,k,null,true)
 if(has('IntensityUnits')){
  const reset=!!a.reset?.includes('IntensityUnits')
  writeField(target,a.scope,'IntensityUnits',a.values?.IntensityUnits,reset)
  const next=getNative(target,a.scope,'IntensityUnits','UNITLESS')
  if(!has('Intensity'))target.intensity=convertIntensity(target,previous,next)
 }
 return true
}
export function propertyCatalog(){
 return Object.fromEntries([...new Set([...Object.values(actorClasses),...Object.values(ownerClasses),'StaticMeshActor',...Object.keys(classes).filter(k=>k.startsWith('MaterialExpression')),'StaticMeshComponent','Material','AnimSequence','SkeletalMesh','PostProcessSettings'])].map(k=>[k,fieldsFor(k).map(f=>f.key)]))
}
