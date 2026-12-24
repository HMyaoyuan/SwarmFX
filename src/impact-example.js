import {Studio} from './actions.js'
import {preset} from './model.js'

// An editable six-second shot. Both the website and CLI build this same project.
export function impactExample(){
 const studio=new Studio(preset('basic'))
 const actor=(id,values,kind)=>({op:'actor',id,values,kind})
 const track=(id,prop,keys,mode='smooth')=>({op:'levelTrack',id,prop,keys,mode})
 const scale=(id,keys)=>['sx','sy','sz'].map(prop=>track(id,prop,keys))
 const color=(id,...colors)=>({op:'gradient',id,stops:colors.map((v,i)=>[i/(colors.length-1),v])})
 const burst=(id,values,colors,modules)=>[
  {op:'add',id,modules,values:{start:2.6,prewarm:false,rate:0,burst:1600,shape:'sphere',radius:.13,noise:.045,speed:3.65,spin:.16,spread:2.3,life:2.8,size:2.5,variance:.78,alpha:.92,...values}},
  color(id,...colors),
  ...['size','alpha','speed'].map((key,i)=>({op:'curve',id,key,value:{type:'smooth',points:[[[0,.64],[.04,1],[.28,.78],[1,.02]],[[0,0],[.015,1],[.32,.84],[1,0]],[[0,1],[.25,.86],[1,.58]]][i]}}))
 ]
 const cold=['#e1ffff','#28ccff','#435cff','#9832fa']
 const hot=['#fffbc7','#ffc36c','#ff5c23','#bd3c89']
 studio.apply([
  {op:'system',values:{name:'脉冲核心 · Ion Bloom',duration:6,background:'#030712'}},
  {op:'level',name:'L_IonBloom',background:'#060e22'},
  {op:'playbackRange',start:0,end:6},{op:'markFrame',time:2.6},
  actor('fx',{name:'NS_IonBloom',z:180}),
  actor('ground',{color:'#10172a'}),actor('sky',{intensity:.65}),actor('sun',{intensity:.85}),
  actor('mist',{density:.008,color:'#0d2542'}),actor('grade',{vignette:.47,threshold:.75}),
  actor('cine',{name:'Cine_Wide',x:680,y:-850,z:435,ry:-13.5,rz:128.66,focus:1120,aperture:6,fov:42}),
  actor('detail',{name:'Cine_Charge',x:136,y:-720,z:253,ry:-5.7,rz:100.7,focus:735,aperture:5,fov:33},'camera'),
  {op:'cameraCut',id:'detail',time:0},{op:'cameraCut',id:'cine',time:2.5},
  track('detail','fov',[[0,37],[2.5,26]]),track('detail','rx',[[0,-4],[2.5,4]]),
  track('cine','fov',[[2.5,32],[2.6,32],[2.82,46],[4,43],[6,37]]),
  track('cine','rx',[[2.5,0],[2.6,0],[2.66,1.25],[2.74,-.85],[2.88,.2],[3.1,0]]),
  track('grade','bloom',[[0,.34],[2.42,.55],[2.6,1.15],[2.74,.44],[3.4,.3],[6,.36]]),
  track('grade','exposure',[[0,-.35],[2.55,-.5],[2.68,-1.25],[3.55,-.25],[6,-.35]]),
  track('peach','intensity',[[0,5],[2.55,5],[2.66,420],[3.7,30],[5,5]]),
  track('blue','intensity',[[0,22],[2.6,150],[3,95],[6,22]]),
  {op:'materialInstance',id:'band',parent:'rim',name:'MI_IonBand',overrides:{tint:'#7278ff',gain:3}},
  {op:'materialInstance',id:'gold',parent:'rim',name:'MI_Filament',overrides:{tint:'#ff8940',gain:4.5}},
  ...[0,1,2].flatMap((i)=>{
   const id='orbit'+i,d=1.03+i*.15
   return [actor(id,{name:'Orbit_0'+i,z:180,rx:40+i*34,rz:i*60,sx:d,sy:d,sz:.27,material:['rim','gold','band'][i],shadow:false},'ring'),
    track(id,'rz',[[0,i*60],[2.6,i*60+330],[6,i*60+540]],'linear'),
    track(id,'ry',[[0,12*i],[2.6,190+i*40],[6,i*70+350]],'linear'),
    ...['sx','sy'].map(k=>track(id,k,[[0,d],[1.65,d*1.1],[2.54,d*.31],[2.85,d*2],[3.9,d*1.38],[6,d]]))]
  }),
  {op:'set',id:'em1',values:{name:'核心 · Core',rate:1400,life:1.2,radius:.42,size:2.9,spin:2.4,noise:.08,speed:-.26,variance:.82}},
  color('em1',...cold),
  {op:'add',id:'orbitDust',values:{name:'轨道星尘 · Orbit',shape:'galaxy',arms:3,twist:7,rate:850,life:1.8,size:1.85,alpha:.84,radius:1.65,width:.06,spin:2.95,pull:.5,noise:.04,speed:.12}},
  color('orbitDust',...hot),
  {op:'add',id:'drift',values:{name:'环境微尘 · Drift',rate:180,life:4.25,shape:'box',radius:5.6,width:1.9,speed:.02,size:1.45,alpha:.45,spin:.13,noise:.07,rise:.13}},
  color('drift','#68a9f0','#d8f4ff','#4984dc'),
  ...burst('corona',{name:'辐射尘埃 · Corona',burst:3900,speed:3.85,life:2.65},cold),
  ...burst('cinders',{name:'炽热碎屑 · Cinders',burst:890,size:4.15,spread:2.9,speed:4.55,rise:1.2,life:3.3,gravity:-2.4,noise:.12},hot,['spawn','shape','motion','gravity','noise','size','color','render']),
  ...burst('equator',{name:'赤道波 · Equator',shape:'ring',width:.075,burst:1900,life:1.18,size:2.6,speed:4.3,spin:.52,spread:.42,noise:.04},cold),
  {op:'shockwave',id:'impact',time:2.6,duration:.88,z:180,radius:375,strength:.31,tint:'#43caff',gain:4},
  {op:'shockwave',id:'echo',time:2.77,duration:1.12,z:180,radius:430,strength:-.14,tint:'#b069ff',gain:2.3},
  actor('heart',{name:'Core Glass',z:180,material:'rim',shadow:false},'sphere'),
  ...scale('heart',[[0,.36],[2.4,.56],[2.57,.14],[2.66,1.45],[2.98,.21],[4.7,.32],[6,.36]])
 ])
 return studio.p
}
