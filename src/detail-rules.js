import {fieldsFor,fieldValue,readable,actorClass,allowedScopes} from './detail-model.js'

// The web editor implements the documented EditCondition grammar without running code from a project.
const norm=v=>String(v).split('::').at(-1).replaceAll('_','').toLowerCase()
function condition(source,values){
 if(!source)return true
 if(source==='false')return false
 return String(source).split('||').some(part=>part.split('&&').every(term=>{
  const pair=/^\s*(!?)\s*(\w+)(?:\s*(==|!=|>=|<=|>|<)\s*([\w:.-]+))?\s*$/.exec(term.replace(/[()]/g,''))
  if(!pair||!Object.hasOwn(values,pair[2]))return true
  const [,neg,key,op,rhs]=pair,value=values[key]
  if(!op)return neg?!value:!!value
  const equal=rhs==='nullptr'?!value:norm(value)===norm(rhs)
  return ({'==':equal,'!=':!equal,'>':value>+rhs,'<':value<+rhs,'<=':value<=+rhs,'>=':value>=+rhs})[op]
 }))
}
export function valuesFor(obj,scope){
 return Object.fromEntries(fieldsFor(scope).map(f=>[f.key,fieldValue(obj,f)]))
}
// Runtime/Engine/Private/{Components/*LightComponent*,Materials/Material}.cpp ::CanEditChange
export function canEdit(f,v){
 const k=f.key
 if(!condition(f.EditCondition,v))return false
 if(f.scope.endsWith('LightComponent')){
  if(k==='Temperature')return !!v.bUseTemperature
  if(k==='IntensityUnits')return v.bUseInverseSquaredFalloff!==false
  if(k==='LightFalloffExponent')return !v.bUseInverseSquaredFalloff
  if(k==='IESBrightnessScale')return !!v.IESTexture&&v.bUseIESBrightness
  if(k==='VolumetricScatteringIntensity'||k.startsWith('LightingChannels.'))return v.Mobility!=='STATIC'
  if(k==='bCastShadowsFromCinematicObjectsOnly')return v.Mobility==='MOVABLE'
  if(['ShadowBias','ShadowSlopeBias','ShadowSharpen','ShadowResolutionScale','CastDynamicShadows','CastStaticShadows','bCastVolumetricShadow','ContactShadowLength'].includes(k))return v.CastShadows!==false
  if(['LightFunctionScale','LightFunctionFadeDistance','DisabledBrightness'].includes(k))return !!v.LightFunctionMaterial
  if(k==='LowerHemisphereColor')return v.bLowerHemisphereIsBlack!==false
 }
 if(f.scope==='Material'){
  const domain=v.MaterialDomain,surface=domain==='MD_SURFACE',post=domain==='MD_POST_PROCESS',trans=!['BLEND_MASKED','BLEND_OPAQUE'].includes(v.BlendMode)
  if(k==='ShadingModel')return surface||domain==='MD_VOLUME'
  if(k==='BlendMode')return !['MD_LIGHT_FUNCTION','MD_POST_PROCESS'].includes(domain)||!!(post&&v.BlendableOutputAlpha)
  if(['PhysMaterial','PhysMaterialMask','MaterialDecalResponse','bFullyRough','bNormalCurvatureToRoughness','TwoSided','bUseLightmapDirectionality','bUseHQForwardReflections','bForwardBlendsSkyLightCubemaps','bUsePlanarForwardReflections'].includes(k))return surface
  if(['OpacityMaskClipValue','DitherOpacityMask'].includes(k))return v.BlendMode==='BLEND_MASKED'||!!(trans&&v.bCastDynamicShadowAsMasked)
  if(k==='bCastDynamicShadowAsMasked')return trans
  if(k==='bHasPixelAnimation')return surface&&!trans
  if(k==='bIsSky')return !trans&&domain!=='MD_DEFERRED_DECAL'&&v.ShadingModel==='MSM_UNLIT'
  if(f.group==='Refraction')return surface&&trans&&(k==='RefractionMethod'||!!v.RefractionMethod&&v.RefractionMethod!=='RM_NONE')
  if(f.group==='PostProcessMaterial')return post
  if(post&&['bTangentSpaceNormal','bDisableDepthTest','bUseMaterialAttributes'].includes(k))return false
  if(f.group.startsWith('Translucency'))return trans&&domain!=='MD_DEFERRED_DECAL'&&(k!=='bApplyCloudFogging'||v.bUseTranslucencyVertexFog)
 }
 return true
}
export function visibleField(f,v){
 if(f.InlineEditConditionToggle)return false
 if(f.EditConditionHides&&!canEdit(f,v))return false
 if(f.scope==='Material'){
  if(f.group==='PostProcessMaterial'&&v.MaterialDomain!=='MD_POST_PROCESS')return false
  if(f.group==='LightFunctionMaterial'&&v.MaterialDomain!=='MD_LIGHT_FUNCTION')return false
 }
 return true
}
const enumText={CANDELAS:'坎德拉 (cd)',LUMENS:'流明 (lm)',EV:'EV100',NITS:'尼特 (cd/m²)',UNITLESS:'无单位',MOVABLE:'可移动',STATIONARY:'静止',STATIC:'静态',MD_SURFACE:'表面',MD_POST_PROCESS:'后期处理',MD_DEFERRED_DECAL:'延迟贴花',MD_LIGHT_FUNCTION:'光源函数',MD_UI:'用户界面',MD_VOLUME:'体积',MSM_DEFAULT_LIT:'默认光照',MSM_UNLIT:'无光照',MSM_CLEAR_COAT:'透明涂层',MSM_SUBSURFACE:'次表面',MSM_CLOTH:'布料',BLEND_OPAQUE:'不透明',BLEND_MASKED:'遮罩',BLEND_TRANSLUCENT:'半透明',BLEND_ADDITIVE:'叠加',BLEND_MODULATE:'调制',BLEND_ALPHA_COMPOSITE:'Alpha 合成',BLEND_ALPHA_HOLDOUT:'Alpha 保留',LINEAR:'线性',STEP:'步进',REF_POSE:'参考姿势',ANIM_FIRST_FRAME:'动画第一帧',ZERO:'零',NUMERIC:'数值'}
export const choiceName=k=>enumText[k]||readable(k.toLowerCase()).replace(/\b\w/g,c=>c.toUpperCase())
const keys=s=>new Set(s.split(' '))
const light=keys('bUseTemperature Temperature bAffectsWorld Intensity IntensityUnits LightColor AttenuationRadius CastShadows CastDynamicShadows bVisible bUseInverseSquaredFalloff LightFalloffExponent InnerConeAngle OuterConeAngle MaxDrawDistance MaxDistanceFadeRange ShadowBias ShadowSlopeBias ShadowSharpen ShadowResolutionScale LightSourceAngle SourceWidth SourceHeight SourceRadius SoftSourceRadius SourceLength LowerHemisphereColor bLowerHemisphereIsBlack DiffuseScale SpecularScale')
const runtime={
 Material:keys('TwoSided Wireframe bTangentSpaceNormal bDisableDepthTest bFullyRough BlendMode ShadingModel OpacityMaskClipValue bUseTranslucencyVertexFog bUseAlphaToCoverage MaxWorldPositionOffsetDisplacement RefractionMethod RefractionDepthBias RefractionCoverageMode'),
 AnimSequence:keys('Interpolation RateScale bLoop bForceRootLock RootMotionRootLock bEnableRootMotion'),
 PostProcessSettings:keys('BloomIntensity BloomThreshold VignetteIntensity AutoExposureBias ColorSaturation ColorContrast ColorOffset ColorGamma ColorGain SceneColorTint'),
 PostProcessVolume:keys('bEnabled BlendWeight Priority'),
 CineCameraComponent:keys('CurrentFocalLength CurrentAperture Filmback.SensorWidth FocusSettings.ManualFocusDistance FocusSettings.FocusOffset CustomNearClippingPlane Overscan'),
 ExponentialHeightFogComponent:keys('FogDensity FogInscatteringLuminance StartDistance FogHeightFalloff bEnableVolumetricFog VolumetricFogScatteringDistribution VolumetricFogAlbedo VolumetricFogEmissive VolumetricFogExtinctionScale VolumetricFogDistance VolumetricFogStartDistance VolumetricFogNearFadeInDistance'),
 SkeletalMesh:keys('PositiveBoundsExtension NegativeBoundsExtension')
}
export function previewable(f,v){
 if(f.InlineEditConditionToggle&&f.key.startsWith('bOverride_')){
  const value=fieldsFor(f.scope).find(p=>p.key===f.key.slice(10))
  return !!value&&previewable(value,v)
 }
 if(f.key.startsWith('LightingChannels.')&&['StaticMeshComponent','SkeletalMeshComponent','PointLightComponent','DirectionalLightComponent','RectLightComponent','SpotLightComponent'].includes(f.scope))return true
 if(f.key==='bEvaluateWorldPositionOffset'&&['StaticMeshComponent','SkeletalMeshComponent'].includes(f.scope))return true
 if(f.scope==='PostProcessSettings'&&/^Color(Saturation|Contrast|Gamma|Gain|Offset)(Shadows|Midtones|Highlights)?$|^ColorCorrection(ShadowsMax|HighlightsMin|HighlightsMax)$/.test(f.key))return true
 if(f.key==='VolumetricScatteringIntensity')return ['PointLightComponent','SpotLightComponent','DirectionalLightComponent'].includes(f.scope)
 if(['StaticMeshComponent','SkeletalMeshComponent','NiagaraComponent'].includes(f.scope)&&['bRenderInMainPass','bVisibleInSceneCaptureOnly','MinDrawDistance','LDMaxDrawDistance','TranslucencySortPriority','BoundsScale','bCastDynamicShadow'].includes(f.key))return true
 if(f.scope==='NiagaraComponent'&&f.key==='bAutoActivate')return true
 if(f.scope==='SkeletalMeshComponent'&&['bPauseAnims','bNoSkeletonUpdate','GlobalAnimRateScale'].includes(f.key))return true
 if(f.scope.endsWith('LightComponent'))return light.has(f.key)&&!(f.scope==='RectLightComponent'&&f.key.startsWith('Shadow'))
 if(f.scope==='Material'&&f.key==='BlendMode'&&v.BlendMode==='BLEND_TRANSLUCENT_COLORED_TRANSMITTANCE')return false
 if(f.scope==='Material'&&f.key==='ShadingModel')return ['MSM_DEFAULT_LIT','MSM_UNLIT','MSM_CLEAR_COAT','MSM_CLOTH'].includes(v.ShadingModel)
 if(f.scope.startsWith('MaterialExpression'))return !!(f.constant||f.prop)||['Desc','Group','SortPriority','SliderMin','SliderMax','bFractionalPart','Period','ClampMode','MinDefault','MaxDefault','ConstA','ConstB','ConstMin','ConstMax','ConstValue','R','G','B','A','OutputMin','OutputMax'].includes(f.key)
 return runtime[f.scope]?.has(f.key)||['bVisible','CastShadow'].includes(f.key)
}
export function describeDetails(production,{id,material,node,scope,query=''}) {
 const level=production.levels.find(l=>l.id===production.level)
 let obj=material?production.materials.find(m=>m.id===material):level.actors.find(a=>a.id===id)
 if(node)obj=obj?.nodes?.find(n=>n.id===node)
 if(!obj)throw Error('请指定有效的 Actor、材质或材质节点')
 const scopes=allowedScopes(obj)
 scope??=scopes[0]
 if(!scopes.includes(scope))throw Error('此对象支持 '+scopes.join(', '))
 const v=valuesFor(obj,scope),q=norm(query).replaceAll(' ','')
 return {scopes,scope,fields:fieldsFor(scope).filter(f=>!q||norm([f.key,f.label,f.category,f.group,f.owner].join(' ')).replaceAll(' ','').includes(q)).map(f=>({
  key:f.key,label:f.label,type:f.kind,category:f.category,value:v[f.key],default:f.initial,choices:f.choices,min:f.ClampMin,max:f.ClampMax,
  enabled:canEdit(f,v),visible:visibleField(f,v),condition:f.EditCondition,advanced:!!f.AdvancedDisplay,inline:!!f.InlineEditConditionToggle,
  preview:previewable(f,v),source:f.source+'#L'+f.line
 }))}
}
export function nativePatch(obj,scope=actorClass(obj)){
 const fields=fieldsFor(scope),v=valuesFor(obj,scope)
 const changed=fields.filter(f=>JSON.stringify(v[f.key])!==JSON.stringify(f.initial))
 const result=Object.fromEntries(changed.map(f=>[f.key,v[f.key]]))
 return {format:'flux-ue-properties-1',scope,values:result}
}
