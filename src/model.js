import {checkInput,dim,randomOffset,privateCurve,initialValues,uniformKeys,evalInput} from './links.js'
import {keyModes} from './curve-presets.js'
import {clamp,num,hash,clone,curve,curveAt,gradient,expression,initialGraph,graphFn} from './math.js'
export const uid=()=>Math.random().toString(36).slice(2,11)
export const shapes={galaxy:'螺旋星系',sphere:'球体',ring:'圆环',cone:'锥体',box:'盒体',point:'点源',spline:'样条线',data:'点云数据'}
export const kinds={sprite:'精灵 Sprite',mesh:'网格 Mesh',ribbon:'拖尾 Ribbon',smoke:'烟雾 Smoke'}
export const groups={
  spawn:['粒子生成','sparkles',['rate','life','burst','seed']],
  shape:['形状位置','orbit',['shape','radius','width','arms','twist','x','y','z']],
  motion:['初始速度','move-up-right',['speed','rise','spread']],
  gravity:['重力','arrow-down-to-line',['gravity']],
  vortex:['涡旋力场','tornado',['spin','pull']],
  point:['点吸引力','target',['attraction','attractRadius','falloff','attractX','attractY','attractZ']],
  drag:['空气阻力','wind',['drag']],
  noise:['旋度噪声','waves',['noise','frequency']],
  fluid:['三维流体','cloud',['fluid','lift','turbulence','viscosity']],
  collision:['碰撞与事件','box',['floor','bounce','event','eventCount','eventLife','eventSpeed','eventSize','eventColor']],
  size:['生命周期大小','scaling',['size','variance','sizeCurve']],
  color:['生命周期颜色','palette',['palette','colorBy','alpha','alphaCurve']],
  render:['渲染器','layers',['kind','material','rotation','uvSpin','glow','sharpness','stretch','blend','model','trail']]
}
export const fields={
  attraction:['吸引强度',-10000,10000,.1],attractRadius:['吸引半径',.001,10000,.1],falloff:['衰减指数',0,12,.1],attractX:['吸引点 X',-1000,1000,.1],attractY:['吸引点 Y',-1000,1000,.1],attractZ:['吸引点 Z',-1000,1000,.1],speedLimit:['速度限制',0,10000,.1],
  rotation:['贴图旋转',-180,180,1],uvSpin:['自旋速度',-8,8,.05],
  rate:['生成速率',0,30000,1,'/s'],life:['生命周期',.1,20,.1,'s'],seed:['随机种子',0,65535,1],burst:['瞬时爆发',0,80000,1],
  radius:['半径',0,6,.01],width:['厚度',0,2,.01],arms:['旋臂数',1,12,1],twist:['弯曲角',-12,12,.1],
  x:['位置 X',-6,6,.01],y:['位置 Y',-6,6,.01],z:['位置 Z',-6,6,.01],
  speed:['径向速度',-5,5,.01],rise:['垂直速度',-6,6,.01],spread:['速度离散',0,3,.01],
  spin:['旋转速度',-4,4,.01,'rad/s'],pull:['向心力',-1,1,.01],gravity:['重力加速度',-9.8,9.8,.05],
  drag:['阻尼',0,4,.01],noise:['噪声强度',0,2,.01],frequency:['频率',0,8,.01],
  fluid:['流场影响',0,3,.01],lift:['浮力',0,4,.01],turbulence:['扰动',0,3,.01],viscosity:['耗散',0,1,.01],
  floor:['地面高度',-4,4,.01],bounce:['反弹系数',0,1,.01],eventCount:['子粒子数',1,8,1],eventLife:['子粒子寿命',.05,3,.01],eventSpeed:['扩散速度',0,8,.05],eventSize:['子粒子大小',.1,24,.1],
  size:['粒子大小',.2,48,.1,'px'],variance:['尺寸随机',0,1,.01],alpha:['不透明度',0,1,.01],
  glow:['辉光强度',0,4,.01],sharpness:['柔和度',0,1,.01],stretch:['长宽比',.2,8,.05],trail:['拖尾时长',.02,1,.01,'s']
}
export const enums={material:['精灵材质',{soft:'柔光',ring:'光环',spark:'十字星芒',diamond:'菱形',texture:'导入贴图'}],kind:['渲染方式',kinds],shape:['发射形状',shapes],colorBy:['渐变依据',{age:'粒子年龄',radius:'径向距离',seed:'随机分布',time:'系统时间'}],blend:['混合模式',{add:'叠加',normal:'透明'}],model:['模型',{diamond:'八面体',cube:'立方体',custom:'导入 OBJ'}],event:['触发事件',{none:'关闭',hit:'碰撞生成火花',death:'消亡时分裂'}]}
export const channels={size:['大小','#a88bff'],alpha:['透明度','#42d9d0'],speed:['速度','#ffac62'],r:['红','#fa7587'],g:['绿','#72d88b'],b:['蓝','#66a5ff'],x:['位移 X','#fb828a'],y:['位移 Y','#9ce488'],z:['位移 Z','#609bff'],minBound:['范围下限','#5bc5e5'],maxBound:['范围上限','#fb9864']}
export const dynamic=['size','alpha','speed','spin','noise','glow','rise','gravity','pull','stretch','drag','width','radius','frequency','variance','x','y','z']
export const inputKeys=[...new Set([...dynamic,...uniformKeys])]
export const has=(e,k)=>e.modules.includes(k)&&!e.muted.includes(k)
export const stage=k=>['spawn','shape','motion'].includes(k)?0:k==='render'?2:1
export function emitter(o={}){
  const curves=Object.fromEntries(Object.keys(channels).map(k=>[k,curve([[0,'xyz'.includes(k)||k==='minBound'?0:1],[1,'xyz'.includes(k)||k==='minBound'?0:1]])]))
  curves.size=curve([[0,.16],[.24,1],[.55,.74],[.78,.39],[1,.04]])
  curves.alpha=curve([[0,0],[.14,.72],[.4,.91],[.7,.82],[1,0]])
  curves.speed=curve([[0,.83],[.45,.46],[1,.16]])
  return {id:uid(),name:'新发射器',enabled:true,start:0,end:8,prewarm:true,modules:['spawn','shape','motion','vortex','noise','size','color','render'],muted:[],
    solve:true,speedLimit:0,attraction:35,attractRadius:420,falloff:.5,attractX:0,attractY:0,attractZ:0,rate:460,life:3.2,burst:0,seed:25,shape:'sphere',radius:1.15,width:.2,arms:3,twist:6,x:0,y:0,z:0,speed:.13,rise:0,spread:.04,spin:.38,pull:0,gravity:-2,drag:.18,noise:.13,frequency:1.3,fluid:1,lift:1.65,turbulence:.8,viscosity:.16,floor:-1.3,bounce:.54,event:'none',eventCount:3,eventLife:.56,eventSpeed:1,eventSize:1.8,eventColor:'#ffd7a3',size:3.8,variance:.68,alpha:.85,kind:'sprite',material:'soft',rotation:0,uvSpin:0,glow:.68,sharpness:.36,stretch:1,model:'diamond',blend:'add',trail:.28,
    initial:{},palette:[[0,'#d1edff'],[.38,'#69acfc'],[1,'#8954ff']],colorBy:'age',curves,bindings:{},graph:initialGraph(),...o}
}
const pal=(...c)=>c.map((h,i)=>[i/(c.length-1),'#'+h])
const gal={shape:'galaxy',rate:4100,life:5,seed:32,radius:3.18,width:.24,spin:.14,arms:4,twist:6.5,speed:0,spread:0,noise:.025,frequency:.65,size:2.3,variance:.94,alpha:.84,glow:.72,colorBy:'radius',palette:pal('ffdeb2','ff91b6','cf6ffa','8d5bff','4985ff','90ddff')}
const cloud={...gal,name:'星云辉光',seed:76,rate:550,size:31,alpha:.036,kind:'smoke',glow:.64,width:.34,noise:.08,sharpness:1,palette:pal('ffca99','ff547b','cb39e5','4431ed','2277ff','37beff')}
const stars={name:'星际微光',shape:'box',radius:5,width:1.3,seed:321,rate:330,life:5,speed:0,spread:0,spin:.018,noise:.04,size:2.5,alpha:.57,colorBy:'seed',glow:1.1,palette:pal('7ba4ff','99cbff','fffaff','b39bff')}
const core={name:'辉光核心',shape:'sphere',radius:.24,width:.22,seed:55,rate:260,life:3,size:3.4,glow:1.1,noise:.04,speed:0,spread:0,palette:pal('ffae8e','fff3cc','ffb4b2')}
const plume={name:'流体烟羽',shape:'cone',radius:.32,width:.19,y:-1.65,rate:390,life:4.5,speed:.12,rise:.74,spread:.12,noise:.27,spin:.57,kind:'smoke',size:32,alpha:.072,blend:'normal',lift:2.3,turbulence:1.65,glow:.44,sharpness:1,modules:['spawn','shape','motion','vortex','noise','fluid','size','color','render'],palette:pal('ffb471','ef515f','9860d6','365ec1','8befff')}
const sparks={name:'迸射火星',shape:'point',y:-.8,speed:1.6,rise:3.5,spread:1.2,rate:260,life:2.6,spin:.04,gravity:-3.7,noise:.04,kind:'ribbon',size:2.4,trail:.12,modules:['spawn','shape','motion','gravity','drag','noise','collision','size','color','render'],event:'hit',palette:pal('fffdda','ffaf55','ff631f','ff2846')}
const energy={name:'环绕光带',shape:'ring',radius:1.64,width:.075,spin:1.1,life:4,speed:.02,spread:.01,noise:.09,rate:255,kind:'ribbon',size:2.5,alpha:.66,trail:.34,palette:pal('91eeff','3ebfff','5e41ff')}
const mesh={name:'水晶碎片',shape:'ring',radius:1.62,width:.8,rate:45,life:3.5,kind:'mesh',size:22,noise:.32,rise:.15,speed:.05,spin:.45,palette:pal('f5ddff','ba91ff','6157ed','2dcfed')}
export const assets={
  galaxy:['星涡核心','螺旋星系 · 4 层',[{...gal,name:'螺旋星尘',modules:['spawn','shape','motion','size','color','vortex','noise','point','render']},cloud,core,stars]],
  orb:['蓝色能量球','球体与拖尾 · 3 层',[{name:'聚能粒子',radius:1.25,speed:-.38,rate:1500,life:3,spin:.8,noise:.075,palette:pal('47f8ff','298aff','9c66ff')},energy,{...core,palette:pal('ddfeff','47c6ff','2d63ff')}]],
  fire:['熔金火花','碰撞与事件 · 2 层',[sparks,{...plume,modules:plume.modules.filter(k=>k!=='fluid'),life:1.8,y:-1.05,size:22,rate:190,alpha:.09}]],
  smoke:['浮焰烟流','三维流体 · 2 层',[plume,{...sparks,name:'余烬',event:'none',rate:65,gravity:-.9,rise:2,speed:.71,y:-1.55}]],
  shards:['棱晶风暴','网格与星光 · 2 层',[mesh,stars]],
  ribbons:['极光轨迹','样条与拖尾 · 2 层',[{...energy,name:'极光粒子',shape:'spline',rate:430,radius:2.2,width:.19,spin:.42,noise:.24,twist:4.6,trail:.5,size:3.5,alpha:.84,palette:pal('7effd6','48aeff','7761ff','ff7bbb')},stars]],
  basic:['空白工程','基础发射器 · 1 层',[{name:'基础粒子',rate:200}]]
}
export function preset(key='galaxy'){
  if(!Object.hasOwn(assets,key))throw Error('未知预设')
  const [name,,emit]=assets[key]
  return {version:1,name,duration:8,loop:true,quality:1,variable:1,background:'#070811',plugins:[],emitters:emit.map((e,i)=>emitter({...clone(e),id:'em'+(i+1)}))}
}
export const colorOK=h=>typeof h==='string'&&/^#[0-9a-f]{6}$/i.test(h)
const fail=msg=>{throw Error(msg)}
const textVal=(x,f='')=>typeof x==='string'?x.slice(0,60).trim()||f:f
const checkPoints=(p,col,rich=false)=> {
  if(!Array.isArray(p)||p.length<(rich?0:2)||p.length>(rich?4096:128))fail(rich?'独立曲线最多 4096 个关键帧':'关键帧数须为 2 到 128')
  const a=p.map(q=>{
    if(!Array.isArray(q)||!Number.isFinite(q[0])||(col?!colorOK(q[1]):!Number.isFinite(q[1])))fail('关键帧格式错误')
    if(!col&&q[4]!=null&&!Object.hasOwn(keyModes,q[4]))fail('未知关键帧插值')
    return col?[clamp(q[0]),q[1]]:[rich?clamp(q[0],-1e7,1e7):clamp(q[0]),clamp(q[1],-1e7,1e7),...q.slice(2,4).map(v=>v==null?null:num(v,-1e7,1e7)),...(q[4]?[q[4],...q.slice(5,7).map(v=>v==null?null:num(v,0,1e7))]:[])]
  }).sort((a,b)=>a[0]-b[0])
  if(a.some((v,i)=>i&&v[0]-a[i-1][0]<.00001))fail('关键帧时间重叠')
  return a
}
import {validateReceivers} from './event-receivers.js'
import { validateExtra } from './pipeline.js'
import { typeMap } from './modules.js'
function normalizeCurve(c,rich=true){
  const out=curve(checkPoints(c.points,false,rich),['linear','step','smooth'].includes(c.type)?c.type:rich?'linear':'smooth')
  out.cycles=num(c.cycles,.1,32,1)
  out.reverse=!!c.reverse
  out.wrap=['clamp','repeat','mirror'].includes(c.wrap)?c.wrap:'clamp'
  out.source=['age','time','system','variable'].includes(c.source)?c.source:'age'
  return out
}
export function validate(raw){
  if(raw?.version!==1||!Array.isArray(raw.emitters)||!raw.emitters.length||raw.emitters.length>24)fail('需要 SwarmFX v1 工程，支持 1 到 24 个发射器')
  const p={version:1,name:textVal(raw.name,'未命名工程'),duration:num(raw.duration,1,60,8),loop:!!raw.loop,quality:num(raw.quality,.1,1,1),variable:num(raw.variable,-100,100,1),background:colorOK(raw.background)?raw.background:'#070811',plugins:[],emitters:[]}
  for(const m of raw.plugins||[]){
    if(!textVal(m.name)||!dynamic.includes(m.target)||p.plugins.length>=32)fail('函数插件格式错误')
    expression(m.expr);p.plugins.push({name:textVal(m.name),target:m.target,expr:m.expr})
  }
  for (const src of raw.emitters){
    const e=emitter()
    if(typeof src.id!=='string'||!/^[a-zA-Z0-9_-]{1,50}$/.test(src.id)||p.emitters.some(v=>v.id===src.id))fail('发射器 ID 无效或重复')
    e.id=src.id;e.name=textVal(src.name,e.name);e.start=num(src.start,0,p.duration-.05);e.end=num(src.end,e.start+.05,p.duration,p.duration)
    e.solve=src.solve!==false;e.enabled=src.enabled!==false;e.prewarm=src.prewarm!==false
    for(const [k,[,lo,hi,step]] of Object.entries(fields)){
      if(src[k]!==undefined&& !Number.isFinite(src[k]))fail('参数非数字 '+k)
      const v=num(src[k],lo,hi,e[k]);e[k]=step===1&&k!=='rate'?Math.round(v):v
    }
    for(const [k,[,opts]] of Object.entries(enums))if(src[k]!=null){if(!Object.hasOwn(opts,src[k]))fail('无效选项 '+k);e[k]=src[k]}
    for(const k of ['modules','muted'])if(src[k]){
      if(!Array.isArray(src[k])||src[k].some(m=>!Object.hasOwn(groups,m)))fail('无效模块')
      e[k]=Array.from(new Set(src[k])).sort((a,b)=>stage(a)-stage(b))
    }
    if(colorOK(src.eventColor))e.eventColor=src.eventColor
    if(src.palette)e.palette=checkPoints(src.palette,true)
    const custom=Object.keys(src.curves||{}).filter(k=>k.startsWith('di_')&&privateCurve(k))
    if(custom.length>192)fail('单个发射器的独立曲线数量超限')
    for(const k of [...Object.keys(channels),...custom])if(src.curves?.[k]){
      e.curves[k]=normalizeCurve(src.curves[k],privateCurve(k))
    }
    if(src.graph){graphFn(src.graph);e.graph=clone(src.graph)}
    for(const [k,v] of Object.entries(src.initial||{})){
      if(!Object.hasOwn(initialValues,k)||dim(v)!==dim(initialValues[k])||![v].flat().every(a=>Number.isFinite(a)&&Math.abs(a)<1e8))fail('初始化属性格式错误 '+k)
      e.initial[k]=Array.isArray(initialValues[k])?[...v]:[v].flat()[0]
    }
    for(const [k,v] of Object.entries(src.bindings||{})){
      if(!inputKeys.includes(k))fail('参数绑定无效 '+k)
      e.bindings[k]=checkInput(v,k,typeMap(raw),e.curves)
    }
    for(const k of ['data','mesh']){
      if(src[k]){if(!Array.isArray(src[k])||!src[k].length||src[k].length>(k==='data'?60000:4608)||src[k].length%(k==='mesh'?9:3)||!src[k].every(v=>Number.isFinite(v)&&Math.abs(v)<=1000))fail('空间数据格式错误');e[k]=src[k]}
    }
    if(src.texture){if(typeof src.texture!=='string'||src.texture.length!==49152||!/^[a-zA-Z0-9+/]+$/.test(src.texture))fail('材质贴图应为 96 × 96 RGBA');e.texture=src.texture}
    if(src.spriteAsset!==undefined){
      if(!e.texture||typeof src.spriteAsset!=='string'||!raw.production?.assets?.some(a=>a.id===src.spriteAsset&&a.kind==='texture'))fail('精灵纹理引用无效')
      e.spriteAsset=src.spriteAsset
    }
    if(e.material==='texture'&&!e.texture)fail('请先导入精灵贴图')
    if(e.shape==='data'&&!e.data)fail('请先导入点云文件')
    if(e.model==='custom'&&!e.mesh)fail('请先导入 OBJ')
    if(src.receiver){
      const minimum=src.receiver.minimum??e.eventCount
      e.receiver={source:src.receiver.source,minimum,random:src.receiver.random??minimum<e.eventCount}
    }
    p.emitters.push(e)
  }
  validateReceivers(p.emitters)
  return validateExtra(p,raw,normalizeCurve)
}
// Bake arbitrary functions and Hermite curves to a compact row-major storage buffer.
export const SAMPLES=256,STRIDE=24
export function bake(e,p,time){
  const bank=SAMPLES*STRIDE,buf=new Float32Array(bank*2+STRIDE),cs=e.curves
  const bindings=Object.entries(e.bindings).filter(([k])=>dynamic.includes(k))
  const slots=['size','alpha','speed','glow','','','','spin','noise','rise','gravity','pull','stretch','drag','width','radius','frequency','variance','x','y','z']
  for(let j=0;j<slots.length;j++){
    const b=e.bindings[slots[j]]
    buf[2*bank+j]=b?.fn==='Return Normalized Exec Index'?-1:b?.mode==='random'?53+j+randomOffset(b,e._vars):5
  }
  const ctx={time,life:e.life,pi:Math.PI,dt:1/60,system:time/p.duration,variable:p.variable}
  const enabled=Object.fromEntries(Object.keys(groups).map(k=>[k,has(e,k)]))
  for(let i=0;i<SAMPLES;i++){
    const u=i/(SAMPLES-1),ix=i*STRIDE;ctx.age=u;ctx.seed=hash(e.seed+i*97)
    const cv=k=>curveAt(cs[k],ctx[cs[k].source]??u)
    const v={},upper={}
    for(const k of dynamic)v[k]=e[k]
    for(const [k,b] of bindings){
      ctx.input=e[k]
      const varying=(b.mode==='random'&&b.sample!=='age')||b.path==='Particles.Random'||b.fn==='Return Normalized Exec Index'
      const f=r=>b.fn==='Return Normalized Exec Index'?r:evalInput(b,e,ctx,r)
      const cast=x=>clamp(Number.isFinite(x)?x:0,fields[k][1],fields[k][2])
      if(varying)upper[k]=cast(f(1))
      v[k]=cast(f(varying?0:ctx.seed))
    }
    const color=enabled.color?gradient(e.palette,e.colorBy==='time'?ctx.system:u):[1,1,1]
    const store=(v,offset)=>buf.set([enabled.size?v.size*Math.max(0,cv('size')):e.size,enabled.color?clamp(v.alpha*cv('alpha')):1,enabled.motion?v.speed*cv('speed'):0,v.glow,
      ...color,enabled.vortex?v.spin:0,enabled.noise?v.noise:0,enabled.motion?v.rise:0,enabled.gravity?v.gravity:0,enabled.vortex?v.pull:0,
      v.stretch,enabled.drag?v.drag:0,v.width,v.radius,v.frequency,v.variance,v.x+cv('x'),v.y+cv('y'),v.z+cv('z'),cv('r'),cv('g'),cv('b')],offset)
    store(v,ix)
    if(Object.keys(upper).length){
      store({...v,...upper},ix+bank)
      for(let j=0;j<STRIDE;j++)buf[ix+bank+j]-=buf[ix+j]
    }
  }
  buf[2*bank+22]=e.seed
  buf[2*bank+23]=Math.max(1,population(e,time,p.quality)-1)
  return buf
}
export function sampleTable(buf,index,id){
 const bank=SAMPLES*STRIDE,d=buf[bank+index]
 const slot=buf[bank*2+index%STRIDE]
 return d===0?buf[index]:buf[index]+d*(slot<0?clamp((id-buf[bank*2+22]*15901)/13/buf[bank*2+23]):hash(id+slot))
}
export const animated=e=>e._dynamic||Object.values(e.curves).some(c=>c.source==='time'||c.source==='system')||e.colorBy==='time'||Object.values(e.bindings).some(b=>b.mode==='parameter'||b.mode==='function'||b.loPath||b.hiPath||b.mode==='graph'||/(time|system)/.test(b.expr||''))
export function population(e,t,quality,limit=1e6){
  if(!e.enabled||!has(e,'spawn')||!has(e,'render')||(e._clock?!e._visible:t<e.start||t>=e.end))return 0
  return Math.min(limit,Math.round(Math.min(e.rate*e.life+e.burst,1000000)*quality))
}

