import {Studio} from './actions.js'
import {preset} from './model.js'

// One source, one renderer. The keys on the shared age profile stay linked,
// while the two vector fields and the shot accent have private curves.
export function layeredExample(mixed=false){
 const studio=new Studio(preset('basic'))
 const layer=(instance,type,label,note,settings)=>({op:'layer',id:'em1',instance,type,label,note,...settings})
 const energy=scale=>({mode:'curve',channel:'User.Energy.Curve',index:{mode:'parameter',path:'Particles.NormalizedAge'},scale})
 const actor=(id,values)=>({op:'actor',id,values})
 studio.apply([
  {op:'system',values:{name:'潮汐 · Undertow',duration:4,background:'#020511'}},
  {op:'level',name:'L_Undertow',background:'#030615'},
  {op:'playbackRange',start:0,end:4},{op:'markFrame',time:1.8},
  actor('fx',{name:'NS_Undertow',z:210}),
  ...['dais','inner','edge','core','blue','peach','ground'].map(id=>actor(id,{visible:false})),
  actor('sky',{intensity:.38}),actor('sun',{intensity:.42}),
  actor('mist',{density:.003,color:'#060d25'}),actor('grade',{bloom:.35,vignette:.6,exposure:-1.08}),
  actor('cine',{name:'Cine_Tide',x:120,y:-445,z:890,ry:-57.3,rz:105.09,focus:823,aperture:22,fov:33.5}),
  {op:'cameraCut',id:'cine',time:0},
  {op:'set',id:'em1',values:{name:'潮汐 · 单源星流',shape:'galaxy',arms:3,twist:6.8,colorBy:'radius',rate:8480,life:2.8,radius:2.38,width:.059,speed:.016,spin:.82,rise:.235,y:-.255,pull:.075,spread:.04,size:1.02,variance:.92,alpha:.76,glow:1.16,seed:137}},
  {op:'module',id:'em1',key:'noise',remove:true},
  {op:'timing',id:'em1',values:{lifeRandom:.46}},
  {op:'gradient',id:'em1',stops:[[0,'#ff952e'],[.14,'#ffac34'],[.29,'#ff671b'],[.43,'#1adeff'],[.68,'#1670ff'],[.83,'#5a2dff'],[1,'#fb54d1']]},
  {op:'curve',id:'em1',key:'size',value:{type:'smooth',points:[[0,.58],[.2,.88],[.56,1],[.75,.8],[1,.23]]}},
  {op:'user',name:'Energy',type:'Curve'},
  {op:'curve',id:'em1',key:'User.Energy.Curve',value:{type:'smooth',points:[[0,.05],[.08,.47],[.19,.93],[.32,1.14],[.49,.89],[.61,.96],[.82,.57],[1,.055]]}},
  {op:'user',name:'Pulse',type:'Curve'},
  {op:'curve',id:'em1',key:'User.Pulse.Curve',value:{type:'smooth',points:[[0,1.03],[.85,1.09],[1.47,1.01],[1.69,.91],[1.75,1.04],[1.8,1.18],[1.87,1.23],[2.12,1.09],[2.5,1.025],[3.35,1.13],[4,1.03]]}},
  layer('roll','curl','大场 · 卷起主流','沿上升方向漂移。106 帧收紧，亮度过峰后延迟到 118 帧再散开。',{
   inputs:{NoiseFrequency:.63,FieldVelocity:[.23,.15,.045],Seed:17},
   curves:{NoiseStrength:{frames:[[0,6],[65,7.2],[96,5.35],[106,4.2],[111,5.6],[118,10.4],[135,8.2],[177,7],[240,6]]},Envelope:[[0,0],[.14,.38],[.31,1],[.56,.8],[.82,.42],[1,.12]]}}),
  layer('grain','curl','小场 · 撕开边缘','与大场错向运动。只打散中后段，保留内侧金色细线。',{
   inputs:{NoiseStrength:2.45,NoiseFrequency:4.2,FieldVelocity:[-.075,.13,.03],FieldOffset:[.41,.2,-.09],Seed:41},
   curves:{Envelope:[[0,0],[.21,0],[.33,.18],[.52,.86],[.69,1],[.87,.64],[1,.1]]}}),
  layer('mass','life','寿命 · 分出轻重','寿命越长，颗粒越大越亮。缩小 SizeWeight 可以均匀颗粒。',{
   inputs:{ReferenceLifetime:2.15,SizeWeight:.84,BrightnessWeight:.42,GlowWeight:.62}}),
  layer('body','size','粒径 · 跟随能量','与颜色和发光共用 User.Energy，User.Pulse 在亮度峰值后约 4 帧才达到最大粒径。',{
   bindings:{Scale:energy({mode:'curve',channel:'User.Pulse.Curve',index:{mode:'parameter',path:'Engine.Time'}})}}),
  layer('tint','color','明暗 · 跟随能量','共享寿命包络，独立压低尾部透明度。',{
   bindings:{Brightness:energy(1.1)},curves:{Alpha:[[0,.25],[.08,.86],[.22,1],[.63,.95],[1,0]]}}),
  layer('light','glow','潮峰 · 第 108 帧','Emissive 跟随每颗粒子的能量。Intensity 只管镜头节拍，逐帧看 106–110。',{
   bindings:{Emissive:energy(1)},curves:{Intensity:{frames:[[0,.54],[54,.86],[90,.61],[100,.42],[105,.8],[106,1],[107,1.52],[108,3.7],[109,2.26],[110,1.65],[114,1.17],[122,.93],[159,.64],[208,.86],[240,.54]]}}})
 ])
 if(mixed)studio.apply([
  {op:'stackMove',id:'em1',instance:'roll',before:'size'},
  {op:'stackMove',id:'em1',instance:'grain',before:'color'}
 ])
 return studio.p
}
