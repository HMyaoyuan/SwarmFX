import {verifyVfx} from './vfx-gpu.mjs'
// Use the production viewport and post-processing with a real offscreen Dawn texture.
import {createCanvas,ImageData} from '@napi-rs/canvas'
import {create,globals} from 'webgpu'
import {Studio} from '../src/actions.js'
import {decodeEnvironment} from '../src/environment.js'
import {createStage} from '../src/stage.js'
import {camera,createGPU} from '../src/gpu.js'
import {actor,primitives,activeLevel} from '../src/authoring.js'
import {validate} from '../src/model.js'
import {importFiles} from '../src/content.js'
import {models,hjson} from './fixtures.mjs'
import 'fake-indexeddb/auto'
import fs from 'node:fs'
import assert from 'node:assert/strict'
Object.assign(globalThis,globals)
const dawn=create([]),adapter=await dawn.requestAdapter(),device=await adapter.requestDevice()
const rows=[],errors=[],W=320,H=192
device.addEventListener('uncapturederror',e=>{errors.push(e.error.message);console.error(e.error.message)})
globalThis.ProgressEvent??=class {}
globalThis.requestAnimationFrame=cb=>setImmediate(cb)
globalThis.window=globalThis.self={requestAnimationFrame:()=>0,cancelAnimationFrame(){},devicePixelRatio:1,innerWidth:W,innerHeight:H}
Object.defineProperty(navigator,'gpu',{value:dawn,configurable:true})
const stub={addEventListener(){},removeEventListener(){}}
let color
const context={configure(c){color?.destroy();color=device.createTexture({size:[W,H],format:c.format,usage:GPUTextureUsage.COPY_SRC|GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING})},getCurrentTexture(){return color},unconfigure(){}}
const canvas={...stub,width:W,height:H,clientWidth:W,clientHeight:H,isConnected:true,style:{},getContext:()=>context,getRootNode:()=>stub,ownerDocument:stub,setAttribute(){}}
context.canvas=canvas
const read=device.createBuffer({size:W*H*4,usage:GPUBufferUsage.MAP_READ|GPUBufferUsage.COPY_DST})
const engine=await createGPU(device),dest=device.createTexture({size:[W,H],format:'rgba8unorm',usage:GPUTextureUsage.RENDER_ATTACHMENT})
const st=new Studio(),ui={time:1.05}
const app={st,ui,view:{engine:()=>engine}}
let stage
async function frame(){
 for(let i=0;i<3;i++){
   engine.draw(dest.createView(),st.p,ui.time,camera(),W,H,1,1/60,st.rev)
   stage.renderer.updateFrame(1/60)
   stage.render()
   await device.queue.onSubmittedWorkDone()
   await new Promise(res=>setImmediate(res))
 }
 const enc=device.createCommandEncoder()
 enc.copyTextureToBuffer({texture:color},{buffer:read,bytesPerRow:W*4},[W,H])
 device.queue.submit([enc.finish()])
 await read.mapAsync(GPUMapMode.READ)
 const pix=new Uint8Array(read.getMappedRange()).slice()
 read.unmap()
 assert.deepEqual(errors,[])
 assert.ok(pix.some((v,i)=>i%4!==3&&v>35),'empty frame')
 return pix
}
function delta(group,key,before,after){
 let changed=0,abs=0
 for(let i=0;i<after.length;i+=4){
   const d=Math.abs(after[i]-before[i])+Math.abs(after[i+1]-before[i+1])+Math.abs(after[i+2]-before[i+2])
   if(d>3)changed++
   abs+=d
 }
 if(changed<=5)console.log('diagnostic',JSON.stringify(stage.inspect()),[...before.slice(0,4)],new Set(before).size,new Set(after).size,stage.objects.get('fx')?.root.visible)
 assert.ok(changed>5,key+' changed '+changed+' px')
 rows.push({group,key,test:'WebGPU 同机位差分，RGB 总差超过 3 的像素 '+changed+' / '+W*H,changed,abs})
}
async function compare(group,key,actions,base){
 st.apply(actions)
 const image=await frame()
 delta(group,key,base,image)
 assert.ok(st.history())
}
try{
 stage=await createStage(app,canvas,{transform(){},pick(){},loaded(){},error:m=>{errors.push(m);console.error(m)}})
 stage.renderer.frameAutoUpdate=false
 stage.setGizmo('select')
 const base=await frame();console.log('start',JSON.stringify(stage.inspect()),[...base.slice((W*96+160)*4,(W*96+160)*4+4)])
 assert.ok(stage.inspect().post)
 {
  // Isolate the UV displacement. Color, opacity and geometry remain unchanged.
  st.apply([{op:'shockwave',id:'wave',time:.72,duration:1,radius:350,strength:0,gain:0,z:175,x:130,y:-110}])
  const flat=await frame()
  assert.ok(stage.inspect().refracting>0)
  await compare('折射','折射率位移',[{op:'materialValue',id:'M_wave',node:'strength',value:.48}],flat)
  const lens=structuredClone(st.p.production.materials.at(-1))
  for(const method of ['RM_2D_OFFSET','RM_INDEX_OF_REFRACTION_FROM_F0','RM_PIXEL_NORMAL_OFFSET']){
   const mat=structuredClone(lens)
   mat.ue.Material.RefractionMethod=method
   const output=mat.nodes.find(n=>n.type==='Output')
   if(method==='RM_PIXEL_NORMAL_OFFSET'){
    output.inputs.normal='tint'
    mat.nodes.find(n=>n.id==='strength').value=.4
   }else if(method==='RM_2D_OFFSET'){
    output.inputs.refraction='strength'
    mat.nodes.find(n=>n.id==='strength').value=.08
   }
   await compare('折射',method,[{op:'materialGraph',material:mat}],flat)
  }
  assert.ok(st.history())
  await frame()
  assert.equal(stage.inspect().refracting,0)
 }
 {
  const hdr=fs.readFileSync('public/assets/quadrangle_sunny_1k.hdr')
  const texture=decodeEnvironment(hdr.buffer.slice(hdr.byteOffset,hdr.byteOffset+hdr.byteLength))
  assert.equal(texture.image.width,1024)
  assert.ok(texture.image.data.some(v=>v>0x3c00),'linear HDR has no highlights above white')
  globalThis.ImageData=ImageData
  globalThis.document={createElement:()=>createCanvas(48,48)}
  try{
   st.apply([{op:'materialInstance',id:'preview',parent:'rim',name:'MI_Preview',overrides:{tint:'#ff2200'}}])
   const tiles=[['mat','rim'],['mat','surface'],['mat','preview'],['rig','rig'],['fx','system']].map(([thumb,key])=>Object.assign(createCanvas(192,192),{dataset:{thumb,key},isConnected:true}))
   await stage.thumbnails.populate({querySelectorAll:()=>tiles},st.p)
   const pictures=tiles.map(tile=>{
    assert.equal(tile.dataset.ready,'true',tile.dataset.key+' '+tile.title)
    const data=tile.getContext('2d').getImageData(0,0,192,192).data
    assert.ok(new Set(new Uint32Array(data.buffer)).size>12,tile.dataset.key+' is blank')
    return data
   })
   assert.ok(pictures[0].some((n,i)=>n!==pictures[2][i]),'override must change sphere pixels')
   assert.deepEqual(errors,[])
   assert.ok(st.history())
   console.log('Verified material, instance, system and skeletal mesh thumbnails')
  }finally{delete globalThis.document}
 }
 assert.equal(stage.inspect().particleBuffers[0].length,st.p.emitters.length)
 await verifyVfx({stage,st,engine,frame,delta,base,errors})
 const change=(id,values)=>({op:'actor',id,values})
 for(const [id,key,value] of [['fx','visible',false],['fx','size',2],['fx','material','rim'],['sun','intensity',0],['sky','intensity',0],['blue','intensity',0],['mist','density',.18],['inner','material','rim'],['grade','exposure',-2],['grade','contrast',.55],['grade','saturation',0],['grade','vignette',.95],['grade','bloom',0],['grade','threshold',4],['grade','visible',false]]){
  await compare('关卡画面',id+'.'+key,[change(id,{[key]:value})],base)
 }
 const details=(id,scope,values)=>({op:'setDetails',id,scope,values})
 for(const [id,scope,values] of [
  ['peach','PointLightComponent',{bUseTemperature:true,Temperature:1800}],
  ['blue','PointLightComponent',{Intensity:58,IntensityUnits:'LUMENS'}],
  ['blue','PointLightComponent',{bUseInverseSquaredFalloff:false,LightFalloffExponent:3}],
  ['blue','PointLightComponent',{SourceRadius:280}],
  ['peach','PointLightComponent',{MaxDrawDistance:50}],
  ['blue','PointLightComponent',{bAffectsWorld:false}],
  ['blue','PointLightComponent',{'LightingChannels.bChannel0':false,'LightingChannels.bChannel1':true}],
  ['inner','StaticMeshComponent',{'LightingChannels.bChannel0':false}],
  ['sun','DirectionalLightComponent',{DiffuseScale:0}],
  ['blue','PointLightComponent',{SpecularScale:0}],
  ['mist','ExponentialHeightFogComponent',{StartDistance:1800}],
  ['mist','ExponentialHeightFogComponent',{FogHeightFalloff:4}],
  ['grade','PostProcessVolume',{BlendWeight:.25}],
  ['grade','PostProcessVolume',{bEnabled:false}],
  ['grade','PostProcessSettings',{bOverride_ColorGain:true,ColorGain:[.4,1,.2,1]}],
  ['grade','PostProcessSettings',{bOverride_ColorGamma:true,ColorGamma:[1,.65,1.2,1]}],
  ['grade','PostProcessSettings',{bOverride_ColorOffset:true,ColorOffset:[0,.05,.1,0]}],
  ['grade','PostProcessSettings',{bOverride_SceneColorTint:true,SceneColorTint:'#33aa88'}],
  ['grade','PostProcessSettings',{bOverride_BloomIntensity:false}],
  ['grade','PostProcessSettings',{bOverride_ColorOffsetShadows:true,ColorOffsetShadows:[.2,0,.1,0]}],
  ['grade','PostProcessSettings',{bOverride_ColorContrastMidtones:true,ColorContrastMidtones:[.3,.5,.9,1]}],
  ['grade','PostProcessSettings',{bOverride_ColorGammaHighlights:true,ColorGammaHighlights:[.8,2,.5,1]}]
 ])await compare('细节面板 · 关卡',scope+'.'+Object.keys(values).at(-1),[details(id,scope,values)],base)
 for(const [id,scope,values] of [['ground','StaticMeshComponent',{bRenderInMainPass:false}],['edge','StaticMeshComponent',{LDMaxDrawDistance:60}],['fx','NiagaraComponent',{bAutoActivate:false}]]){
  await compare('细节面板 · 组件',scope+'.'+Object.keys(values)[0],[details(id,scope,values)],base)
 }
 st.apply([details('mist','ExponentialHeightFogComponent',{bEnableVolumetricFog:true,VolumetricFogExtinctionScale:2.5})])
 const mist=await frame();delta('细节面板 · 体积雾','启用体积雾',base,mist)
 await compare('细节面板 · 体积雾','体积散射强度',[details('blue','PointLightComponent',{VolumetricScatteringIntensity:8})],mist)
 await compare('细节面板 · 体积雾','各向异性',[details('mist','ExponentialHeightFogComponent',{VolumetricFogScatteringDistribution:.8})],mist)
 st.history()
 for(const [key,value] of [['Wireframe',true],['ShadingModel','MSM_UNLIT'],['bFullyRough',true],['ShadingModel','MSM_CLEAR_COAT'],['ShadingModel','MSM_CLOTH']]){
  await compare('细节面板 · 材质',key+'='+value,[{op:'setDetails',material:'surface',scope:'Material',values:{[key]:value}}],base)
 }
 for(const kind of ['spot','rect']){
  st.apply([{op:'actor',kind,id:'local',values:{z:360,x:100,y:-100,intensity:80,ue:{[kind==='rect'?'RectLightComponent':'SpotLightComponent']:{IntensityUnits:'CANDELAS'}}}}])
  const on=await frame();delta('细节面板 · 光源',kind,base,on)
  if(kind==='spot')await compare('细节面板 · 光源','InnerConeAngle',[details('local','SpotLightComponent',{InnerConeAngle:38})],on)
  else await compare('细节面板 · 光源','SourceWidth',[details('local','RectLightComponent',{SourceWidth:310})],on)
  st.history()
 }
 for(const kind of [...primitives,'spot','rig']){
  const a={op:'actor',kind,id:'sample',values:kind==='spot'?{intensity:660,x:100,y:-100,z:400,cone:52}:{x:30,y:-100,z:195}}
  await compare('关卡放置',kind,[a],base)
 }
 for(const [ext,bytes] of Object.entries({...models,hjson:JSON.stringify(hjson)})){
   const {asset}=await importFiles([new File([bytes],'stage.'+ext)],validate)
   const a={op:'actor',id:'imported',kind:asset.kind,values:{asset:asset.id,x:80,y:-100,z:180,size:22}}
   await compare('关卡导入预览',ext,[{op:'assetFile',asset},a],base)
 }
 stage.cameraView('cine')
 const shot=await frame()
 delta('关卡摄影机','切换镜头',base,shot)
 for(const [key,value] of [['focus',130],['aperture',.75],['fov',26],['rz',151]])await compare('关卡摄影机',key,[change('cine',{[key]:value})],shot)
 for(const [key,value] of [['CurrentFocalLength',65],['Filmback.SensorWidth',34],['FocusSettings.FocusOffset',-800],['Overscan',.55]])await compare('细节面板 · 摄影机',key,[details('cine','CineCameraComponent',{[key]:value})],shot)
 stage.cameraView('perspective')
 st.apply([{op:'levelTrack',id:'blue',prop:'intensity',mode:'linear',keys:[[0,0],[2,180]]}])
 ui.time=.1;const from=await frame();ui.time=1.9
 const animated=await frame()
 delta('关卡轨道画面','光照动画与特效回放',from,animated)
 stage.manual.evaluateSequence=false
 delta('关卡序列','关闭序列后恢复基础光照',animated,await frame())
 stage.manual.evaluateSequence=true
 st.history()
 st.apply([{op:'actor',id:'c2',kind:'camera',values:{x:0,y:-690,z:240,ry:0,rz:90}},{op:'cameraCut',id:'cine',time:0},{op:'cameraCut',id:'c2',time:1}])
 stage.manual.cameraCuts=true;ui.time=.999
 const wide=await frame();assert.equal(stage.inspect().activeCamera,'cine')
 ui.time=1;const close=await frame();assert.equal(stage.inspect().activeCamera,'c2')
 delta('关卡序列','切镜边界前后',wide,close)
 stage.manual.cameraCuts=false;stage.home();st.history()
 st.apply([{op:'actor',id:'wing',kind:'rig',values:{z:330}},{op:'animationSection',id:'wing',start:0,end:5,clip:0,rate:1}])
 ui.time=.18;const interpolated=await frame()
 await compare('细节面板 · 动画','Interpolation STEP',[details('wing','AnimSequence',{Interpolation:'STEP'})],interpolated)
 ui.time=.35;const live=await frame()
 await compare('关卡序列','同帧反向动画片段',[{op:'animationSection',id:'wing',start:0,end:5,clip:0,reverse:true}],live)
 await compare('关卡序列','左翼叠加姿势',[{op:'boneKey',id:'wing',bone:'Wing_L',time:.35,transform:[0,0,0,0,0,50,1,1,1]}],live)
 st.history()
 stage.setMode('mesh',null,'sphere',actor('rig','wing'))
 ui.time=0;const folded=await frame();ui.time=.37
 delta('骨骼动画画面','实时蒙皮',folded,await frame())
 stage.setMode('material',st.p.production.materials[0],'sphere','')
 const sphere=await frame()
 assert.equal(stage.inspect().environment,'Quadrangle Sunny · Poly Haven')
 stage.manual.environment=false
 delta('材质预览','HDR environment',sphere,await frame())
 assert.equal(stage.inspect().environment,'')
 stage.manual.environment=true
 for(const kind of ['cube','plane','cylinder']){
   stage.setMode('material',st.p.production.materials[0],kind,'')
   delta('材质预览',kind,sphere,await frame())
 }
 assert.equal(activeLevel(st.p.production).actors.length,13)
 fs.mkdirSync('test-output',{recursive:true})
 fs.writeFileSync('test-output/stage-gpu.json',JSON.stringify({device:adapter.info.device,rows},null,2))
 console.log(adapter.info.device,rows.length,'viewport pixel comparisons')
}finally{
 console.log('last case',rows.at(-1)?.key)
 stage?.renderer.dispose();engine.dispose();read.destroy();color?.destroy();dest.destroy();device.destroy()
}

