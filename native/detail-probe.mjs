import fs from 'node:fs'
import {join,resolve} from 'node:path'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import {actor,newMaterial,materialNode} from '../src/authoring.js'
import {nativePatch} from '../src/detail-rules.js'
import {writeField} from '../src/detail-model.js'
const check=resolve(process.env.FLUX_AUDIT_PROJECT||(process.env.FLUX_PROJECT||'E:/UEWork/FluxNiagara58')+'Audit')
const ue=resolve(process.env.UE58_ENGINE||'D:/Program Files/Epic Games/UE_5.8/Engine')
fs.mkdirSync(check,{recursive:true})
if(!fs.existsSync(join(check,'CurveReview.uproject')))fs.copyFileSync('native/FluxNiagara58.uproject',join(check,'CurveReview.uproject'))
const rows=[
 ['point','PointLightComponent',{bUseTemperature:true,Temperature:3300,LightColor:'#ff7733',IntensityUnits:'LUMENS',Intensity:1750,AttenuationRadius:755,SourceRadius:18,SoftSourceRadius:7,SourceLength:16,ShadowBias:.41,ShadowSlopeBias:.67,SpecularScale:.5,DiffuseScale:.8,IndirectLightingIntensity:2,VolumetricScatteringIntensity:.4,MaxDrawDistance:5000,MaxDistanceFadeRange:500,'LightingChannels.bChannel2':true}],
 ['spot','SpotLightComponent',{InnerConeAngle:17,OuterConeAngle:48,bUseInverseSquaredFalloff:false,LightFalloffExponent:3.2}],
 ['rect','RectLightComponent',{SourceWidth:90,SourceHeight:120}],
 ['sun','DirectionalLightComponent',{LightSourceAngle:2.3,LightSourceSoftAngle:.4,bAtmosphereSunLight:false}],
 ['camera','CineCameraComponent',{'Filmback.SensorWidth':32,'FocusSettings.ManualFocusDistance':1200,CurrentAperture:4,CurrentFocalLength:41}],
 ['fog','ExponentialHeightFogComponent',{FogDensity:.06,StartDistance:140,FogHeightFalloff:.8,bEnableVolumetricFog:true,VolumetricFogDistance:2200}],
 ['post','PostProcessSettings',{bOverride_ColorGain:true,ColorGain:[1,.3,.8,1],BloomIntensity:.32,BloomThreshold:1.3,VignetteIntensity:.64}],
 ['rig','AnimSequence',{RateScale:.7,Interpolation:'STEP',bEnableRootMotion:true,RootMotionRootLock:'ZERO',bForceRootLock:true}],
 ['rig','SkeletalMesh',{PositiveBoundsExtension:[4,6,8],bEnablePerPolyCollision:true}],
 ['mat','Material',{TwoSided:true,BlendMode:'BLEND_MASKED',OpacityMaskClipValue:.42,bFullyRough:true,Wireframe:true}],
 ['param','MaterialExpressionScalarParameter',{ParameterName:'FluxGain',DefaultValue:3.5,Group:'Glow',SortPriority:5,SliderMin:-1,SliderMax:8}]
]
const patches=rows.map(([kind,scope,v])=>{
 const obj=kind==='mat'?newMaterial():kind==='param'?materialNode('Parameter','gain',0,0):actor(kind,'sample')
 for(const [k,value] of Object.entries(v))writeField(obj,scope,k,value)
 return nativePatch(obj,scope)
})
const schema=JSON.parse(fs.readFileSync('src/details-profile.json','utf8')).classes
fs.writeFileSync(join(check,'details-schema.json'),JSON.stringify(schema))
fs.writeFileSync(join(check,'details-probe.json'),JSON.stringify(patches))
for(const name of ['detail_probe.py','apply_details.py'])fs.copyFileSync('native/'+name,join(check,name))
const proof=join(check,'details-readback.json'),start=Date.now()
const log=fs.openSync(join(check,'detail-readback-commandlet.log'),'w')
try{
 execFileSync(join(ue,'Binaries/Win64/UnrealEditor-Cmd.exe'),[join(check,'CurveReview.uproject'),'-run=pythonscript','-script='+join(check,'detail_probe.py'),'-unattended','-NoP4','-nullrhi','-nosound','-nosplash','-nopause','-abslog='+join(check,'detail_probe.log')],{windowsHide:true,stdio:['ignore',log,log]})
}finally{fs.closeSync(log)}
assert.ok(fs.statSync(proof).mtimeMs>=start-1500)
const read=JSON.parse(fs.readFileSync(proof,'utf8'))
assert.equal(read.length,rows.length)
for(const [i,r] of read.entries()){
 assert.deepEqual(r.skipped,{})
 assert.deepEqual(r.verified.sort(),Object.keys(patches[i].values).sort())
}
fs.mkdirSync('test-output',{recursive:true});fs.copyFileSync(proof,'test-output/details-readback.json')
console.log('UE transient readback:',read.length,'types,',read.reduce((n,r)=>n+r.verified.length,0),'values')
