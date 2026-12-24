import {Studio} from './actions.js'
import {emitter,preset} from './model.js'

// The path is sampled once into editable position keys. All three emitters
// run on the standard Niagara stack without Scratch Pad scripts.
export function auroraExample(){
 const spectrum=[[0,'#e0ffff'],[.1,'#14fff7'],[.26,'#01baff'],[.45,'#144bff'],[.69,'#6424ec'],[.87,'#c12adb'],[1,'#ff267d']]
 const fade=[[0,0],[.016,.97],[.16,1],[.32,.68],[.51,.86],[.73,.82],[.89,.59],[1,0]]
 function strand(props,size,{offset=0,alpha=fade,forces=[]}={}){
  const e=emitter({shape:'sphere',end:4,palette:spectrum,...props,
   modules:['spawn','shape','motion',...forces,'noise','size','color','render']})
  const path=Array.from({length:25},(_,i)=>{
   const age=i/24,angle=age*7.35+1.08+offset*.78
   const radius=1.62+offset*Math.sin(13*age)-age*.15
   return [Math.cos(angle)*radius-.06,2.5-5.68*age+offset*Math.sin(15*age+.16),Math.sin(angle)*radius*.69]
  })
  for(const [axis,k] of ['x','y','z'].entries())e.curves[k].points=path.map((point,i)=>[i/24,point[axis]])
  e.curves.size.points=size;e.curves.alpha.points=alpha
  return e
 }
 const glow=strand({
  id:'glow',name:'AuroraGlow',kind:'smoke',seed:57,radius:.085,width:1,rate:870,life:1.8,
  speed:.105,spread:.26,noise:.102,frequency:3.2,rise:.06,size:22,variance:.66,alpha:.041,glow:.69
 },[[0,.28],[.07,.93],[.32,1.25],[.52,.81],[.72,.96],[.88,.64],[1,.1]])
 const ribbons=strand({
  id:'ribbons',name:'LightRibbons',kind:'ribbon',seed:42,radius:.105,width:.81,rate:98,life:2.25,
  speed:.17,spread:.29,rise:.06,spin:.38,pull:.06,noise:.028,frequency:1.8,trail:.156,size:1.63,variance:.76,alpha:.63,glow:1.05
 },[[0,.38],[.035,1.3],[.16,1],[.61,.84],[.87,.68],[1,.05]],{offset:.3,forces:['vortex']})
 const sparks=strand({
  id:'sparks',name:'GoldSparks',seed:128,rate:1490,life:1.85,radius:.17,width:.94,
  speed:.32,rise:.015,spread:1.35,drag:.14,noise:.235,frequency:2.1,size:2.89,variance:.94,alpha:.82,glow:1.07,
  palette:[[0,'#e5faff'],[.46,'#ffbe69'],[.72,'#fc8043'],[1,'#ff3983']]
 },[[0,.86],[.05,1],[.24,.78],[.6,.64],[.86,.59],[1,.09]],{
  forces:['drag'],alpha:[[0,.8],[.13,1],[.31,.6],[.49,.91],[.66,.55],[.95,.41],[1,0]]
 })
 return new Studio({version:1,name:'AuroraTrail',duration:4,loop:true,quality:1,background:'#050712',
  scene:{environment:'space'},emitters:[glow,ribbons,sparks]}).p
}

export function curveExample(shared=false){
 const s=new Studio(preset('galaxy'))
 const points=[[0,1],[.5,.615,null,null,'auto'],[1,0]]
 const index={mode:'parameter',path:'Emitter.NormalizedLoopAge'}
 const channel=shared?'User.强度包络.Curve':'di_rate_lo'
 const input=scale=>({mode:'curve',channel,index,scale})
 s.apply([
   ...(shared?[{op:'user',name:'强度包络',type:'Curve'},{op:'userOrder',names:['强度包络',...Object.keys(s.p.user)]}]:[]),
   {op:'curve',key:channel,value:{type:'linear',points}},
   {op:'bind',key:'rate',value:{mode:'random',lo:0,hi:4100,recalculate:true,everyFrame:false,loInput:input(1800)}}
 ])
 if(shared)s.apply([
   {op:'system',values:{name:'共享曲线'}},
   {op:'bind',id:'em2',key:'rate',value:input(950)},
   {op:'attribute',path:'Particles.亮度',type:'float'},
   {op:'defineModule',module:{id:'pulseWrite',name:'写入粒子亮度',stage:'particleSpawn',source:'Particles.亮度 = 0.6 + Particles.Random * 0.8'}},
   {op:'defineModule',module:{id:'pulseRead',name:'应用粒子亮度',stage:'particleUpdate',source:'input float Gain = 1\nParticles.Glowing *= Module.Gain * User.Intensity'}},
   {op:'instance',id:'em1',script:'pulseWrite',instance:'initBrightness'},
   {op:'instance',id:'em1',script:'pulseRead',instance:'brightness',links:{Gain:'Particles.亮度'}}
 ])
 return s.p
}
export function productionExample(){
 const s=new Studio(preset('orb'))
 const track=(id,prop,values)=>({op:'levelTrack',id,prop,mode:'smooth',keys:values.map((v,i)=>[8*i/(values.length-1),v])})
 s.apply([
  {op:'system',values:{name:'光翼',duration:8}},
  {op:'level',name:'L_LightStage'},
  {op:'actor',kind:'rig',id:'wing',values:{name:'SK_Glider',z:330,size:2.8}},
  {op:'actor',id:'fx',values:{name:'NS_LightCore',z:190,size:.82}},
  {op:'actor',id:'cine',values:{name:'CineCameraActor',x:725,y:-670,z:455,rz:137,ry:-14,fov:36}},
  {op:'actor',kind:'camera',id:'close',values:{name:'CineCameraActor2',x:120,y:-712,z:265,ry:-3,rz:100,fov:32}},
  ...[[0,'cine'],[3,'close'],[5.5,'cine']].map(([time,id])=>({op:'cameraCut',time,id})),
  {op:'animationSection',id:'wing',clip:0,start:0,end:8,rate:1},
  ...[0,.7,1.4].map((time,i)=>({op:'boneKey',id:'wing',clip:0,bone:'Body',time,transform:[0,0,0,0,i===1?9:-9,0,1,1,1]})),
  track('wing','z',[335,360,320,354,335]),track('wing','rz',[0,45,0,-35,0]),
  track('cine','fov',[39,33,40]),track('blue','intensity',[54,95,40,100,54]),
  track('grade','bloom',[.26,.43,.24]),{op:'markFrame',time:3},{op:'markFrame',time:5.5}
 ])
 return s.p
}
export function sequenceExample(){
 const s=new Studio(preset('orb'))
 const def=(id,name,stage,source)=>({op:'defineModule',module:{id,name,stage,source}})
 const ins=(id,script,inputs={})=>({op:'instance',script,instance:'use_'+script,id,inputs})
 const track=(target,key,values)=>({op:'track',target,key,type:'smooth',keys:values.map((v,i)=>[8*i/(values.length-1),v])})
 s.apply([
  {op:'system',values:{name:'脉冲装置 · 模块与序列',background:'#060d15'}},
  {op:'user',name:'Pulse',value:1},
  {op:'scene',values:{environment:'studio',ground:-1.68,brightness:.61,objects:[
   {kind:'platform',id:'plinth',name:'展示台',y:-1.57,scale:1.67,color:'#314453',rotation:.48},
   {kind:'sphere',id:'sphere',name:'核心球体',scale:.34,color:'#3481bd'}]}},
  {op:'timing',id:'em1',values:{duration:3.8,interval:.2,loop:'multiple',loops:2,lifeRandom:.3,probability:.94}},
  def('wave','脉冲位移','particleUpdate',`input float Strength = 0.22
let float Wave = sin(Particles.NormalizedAge * 6.283 + Emitter.LoopedAge * 3)
Particles.Position.y += Local.Wave * Module.Strength * User.Pulse
Particles.SpriteSize *= 0.65 + User.Pulse * 0.32
Particles.Color.b *= 1.1 + Local.Wave * 0.25`),
  def('phase','初始相位','particleSpawn',`Particles.Custom0.x = Particles.Random * 6.283`),
  def('energy','核心亮度','particleUpdate',`let float Phase = Engine.Time * 3 + Particles.Custom0.x
Particles.Glowing *= 1.2 + 0.5 * sin(Local.Phase)
Particles.Color.r *= 0.8 + 0.4 * User.Pulse`),
  def('orbit','光带半径','emitterUpdate',`input float Radius = 1.64
Emitter.Radius = Module.Radius + sin(Emitter.LoopedAge * 3.14159) * 0.15`),
  ins('em1','wave'),ins('em2','wave',{Strength:[.07]}),ins('em2','orbit'),ins('em3','phase'),ins('em3','energy'),
  track('camera','yaw',[-.65,.22,1.1,.22,-.65]),track('camera','pitch',[.28,.68,.4,.28]),track('camera','roll',[0,.07,0]),track('camera','zoom',[1.4,1.68,1.4]),
  track('user','Pulse',[.4,1.45,.7,1.65,.4]),track('plinth','rotation',[.45,.85,.45]),
  track('owner','y',[0,.25,0]),track('sphere','y',[0,.25,0]),track('sphere','scale',[.32,.52,.32])
 ])
 return s.p
}
