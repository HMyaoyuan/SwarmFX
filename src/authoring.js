import {resolveInstances,instanceAction} from './instances.js'
import widgets from './widget-profile.json' with {type:'json'}
import {initializeActorDetails,validateDetails,detailAction,propertyCatalog,actorAnimFields,materialModes,fieldsFor} from './detail-model.js'
import profile from './workspace-profile.json' with {type:'json'}
import {editMovie,validateMovie,removeBindings,sampleMovie} from './movie.js'
import {clone,clamp,curveAt} from './math.js'
export const actors={fx:'Niagara 系统',cube:'立方体',sphere:'球体',cylinder:'圆柱体',cone:'圆锥体',plane:'平面',ring:'圆环',floor:'地面',rect:'矩形光源',point:'点光源',spot:'聚光灯',sun:'定向光源',sky:'天空光照',camera:'电影摄像机',post:'后期处理体积',fog:'指数高度雾',rig:'骨骼网格体 · 翼',model:'导入网格体',cache:'Houdini 点缓存'}
export const primitives=['cube','sphere','cylinder','cone','plane','ring','floor']
export const lights=['sun','point','spot','rect','sky']
const pinNames={BaseColor:['base','基础颜色'],Metallic:['metal','金属度'],Specular:['specular','高光度'],Roughness:['rough','粗糙度'],Anisotropy:['anisotropy','各向异性'],EmissiveColor:['emission','自发光颜色'],Opacity:['opacity','不透明度'],OpacityMask:['mask','不透明度蒙版'],Normal:['normal','法线'],Tangent:['tangent','切线'],WorldPositionOffset:['offset','世界位置偏移'],SubsurfaceColor:['subsurface','次表面颜色'],CustomData0:['custom0','自定义数据 0'],CustomData1:['custom1','自定义数据 1'],AmbientOcclusion:['ao','环境光遮蔽'],Refraction:['refraction','折射'],PixelDepthOffset:['depth','像素深度偏移'],ShadingModel:['shading','着色模型'],SurfaceThickness:['thickness','表面厚度'],Displacement:['displacement','位移'],MaterialAttributes:['attributes','材质属性'],FrontMaterial:['front','正面材质']}
export const ports=Object.fromEntries(widgets.graph.rawPorts.flatMap(k=>k==='CustomizedUVs0'?Array.from({length:8},(_,i)=>['uv'+i,'自定义 UV '+i]):[pinNames[k]]))
export const renderedPorts=['base','metal','specular','rough','anisotropy','emission','opacity','mask','normal','offset','subsurface','custom0','custom1','ao','displacement','refraction']
export function visiblePorts(m){
 const cfg=m.ue?.Material||{}
 return Object.keys(ports).filter(k=>{
  if(cfg.bUseMaterialAttributes)return k==='attributes'
  if(k==='attributes'||k==='front')return false
  if(k.startsWith('uv'))return +k.slice(2)<(cfg.NumCustomizedUVs||0)
  return cfg.MaterialDomain!=='MD_UI'||['emission','opacity','mask','offset'].includes(k)
 })
}
export function portEnabled(m,k){
 if(!renderedPorts.includes(k))return false
 if(k==='refraction')return ['translucent','additive','composite','colored'].includes(m.blend)&&['RM_2D_OFFSET','RM_PIXEL_NORMAL_OFFSET','RM_INDEX_OF_REFRACTION'].includes(m.ue?.Material?.RefractionMethod)
 if(k==='mask')return m.blend==='masked'
 if(k==='opacity')return !['opaque','masked'].includes(m.blend)||m.shading==='subsurface'
 if(['emission','offset','displacement'].includes(k))return true
 if(m.shading==='unlit'||m.ue?.Material?.MaterialDomain==='MD_UI')return false
 if(k==='subsurface')return m.shading==='cloth'
 if(k==='custom0'||k==='custom1')return m.shading==='clearcoat'||(k==='custom0'&&m.shading==='cloth')
 return true
}
export const operations={
 Output:Object.keys(ports),Color:[],Scalar:[],Parameter:[],VectorParameter:[],TextureSample:['UV'],TextureCoordinate:[],ParticleColor:[],ParticleAlpha:[],VertexColor:[],Time:[],Fresnel:['Exponent','BaseReflectFraction','Normal'],Panner:['UV','Time','Speed'],Noise:['Position'],RadialGradient:['UV'],WorldPosition:[],NormalWS:[],CameraVector:[],
 Constant2Vector:[],Constant4Vector:[],Reroute:['Input'],If:profile.expressions.If.inputs,BumpOffset:profile.expressions.BumpOffset.inputs,ReflectionVectorWS:profile.expressions.ReflectionVectorWS.inputs,MaterialFunctionCall:['X','Y','Z','Input','Min','Max','Value'],
 Add:['A','B'],Subtract:['A','B'],Multiply:['A','B'],Divide:['A','B'],Power:['Base','Exp'],Lerp:['A','B','Alpha'],DotProduct:['A','B'],CrossProduct:['A','B'],Distance:['A','B'],Min:['A','B'],Max:['A','B'],Clamp:['Input','Min','Max'],Saturate:['Input'],OneMinus:['Input'],Sine:['Input'],Cosine:['Input'],Frac:['Input'],Floor:['Input'],Abs:['Input'],Normalize:['Input'],Length:['Input'],ComponentMask:['Input'],AppendVector:['X','Y','Z'],SmoothStep:['Min','Max','Value']
}
export const materialFunctions={MakeFloat2:['X','Y'],MakeFloat3:['X','Y','Z'],VectorLength:['Input'],SmoothStep:['Min','Max','Value']}
export const materialAliases={LinearInterpolate:'Lerp',Constant:'Scalar',Constant3Vector:'Color',ScalarParameter:'Parameter'}
export const materialShortcuts=Object.fromEntries(Object.entries(profile.shortcuts).map(([key,name])=>[key,materialAliases[name]||name]))
export const nodePorts=n=>n.type==='MaterialFunctionCall'?materialFunctions[n.fn||'MakeFloat2']:operations[n.type]
export const maskPorts=n=>({Color:'rgb',VectorParameter:'rgba',TextureSample:'rgba',VertexColor:'rgba',ParticleColor:'rgba',Constant2Vector:'rg',Constant4Vector:'rgba'})[n.type]||''
export const outputChannels=n=>{
 const names=widgets.graph.outputs[n.type==='Color'?'Constant3Vector':n.type]
 if(!names)return [{suffix:'',name:''}]
 return names.map((name,i)=>({suffix:i===0?'':'.'+(i===5?name.toLowerCase():maskPorts(n)[i-1]),name}))
}
export function materialDefaults(n){
 const t=n.type,s=profile.expressions[t==='Lerp'?'LinearInterpolate':t]?.defaults||{}
 switch(t){
  case 'Multiply':case 'Divide':case 'Add':case 'Subtract':return {A:s.ConstA,B:n.value}
  case 'Lerp':return {A:s.ConstA,B:s.ConstB,Alpha:s.ConstAlpha}
  case 'Power':return {Exp:n.value}
  case 'Fresnel':return {Exponent:n.value,BaseReflectFraction:s.BaseReflectFraction}
  case 'If':return {B:s.ConstB,EqualsThreshold:s.EqualsThreshold}
  case 'BumpOffset':return {HeightRatioInput:s.HeightRatio,ReferencePlane:s.ReferencePlane}
  case 'Constant2Vector':return {R:n.value,G:n.value}
  case 'Constant4Vector':return {R:n.value,G:n.value,B:n.value,A:n.value}
  case 'VectorParameter':return {A:1}
  case 'TextureCoordinate':return {UTiling:n.value,VTiling:n.value}
  case 'Panner':return {SpeedX:n.value,SpeedY:0}
  default:return {}
 }
}
export const transforms={x:'位置 X',y:'位置 Y',z:'位置 Z',rx:'旋转 X',ry:'旋转 Y',rz:'旋转 Z',sx:'缩放 X',sy:'缩放 Y',sz:'缩放 Z'}
export const animatable={...transforms,intensity:'光照强度',fov:'视场角',exposure:'曝光补偿',bloom:'泛光强度',focus:'对焦距离',density:'雾密度',opacity:'不透明度'}
const ensure=(b,s)=>{if(!b)throw Error(s)}
const id=k=>typeof k==='string'&&/^[\w-]{1,64}$/.test(k)&&!['__proto__','constructor','prototype'].includes(k)
const name=n=>{ensure(typeof n==='string'&&n.length>0&&n.length<=128,'名称需为 1–128 个字符');return n}
const color=k=>/^#[0-9a-fA-F]{6}$/.test(k)
const ranges={x:[-1e6,1e6],y:[-1e6,1e6],z:[-1e6,1e6],rx:[-1e5,1e5],ry:[-1e5,1e5],rz:[-1e5,1e5],sx:[.001,1000],sy:[.001,1000],sz:[.001,1000],fov:[5,165],intensity:[-32,1e12],decay:[0,5],distance:[0,1e6],cone:[1,89],exposure:[-10,10],bloom:[0,5],threshold:[-1,1e5],saturation:[0,10],contrast:[0,10],vignette:[0,1],density:[0,2],opacity:[0,1],rate:[-8,8],offset:[-600,600],clip:[0,500],radius:[.001,1e4],size:[.05,100],focus:[0,1e6],aperture:[.7,64]}
for(const [key,[prop,min,max]] of Object.entries(actorAnimFields)){
 ranges[prop]=[min,max]
 const f=['PointLightComponent','SpotLightComponent','RectLightComponent','DirectionalLightComponent','CineCameraComponent','PostProcessVolume','ExponentialHeightFogComponent'].flatMap(fieldsFor).find(f=>f.key===key)
 animatable[prop]=f?.label||key
}
export function actor(kind,key,values={}){
 ensure(Object.hasOwn(actors,kind)&&id(key),'未知 Actor 类型或 ID')
 const b={name:actors[kind],visible:true,x:0,y:0,z:100,rx:0,ry:0,rz:0,sx:1,sy:1,sz:1,color:'#c3c8cd',material:'',shadow:true,opacity:1}
 if(lights.includes(kind))Object.assign(b,{color:'#fff1d8',intensity:kind==='sky'?1:kind==='sun'?2.6:50,distance:1800,decay:2,cone:30,z:380,x:260,y:-180})
 initializeActorDetails(b,kind)
 if(['rect','point','spot'].includes(kind))Object.assign(b,{intensity:5000,color:'#ffffff',distance:1000,cone:44})
 // Prior projects used metre-based point intensities without explicit units.
 if(['point','spot'].includes(kind)&&values.intensity!=null&&!values.ue&&values.temperature===undefined)b.ue={[kind==='point'?'PointLightComponent':'SpotLightComponent']:{IntensityUnits:'CANDELAS'}}
 if(kind==='camera')Object.assign(b,{x:750,y:-670,z:400,rx:0,ry:-14,rz:138,fov:43,focus:950,aperture:2.8})
 if(kind==='post')Object.assign(b,{exposure:0,bloom:.32,threshold:.82,contrast:1,saturation:1,vignette:.2})
 if(kind==='fog')Object.assign(b,{density:.021,color:'#25364e'})
 if(kind==='fx')Object.assign(b,{z:190,size:1})
 if(primitives.includes(kind)||['model','rig','fx'].includes(kind))b.materialParam=''
 if(kind==='model')b.assetParam=''
 if(kind==='rig'||kind==='model'||kind==='cache')Object.assign(b,{asset:'',clip:0,rate:1,offset:0,loop:true,skeleton:false,wireframe:false,size:2})
 if(kind==='floor')Object.assign(b,{z:0,sx:70,sy:70})
 for(const [k,v] of Object.entries(values)){
  if(['id','kind'].includes(k))continue
  if(k==='ue'){b.ue=clone(v);continue}
  ensure(Object.hasOwn(b,k),'未知 Actor 属性 '+k)
  if(typeof b[k]==='number')ensure(Number.isFinite(v)&&v>=ranges[k][0]&&v<=ranges[k][1],'属性越界 '+k)
  else if(typeof b[k]==='boolean')ensure(typeof v==='boolean','需要布尔值 '+k)
  else if(k==='name')name(v)
  else if(k==='materialParam'||k==='assetParam')ensure(typeof v==='string'&&v.length<=64,'用户资源参数名无效')
  else if(k==='color')ensure(color(v),'需要十六进制颜色')
  else ensure(v===''||id(v),'资源 ID 无效')
  b[k]=v
 }
 if(b.intensity<0)ensure(Object.values(b.ue||{}).some(v=>v.IntensityUnits==='EV'),'仅 EV100 支持负强度')
 const result={...b,id:key,kind}
 validateDetails(result)
 return result
}
export function materialNode(type,key,x,y,inputs={},value,name){
 const props=profile.expressions[type]?.defaults
 const def=['Color','VectorParameter'].includes(type)?'#3ebeff':type==='TextureSample'?'':props?.ConstExponent??props?.Exponent??props?.ConstB??({Noise:4,ComponentMask:0,Constant2Vector:0,Constant4Vector:0,Panner:0,Parameter:0,Scalar:0})[type]??1
 return {id:key,type,x,y,inputs,value:value??def,name:name||type}
}
export function newMaterial(key='rim',title='M_电离边缘',glowing=true){
 const n=materialNode
 return {id:key,name:title,shading:'lit',blend:'opaque',doubleSided:true,nodes:[
  n('Color','base',-368,-354,{},glowing?'#122c4b':'#727b8b','底色'),n('Parameter','rough',-368,-48,{},.28,'表面粗糙度'),
  n('Scalar','metal',-368,-165,{},.65,'金属度'),
  ...(glowing?[n('VectorParameter','tint',-970,32,{},'#26cdff','辉光颜色'),n('Fresnel','rim',-970,258,{},2.5),n('Multiply','mix',-660,104,{A:'tint',B:'rim'}),n('Parameter','gain',-656,288,{},4,'自发光强度'),n('Multiply','emit',-360,124,{A:'mix',B:'gain'})]:[]),
  n('Output','out',0,-120,{base:'base',rough:'rough',metal:'metal',...(glowing?{emission:'emit'}:{})})]}
}
export function checkMaterial(mat){
 ensure(id(mat?.id)&&Object.hasOwn(materialModes.ShadingModel,mat.shading)&&Object.hasOwn(materialModes.BlendMode,mat.blend),'无效材质模型或混合方式')
 validateDetails(mat)
 name(mat.name);ensure(Array.isArray(mat.nodes)&&mat.nodes.length>0&&mat.nodes.length<=128,'材质图需要 1–128 个节点')
 const set=new Map()
 for(const n of mat.nodes){
  ensure(id(n.id)&&!set.has(n.id)&&Object.hasOwn(operations,n.type)&&Number.isFinite(n.x)&&Number.isFinite(n.y),'材质节点无效或重名')
  name(n.name);validateDetails(n)
  if(n.type==='TextureSample')ensure(n.value===''||id(n.value),'纹理引用无效')
  else if(['Color','VectorParameter'].includes(n.type))ensure(color(n.value),'颜色无效')
  else ensure(Number.isFinite(n.value)&&Math.abs(n.value)<1e6,'材质数值无效')
  ensure(n.inputs&&typeof n.inputs==='object'&&!Array.isArray(n.inputs),'节点输入无效')
  if(n.fn!==undefined)ensure(n.type==='MaterialFunctionCall'&&Object.hasOwn(materialFunctions,n.fn),'材质函数无效')
  if(n.constants!==undefined)ensure(n.constants&&typeof n.constants==='object'&&!Array.isArray(n.constants)&&Object.entries(n.constants).every(([k,v])=>Object.hasOwn(materialDefaults(n),k)&&Number.isFinite(v)&&Math.abs(v)<1e6),'表达式常量无效')
  set.set(n.id,n)
 }
 ensure(mat.nodes.filter(n=>n.type==='Output').length===1,'必须保留一个材质输出节点')
 const stack=new Set(),done=new Set()
 function visit(n){
  if(done.has(n))return
  ensure(!stack.has(n),'检测到材质循环连接');stack.add(n)
  for(const [port,target] of Object.entries(n.inputs)){
   const [source,channel,...etc]=String(target).split('.'),src=set.get(source)
   ensure(typeof target==='string'&&nodePorts(n).includes(port)&&src&&src.type!=='Output'&&!etc.length&&(channel===undefined||outputChannels(src).some(o=>o.suffix==='.'+channel)),'端口或连接目标无效 '+port)
   visit(src)
  }
  stack.delete(n);done.add(n)
 }
 mat.nodes.forEach(visit)
 return mat
}
export function newLevel(key='main',title='L_特效预览',template='studio'){
 ensure(id(key),'关卡 ID 无效')
 const list=[],add=(k,id,n,v={})=>list.push(actor(k,id,{name:n,...v}))
 if(template!=='empty'){
  add('sun','sun','DirectionalLight',{x:350,y:-500,z:840,intensity:2.1})
  add('sky','sky','SkyLight',{intensity:1.1,color:'#acccff'})
  add('fog','mist','ExponentialHeightFog',{density:.026})
  add('floor','ground','Floor',{color:'#343b4a'})
  add('camera','cine','CineCameraActor')
  add('post','grade','PostProcessVolume')
 }
 if(template==='studio'){
  add('cylinder','dais','SM_展示台',{sx:6.8,sy:6.8,sz:.24,z:9,color:'#222d3e'})
  add('cylinder','inner','SM_内环',{sx:6.25,sy:6.25,sz:.1,z:24,material:'surface'})
  add('ring','edge','SM_光环',{sx:3.21,sy:3.21,sz:.66,z:25,material:'rim'})
  add('ring','core','SM_内圈灯带',{sx:1.5,sy:1.5,sz:.38,z:30,material:'rim'})
  add('point','blue','PointLight_Blue',{color:'#36a4ff',x:-130,y:100,z:145,intensity:58,ue:{PointLightComponent:{IntensityUnits:'CANDELAS'}}})
  add('point','peach','PointLight_Amber',{color:'#ff8658',x:290,y:-120,z:225,intensity:29,ue:{PointLightComponent:{IntensityUnits:'CANDELAS'}}})
  add('fx','fx','NiagaraActor',{z:204})
 }
 return {name:name(title),id:key,background:template==='studio'?'#10192a':'#35475f',actors:list,tracks:[]}
}
export function defaultProduction(){return {level:'main',levels:[newLevel()],materials:[newMaterial(),newMaterial('surface','M_钛合金',false)],assets:[]}}
export function validateProduction(raw){
 const w=raw?clone(raw):defaultProduction()
 function unique(list,n){
   ensure(Array.isArray(list)&&list.length<=n&&list.every(a=>id(a.id))&&new Set(list.map(a=>a.id)).size===list.length,'资源 ID 重复、无效或数量超限')
 }
 unique(w.levels,32);unique(w.materials,96);unique(w.assets,200)
 ensure(w.levels.some(l=>l.id===w.level)&&w.materials.length,'需要活动关卡和材质')
 resolveInstances(w.materials,checkMaterial)
 for(const a of w.assets){name(a.name);ensure(['texture','model','cache'].includes(a.kind)&&typeof a.file==='string'&&a.file.length<=260,'资源无效')}
 for(const l of w.levels){
  name(l.name);ensure(color(l.background),'关卡背景颜色无效');unique(l.actors,300)
  l.actors=l.actors.map(a=>actor(a.kind,a.id,a))
  for(const a of l.actors){
   if(a.material)ensure(w.materials.some(m=>m.id===a.material),'材质不存在')
   if(['model','cache'].includes(a.kind))ensure(a.asset,'此 Actor 需要指定导入的资源')
   if(a.asset)ensure(w.assets.some(m=>m.id===a.asset&&(m.kind===a.kind)),'模型或缓存不存在')
  }
  ensure(Array.isArray(l.tracks)&&l.tracks.length<=512,'轨道数据无效')
  validateMovie(l)
  const tracks=new Set()
  for(const t of l.tracks){
   const a=l.actors.find(a=>a.id===t.id),k=t.id+'|'+t.prop
   ensure(a&&Object.hasOwn(animatable,t.prop)&&typeof a[t.prop]==='number'&&!tracks.has(k)&&['linear','step','smooth'].includes(t.mode),'轨道或目标属性无效')
   ensure(Array.isArray(t.keys)&&t.keys.every(k=>Array.isArray(k)&&k.length>=2&&k.length<=5&&(!k[4]||['smart','auto','user','break','linear','step'].includes(k[4]))&&[k[2],k[3]].every(v=>v==null||Number.isFinite(v))),'关键帧插值无效')
   tracks.add(k);const [lo,hi]=t.prop==='intensity'&&!Object.values(a.ue||{}).some(v=>v.IntensityUnits==='EV')?[0,1e12]:ranges[t.prop];ensure(Array.isArray(t.keys)&&t.keys.length&&t.keys.length<=2000&&t.keys.every(([x,y],i)=>Number.isFinite(x)&&x>=0&&x<=60&&Number.isFinite(y)&&y>=lo&&y<=hi&&(!i||x>t.keys[i-1][0])),'关键帧必须按时间排序且数值在范围内')
  }
 }
 return w
}
export const activeLevel=w=>w.levels.find(l=>l.id===w.level)
export function frameLevel(level,time){
 if(!level.tracks.length&&!level.movie)return level
 const actors=level.actors.map(a=>({...a})),m=new Map(actors.map(a=>[a.id,a]))
 for(const t of level.tracks){
  if(t.keys.some(k=>k[4])){m.get(t.id)[t.prop]=clamp(curveAt({points:t.keys,type:t.mode},time),...ranges[t.prop]);continue}
  const i=t.keys.findIndex(k=>k[0]>=time),next=t.keys[i<0?t.keys.length-1:i],prev=i>0?t.keys[i-1]:next
  const f=prev===next?1:clamp((time-prev[0])/(next[0]-prev[0]))
  const v=t.mode==='step'?+(f===1):t.mode==='smooth'?f*f*(3-2*f):f
  m.get(t.id)[t.prop]=prev[1]+(next[1]-prev[1])*v
 }
 return {...level,actors,activeCamera:sampleMovie(level,m,time)}
}
// Expand to ordinary graph nodes, one sphere and three editable Sequencer tracks.
// No special playback path. Saved projects can be edited without the template.
function addShockwave(p,a){
 const {id:key,time=1,duration=.75,radius=300,strength=.32,tint='#66dbff',gain=3,x=0,y=0,z=150}=a
 const w=p.production,level=activeLevel(w),material='M_'+key
 ensure(id(key)&&id(material)&&!w.materials.some(m=>m.id===material)&&!level.actors.some(o=>o.id===key),'Shockwave requires a new actor and material ID')
 ensure([time,duration,radius,strength,gain].every(Number.isFinite)&&time>=0&&duration>=.01&&time+duration<=p.duration+1e-8,'Shockwave time and duration must fit inside the sequence')
 ensure(radius>=1&&radius<=50000&&Math.abs(strength)<=2&&gain>=0&&gain<=1000&&color(tint),'Invalid shockwave radius, strength, gain or tint')
 const n=materialNode,params={RefractionMethod:'RM_INDEX_OF_REFRACTION',RefractionCoverageMode:'RCM_COVERAGE_IGNORED',RefractionDepthBias:0}
 const nodes=[
  n('Time','clock',-2120,20),n('Parameter','start',-2120,180,{},time,'开始时间'),
  n('Subtract','elapsed',-1850,45,{A:'clock',B:'start'}),n('Parameter','duration',-1850,215,{},duration,'持续时间'),
  n('Divide','phase',-1600,60,{A:'elapsed',B:'duration'}),
  n('Multiply','rise',-1360,-120,{A:'phase'},12),n('Saturate','attack',-1120,-120,{Input:'rise'}),
  n('OneMinus','fall',-1360,100,{Input:'phase'}),n('Saturate','decay',-1120,100,{Input:'fall'}),
  n('Multiply','envelope',-900,0,{A:'attack',B:'decay'}),
  n('Fresnel','rim',-920,-340,{},3.6),n('Multiply','edge',-660,-230,{A:'rim',B:'envelope'}),
  n('Parameter','strength',-915,250,{},strength,'折射强度'),n('Multiply','bend',-660,150,{A:'strength',B:'envelope'}),
  n('Add','ior',-370,150,{A:'bend'},1),n('VectorParameter','tint',-920,-730,{},tint,'冲击波颜色'),
  n('Parameter','gain',-900,-505,{},gain,'自发光强度'),n('Multiply','light',-595,-565,{A:'tint',B:'gain'}),
  n('Output','out',0,-320,{refraction:'ior',emission:'light',opacity:'edge'})
 ]
 w.materials.push(checkMaterial({id:material,name:material,blend:'translucent',shading:'unlit',doubleSided:false,ue:{Material:params},nodes}))
 level.actors.push(actor('sphere',key,{name:key,x,y,z,shadow:false,material}))
 const size=radius/50
 for(const prop of ['sx','sy','sz'])level.tracks.push({id:key,prop,mode:'linear',keys:[[time,.001],[time+.18*duration,size*.44],[time+.5*duration,size*.79],[Math.min(time+duration,p.duration),size]]})
}
export function authorAction(p,a){
 const w=p.production,l=activeLevel(w)
 if(instanceAction(w,a)||detailAction(l,w,a)||editMovie(l,a))return true
 switch(a.op){
  case 'shockwave':addShockwave(p,a);break
  case 'level':{
   if(a.create){const entry=a.copy?{...clone(l),id:a.id,name:a.name}:newLevel(a.id,a.name,a.template||'studio');w.levels.push(entry)}
   if(a.id)w.level=a.id
   if(a.background)activeLevel(w).background=a.background
   if(a.name&&!a.create)activeLevel(w).name=name(a.name)
   break
  }
  case 'actor':{
   const obj=l.actors.find(x=>x.id===a.id)
   if(a.remove){ensure(obj,'找不到 Actor');l.actors=l.actors.filter(x=>x!==obj);l.tracks=l.tracks.filter(t=>t.id!==a.id);removeBindings(l,a.id)}
   else if(a.kind){ensure(!obj,'Actor 已存在');l.actors.push(actor(a.kind,a.id,a.values))}
   else {ensure(obj,'找不到 Actor');ensure(!Object.hasOwn(a.values||{},'id')&&!Object.hasOwn(a.values||{},'kind'),'不能覆盖 Actor 标识');Object.assign(obj,actor(obj.kind,obj.id,{...obj,...a.values}))}
   break
  }
  case 'levelTrack':{
   const i=l.tracks.findIndex(t=>t.id===a.id&&t.prop===a.prop)
   if(a.remove){if(i!==-1)l.tracks.splice(i,1)}
   else l.tracks[i<0?l.tracks.length:i]={id:a.id,prop:a.prop,keys:clone(a.keys),mode:a.mode||'linear'}
   break
  }
  case 'materialGraph':{
   const entry=checkMaterial(clone(a.material)),i=w.materials.findIndex(m=>m.id===entry.id)
   if(i<0)w.materials.push(entry);else w.materials[i]=entry
   break
  }
  case 'materialValue':{
   const node=w.materials.find(m=>m.id===a.id)?.nodes.find(n=>n.id===a.node)
   ensure(node,'找不到材质节点');node.value=a.value;break
  }
  case 'assetFile':w.assets.push(clone(a.asset));break
  default:return false
 }
 return true
}
export const productionCatalog={actorRanges:ranges,coordinates:'厘米，Z 向上，旋转单位为度。动画轨道时间单位为秒。',actors,operations,ports,animatable,materialFunctions,materialShortcuts,detailProperties:propertyCatalog(),actions:[
 {op:'shockwave',id:'impact',time:1,duration:.8,radius:300,strength:.32,tint:'#66dbff',gain:4},
 {op:'level',id:'studio2',create:true,name:'预览关卡',template:'studio'},
 {op:'actor',kind:'point',id:'lamp',values:{x:0,y:200,z:250,color:'#ff8044',intensity:25}},
 {op:'setDetails',id:'lamp',scope:'PointLightComponent',values:{bUseTemperature:true,Temperature:4200,IntensityUnits:'CANDELAS'}},
 {op:'setDetails',material:'rim',scope:'Material',values:{TwoSided:true,bFullyRough:false}},
 {op:'levelTrack',id:'lamp',prop:'intensity',mode:'smooth',keys:[[0,1],[3,60]]},
 {op:'cameraCut',id:'cine',time:0},{op:'markFrame',time:2},{op:'playbackRange',start:0,end:6},
 {op:'actor',kind:'rig',id:'wing',values:{z:300}},
 {op:'animationSection',id:'wing',clip:0,start:0,end:6,rate:1,reverse:false,offset:0},
 {op:'boneKey',id:'wing',clip:0,bone:'Body',time:0.5,transform:[0,0,0,0,0,10,1,1,1]},
 {op:'materialValue',id:'rim',node:'gain',value:5},{op:'actor',id:'fx',values:{material:'rim'}},
 {op:'materialInstance',id:'miBlue',parent:'rim',name:'MI_Blue',overrides:{tint:'#30adff'}},
 {op:'materialOverride',id:'miBlue',node:'gain',value:2},
 {op:'materialGraph',material:newMaterial('example','示例')}]}

