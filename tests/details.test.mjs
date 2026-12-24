import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as T from 'three/webgpu'
import {Studio,catalog} from '../src/actions.js'
import {preset,validate} from '../src/model.js'
import {actors,actor,activeLevel,materialNode,newMaterial,operations,checkMaterial,materialDefaults,frameLevel} from '../src/authoring.js'
import {allowedScopes,validateDetails,fieldValue,fieldsFor,validateField,writeField,propertyCatalog} from '../src/detail-model.js'
import {canEdit,valuesFor,visibleField,describeDetails,nativePatch,previewable} from '../src/detail-rules.js'
import {instantiate} from '../src/content.js'
import {temperatureRGB,brightness} from '../src/lighting.js'
import {convertIntensity} from '../src/photometry.js'
import {asHSV,fromHSV} from '../src/grade-math.js'
import {meshMaterial} from '../src/materials.js'
const project=()=>new Studio(preset('basic')),obj=(s,id)=>activeLevel(s.p.production).actors.find(a=>a.id===id)
const edit=(id,scope,values)=>({op:'setDetails',id,scope,values})
const point='PointLightComponent',spot='SpotLightComponent'
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-5, x+' != '+y)
test('all source-derived details have typed defaults, source lines and resettable model values',()=>{
 const rows=[]
 for(const [scope,keys] of Object.entries(propertyCatalog())){
  const fields=fieldsFor(scope),v=Object.fromEntries(fields.map(f=>[f.key,f.initial]))
  assert.equal(new Set(keys).size,keys.length)
  for(const f of fields){
   assert.ok(f.source.endsWith('.h')&&f.line>0&&f.owner&&f.category&&f.label)
   validateField(f,f.initial)
   assert.equal(typeof canEdit(f,v),'boolean')
  }
  rows.push({scope,fields:keys.length,rows:fields.filter(f=>!f.InlineEditConditionToggle).length,initiallyAvailable:fields.filter(f=>visibleField(f,v)).length,preview:fields.filter(f=>!f.InlineEditConditionToggle&&previewable(f,v)).length})
 }
 for(const [scope,n] of Object.entries({PointLightComponent:73,SpotLightComponent:75,DirectionalLightComponent:106,RectLightComponent:74,Material:118,AnimSequence:21,PostProcessSettings:220,SkeletalMesh:20,NiagaraComponent:90}))assert.ok(rows.find(row=>row.scope===scope).rows>=n,scope)
 const targets=[...Object.keys(actors).map(kind=>actor(kind,'probe')),...Object.keys(operations).filter(t=>t!=='Output').map(t=>materialNode(t,'probe',0,0)),newMaterial()]
 let combinations=0
 for(const target of targets)for(const scope of allowedScopes(target))for(const f of fieldsFor(scope)){
  const copy=structuredClone(target)
  writeField(copy,scope,f.key,null,true)
  validateDetails(copy)
  if(copy.kind)actor(copy.kind,copy.id,copy)
  if(copy.type){const m=newMaterial();m.nodes.push(copy);checkMaterial(m)}
  assert.deepEqual(fieldValue(copy,f),f.initial,scope+'.'+f.key)
  combinations++
 }
 assert.ok(combinations>3000)
 fs.mkdirSync('test-output',{recursive:true})
 fs.writeFileSync('test-output/details-coverage.json',JSON.stringify({combinations,rows},null,2))
})
test('camera, light, animation, post process, material and parameter use one atomic command and project history',()=>{
 const s=project(),before=structuredClone(s.p)
 const batch=[edit('peach',point,{bUseTemperature:true,Temperature:3500,AttenuationRadius:680,ShadowBias:.3,'LightingChannels.bChannel1':true}),
  edit('cine','CineCameraComponent',{'Filmback.SensorWidth':32,'FocusSettings.ManualFocusDistance':182,CurrentFocalLength:51}),
  edit('grade','PostProcessSettings',{ColorSaturation:[.7,.5,1,.2],bOverride_ColorGain:true,ColorGain:[.5,1,.5,.9]}),
  {op:'actor',id:'hero',kind:'rig'},edit('hero','AnimSequence',{RateScale:.7,Interpolation:'STEP',bForceRootLock:true}),
  {op:'setDetails',material:'rim',scope:'Material',values:{BlendMode:'BLEND_MASKED',OpacityMaskClipValue:.45,TwoSided:false}},
  {op:'setDetails',material:'rim',node:'gain',scope:'MaterialExpressionScalarParameter',values:{Group:'Fire',ParameterName:'Flux',SortPriority:7,DefaultValue:2.4,SliderMax:5}}]
 s.apply(batch)
 const round=validate(JSON.parse(JSON.stringify(s.p)))
 assert.deepEqual(round.production,s.p.production)
 assert.equal(obj(s,'peach').temperature,3500);assert.equal(obj(s,'cine').focus,182)
 assert.equal(obj(s,'grade').saturation,.2);assert.equal(obj(s,'hero').rate,.7)
 const m=round.production.materials[0],gain=m.nodes.find(n=>n.id==='gain')
 assert.equal(m.blend,'masked');assert.equal(m.doubleSided,false);assert.equal(gain.value,2.4)
 assert.equal(gain.ue.MaterialExpressionScalarParameter.Group,'Fire')
 assert.deepEqual(valuesFor(obj(s,'grade'),'PostProcessSettings').ColorSaturation,[.7,.5,1,.2])
 assert.equal(nativePatch(gain,'MaterialExpressionScalarParameter').values.ParameterName,'Flux')
 s.history();assert.deepEqual(s.p.production,before.production);s.history(true)
 assert.deepEqual(s.p.production,round.production)
 const snapshot=structuredClone(s.p)
 for(const invalid of [edit('peach',point,{Temperature:20000}),edit('cine',point,{Temperature:2000}),edit('peach',point,{IntensityUnits:'INVALID'}),edit('peach',point,{Unknown:0}),edit('grade','PostProcessSettings',{ColorGain:[1,2,3]}),edit('hero','AnimSequence',{RateScale:Infinity}),edit('peach',point,{bUseTemperature:3}),edit('peach',point,{LightColor:'red'})]){
  assert.throws(()=>s.apply([edit('peach',point,{Temperature:5000}),invalid]))
  assert.deepEqual(s.p,snapshot)
 }
})
test('native edit conditions follow parent switches, mobility, IES, blend mode and post overrides',()=>{
 const s=project(),state=(args,k)=>describeDetails(s.p.production,args).fields.find(f=>f.key===k)
 const p={id:'peach'},m={material:'rim'},post={id:'grade',scope:'PostProcessSettings'}
 assert.equal(state(p,'Temperature').enabled,false);assert.equal(state(p,'IntensityUnits').enabled,true)
 assert.equal(state(p,'LightFalloffExponent').enabled,false);assert.equal(state(p,'bUseIESBrightness').enabled,false)
 assert.equal(state(m,'OpacityMaskClipValue').enabled,false);assert.equal(state(post,'ColorGain').enabled,false)
 s.apply([edit('peach',point,{bUseTemperature:true,bUseInverseSquaredFalloff:false,Mobility:'STATIC',IESTexture:'/Game/IES/Studio.Studio'}),
  {op:'setDetails',material:'rim',scope:'Material',values:{BlendMode:'BLEND_MASKED'}},edit('grade','PostProcessSettings',{bOverride_ColorGain:true})])
 assert.equal(state(p,'Temperature').enabled,true);assert.equal(state(p,'IntensityUnits').enabled,false)
 assert.equal(state(p,'IntensityUnits').value,'UNITLESS');assert.equal(state(p,'bUseIESBrightness').enabled,true)
 assert.equal(state(p,'VolumetricScatteringIntensity').enabled,false);assert.equal(state(p,'LightFalloffExponent').enabled,true)
 assert.equal(state(m,'OpacityMaskClipValue').enabled,true);assert.equal(state(post,'ColorGain').enabled,true)
 assert.equal(state(p,'IESTexture').preview,false)
 assert.ok(catalog().production.detailProperties[point].includes('LightColor'))
 assert.equal(describeDetails(s.p.production,{id:'peach',query:'衰减半径'}).fields[0].key,'AttenuationRadius')
})
test('photometric unit conversion preserves brightness, and spot cone edits constrain the other cone',()=>{
 const s=project()
 for(const [kind,scope] of [['point',point],['spot',spot],['rect','RectLightComponent']]){
  const a=actor(kind,'lamp',{intensity:42,...(kind==='rect'?{}:{sourceRadius:20}),ue:{[scope]:{IntensityUnits:'CANDELAS'}}})
  s.apply([{op:'actor',id:'lamp',kind,values:a}])
  for(const unit of ['LUMENS','NITS','EV','UNITLESS','CANDELAS']){
   s.apply([edit('lamp',scope,{IntensityUnits:unit})])
   near(brightness(a),brightness(obj(s,'lamp')))
  }
  if(kind==='spot'){
   s.apply([edit('lamp',scope,{InnerConeAngle:60})]);assert.equal(obj(s,'lamp').cone,60)
   s.apply([edit('lamp',scope,{OuterConeAngle:20})]);assert.equal(obj(s,'lamp').innerCone,20)
  }
  s.apply([{op:'actor',id:'lamp',remove:true}])
 }
 near(convertIntensity({kind:'point',intensity:1},'CANDELAS','LUMENS'),4*Math.PI)
 near(convertIntensity({kind:'point',intensity:.125},'CANDELAS','EV'),-3)
 near(brightness(actor('point','test')),8)
 const warm=temperatureRGB(1800),cold=temperatureRGB(10000)
 assert.ok(warm[0]>warm[2]&&cold[2]>cold[0])
 assert.deepEqual(temperatureRGB(100),temperatureRGB(1000))
})
test('real animation clips can be switched between stepped and linear without mutating their source; all root lock modes',()=>{
 const b=new T.Bone();b.name='Root';b.position.set(2,0,0)
 const track=new T.VectorKeyframeTrack('Root.position',[0,1],[4,0,0,8,0,0])
 const data={scene:b,animations:[new T.AnimationClip('test',1,[track])],scale:1,center:new T.Vector3()}
 const info=instantiate(data),a=actor('rig','r')
 const sample=()=>{info.update(a,.5);return info.boneNodes[0].position.x}
 near(sample(),6);writeField(a,'AnimSequence','Interpolation','STEP');near(sample(),4)
 assert.equal(track.getInterpolation(),T.InterpolateLinear)
 writeField(a,'AnimSequence','Interpolation','LINEAR');near(sample(),6)
 writeField(a,'AnimSequence','bForceRootLock',true)
 for(const [mode,x] of [['REF_POSE',2],['ANIM_FIRST_FRAME',4],['ZERO',0]]){
  writeField(a,'AnimSequence','RootMotionRootLock',mode);near(sample(),x)
 }
 writeField(a,'AnimSequence','bForceRootLock',false);near(sample(),6)
})
test('material expression constants, parameter controls and material pipeline properties use edited values',()=>{
 const s=project(),m=s.p.production.materials[0],n=m.nodes.find(n=>n.type==='Multiply')
 writeField(n,'MaterialExpressionMultiply','ConstB',.75)
 assert.equal(({...materialDefaults(n),...n.constants}).B,.75)
 for(const [k,v] of Object.entries({BlendMode:'BLEND_MASKED',OpacityMaskClipValue:.54,Wireframe:true,TwoSided:false,bFullyRough:true}))writeField(m,'Material',k,v)
 const mat=meshMaterial(m)
 assert.equal(mat.alphaTest,.54);assert.equal(mat.wireframe,true);assert.equal(mat.side,T.FrontSide);mat.dispose()
 writeField(m,'Material','BlendMode','BLEND_TRANSLUCENT');writeField(m,'Material','bDisableDepthTest',true)
 const tr=meshMaterial(m)
 assert.equal(tr.depthTest,false);assert.equal(tr.transparent,true);tr.dispose()
 s.apply([{op:'levelTrack',id:'blue',prop:'temperature',keys:[[0,3000],[1,6000]]}])
 near(frameLevel(activeLevel(s.p.production),.5).actors.find(a=>a.id==='blue').temperature,4500)
})
test('inline grading RGB and HSV controls round-trip neutral, HDR, signed offset and pure hues',()=>{
 for(const v of [[1,1,1,1],[.45,1,1,1],[1.8,.55,.5,.73],[0,1,.4,1],[-.6,.75,-.1,0],[0,0,0,0]]){
  const lo=Math.min(...v)<0?-1:0
  const rgb=fromHSV(asHSV(v,lo),lo)
  v.forEach((n,i)=>near(rgb[i],n))
 }
 assert.deepEqual(asHSV([.45,1,1,1]),[180,.55,1,1])
 const s=project()
 const rows=describeDetails(s.p.production,{id:'grade',scope:'PostProcessSettings',query:'ColorGainMidtones'}).fields
 assert.ok(rows.length===2&&rows.every(row=>row.preview))
})
