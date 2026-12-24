import {moveRow,stackCatalog} from './stack-order.js'
import {duplicateInstance,expandLayer,layersCatalog} from './particle-layers.js'
import {limits,workflow} from './agent-catalog.js'
import {curveTypes,getChannel,enumTypes,arrayTypes,records,objectTypes} from './user-schema.js'
import {userKinds,functions,fieldLabels,initialValues,privateCurve,richChannel} from './links.js'
import {inputKeys} from './model.js'
import {curveTemplates,keyModes,editKeyMode} from './curve-presets.js'
import {vfxAction} from './vfx-materials.js'
import {vfxCatalog} from './vfx-catalog.js'
import {authorAction,productionCatalog} from './authoring.js'
import {validate,emitter,preset,groups,fields,enums,channels,assets,dynamic,uid,has} from './model.js'
import {clone,curve,ops,graphFn} from './math.js'
import {extraAction,extraCatalog,defaults,timingNames,timingEnums,ageModes,ownerKeys,cameraKeys,actorKeys,emitterKeys} from './pipeline.js'
import {attributes,scriptOps,availableWrites} from './modules.js'
export function getEmitter(p,id){
  const e=p.emitters.find(e=>e.id===id||e.name===id)
  if(!e)throw Error('找不到发射器 '+id)
  return e
}
const allowed=new Set([...Object.keys(fields),...Object.keys(enums),'name','start','end','solve','enabled','prewarm','data','mesh','texture','eventColor'])
function assign(dst,values,keys){
  if(!values||typeof values!=='object')throw Error('缺少 values')
  for(const [k,v] of Object.entries(values)){
    if(!keys.has(k))throw Error('不支持参数 '+k)
    dst[k]=clone(v)
  }
}
// A cross-emitter drop operates on the cloned transaction. Bound inputs travel
// with the module. Never overwrite an existing module or a destination curve.
function transferRow(p,{src,dst,key,ins,def,targetPhase},a){
 if(ins){
  let moved=ins
  if(src!==dst||a.copy){
   const id=a.as??(a.copy||dst.scripts.some(v=>v.id===ins.id)?uid():ins.id)
   if(dst.scripts.some(v=>v.id===id))throw Error('目标实例 ID 重复')
   moved=duplicateInstance(ins,id,dst===p?p.systemCurves:dst.curves,src===p?p.systemCurves:src.curves)
   if(!a.copy){moved.label=ins.label;src.scripts.splice(src.scripts.indexOf(ins),1)}
   dst.scripts.push(moved)
  }
  if(targetPhase===def.stage)delete moved.stage
  else moved.stage=targetPhase
  return 'script-'+moved.id
 }
 if(src===dst)return key
 const settings=groups[key][2].filter(k=>!k.endsWith('Curve'))
 const extra={spawn:['prewarm','rateScale','burstTime','probability'],shape:['data'],motion:['initialVelocity'],color:['colorBy']}
 const props=[...settings,...extra[key]||[]]
 const bindings=Object.fromEntries(props.filter(k=>src.bindings[k]).map(k=>[k,src.bindings[k]]))
 const copy=duplicateInstance({bindings},key,dst.curves,src.curves)
 for(const k of props){
  if(src[k]!==undefined)dst[k]=clone(src[k])
  if(copy.bindings[k])dst.bindings[k]=copy.bindings[k]
  else delete dst.bindings[k]
 }
 for(const k of ({shape:['x','y','z'],motion:['speed'],size:['size'],color:['r','g','b','alpha']})[key]||[])dst.curves[k]=clone(src.curves[k])
 if(key==='motion'){
  if(src.initial.initialVelocity)dst.initial.initialVelocity=clone(src.initial.initialVelocity)
  else delete dst.initial.initialVelocity
  if(!a.copy){delete src.initial.initialVelocity;delete src.bindings.initialVelocity}
 }
 if(key==='spawn')dst.timing={...dst.timing,...Object.fromEntries(['burstTime','probability','rateScale'].map(k=>[k,src.timing[k]]))}
 dst.modules.push(key)
 dst.muted=dst.muted.filter(k=>k!==key)
 if(src.muted.includes(key))dst.muted.push(key)
 if(!a.copy){src.modules=src.modules.filter(k=>k!==key);src.muted=src.muted.filter(k=>k!==key)}
 return key
}
export class Studio{
  constructor(project=preset()){
    this.p=validate(project);this.selected=this.p.emitters[0].id;this.rev=1;this.past=[];this.future=[];this.log=[]
  }
  get e(){return getEmitter(this.p,this.selected)}
  snapshot(){return {p:this.p,selected:this.selected}}
  read(){return clone({...this.snapshot(),revision:this.rev})}
  commit(p,id,label,checkpoint=this.snapshot()){
    const valid=validate(p)
    if(JSON.stringify(checkpoint.p)===JSON.stringify(valid)&&checkpoint.selected===id){this.p=valid;return false}
    this.past.push({...checkpoint,label})
    if(this.past.length>64)this.past.shift()
    this.future=[];this.p=valid;this.selected=this.p.emitters.some(e=>e.id===id)?id:this.p.emitters[0].id
    this.record(label);return true
  }
  record(label,op='commit'){this.rev++;this.log.unshift({label,time:new Date().toLocaleTimeString('zh-CN',{hour12:false})});this.log.length=Math.min(80,this.log.length);this.onRecord?.(op)}
  history(forward=false){
    const src=forward?this.future:this.past,dest=forward?this.past:this.future
    if(!src.length)return false
    const old=src.pop();dest.push({...this.snapshot(),label:old.label})
    this.p=old.p;this.selected=old.selected;this.record((forward?'重做 · ':'撤销 · ')+old.label,forward?'redo':'undo');return true
  }
  apply(actions,label='编辑工程',base=this.rev){
    if(base!==this.rev)throw Error('工程已被修改，请重新读取后再应用')
    if(!Array.isArray(actions)||!actions.length||actions.length>100)throw Error('每次操作需要 1 到 100 条指令')
    let p=clone(this.p),selected=this.selected
    for(let a of actions){
      if(a.op==='layer'||a.op==='layerKey'||a.op==='module'&&a.key==='noise'&&a.instance)a=expandLayer(p,a.op==='module'?{...a,op:'layer',type:'curl'}:a,selected)
      if(a.op==='stackMove'){
       moveRow(p,{...a,id:a.id??selected},(plan,edit)=>transferRow(p,plan,edit))
       continue
      }
      if(a.op==='vfx'){vfxAction(p,a,selected);continue}
      if(authorAction(p,a)||extraAction(p,a,selected))continue
      if(a.op==='preset'){p=validate({...preset(a.key),production:p.production});selected=p.emitters[0].id;continue}
      if(a.op==='system'){if(Number.isFinite(a.values?.duration)){
        const d=Math.min(60,Math.max(1,a.values.duration)),old=p.duration
        for(const e of p.emitters){if(e.end===old)e.end=d;if(e.timing.duration===old)e.timing.duration=d}
        if(p.state.duration===old)p.state.duration=d
        if(p.sequence.end===old)p.sequence.end=d
        for(const t of p.sequence.tracks)t.keys=t.keys.map(([x,v])=>[x*d/old,v])
      }assign(p,a.values,new Set(['quality','duration','loop','name','background','variable']));continue}
      if(a.op==='eventHandler'){
        const target=a.create?emitter({id:a.id||uid(),end:p.duration,seed:(p.emitters.length+1)*153}):getEmitter(p,a.id||selected)
        if(a.remove&&!a.create){delete target.receiver;target.event='none';continue}
        const source=getEmitter(p,a.source||target.receiver?.source||selected)
        const type=a.event||target.receiver&&target.event||'death'
        if(a.create){
          target.name=source.name+' · '+(type==='death'?'Death':'Collision')
          target.scripts=[];target.timing={...defaults,duration:p.duration}
          p.emitters.push(target);selected=target.id
        }
        if(type==='hit'&&!source.modules.includes('collision'))source.modules.push('collision')
        if(type==='hit')source.muted=source.muted.filter(x=>x!=='collision')
        assign(target,a.values||{},new Set(['eventCount','eventLife','eventSpeed','eventSize','eventColor','name']))
        const minimum=a.minimum??Math.min(target.receiver?.minimum??target.eventCount,target.eventCount)
        const random=a.random??(a.minimum!==undefined?minimum<target.eventCount:target.receiver?.random??false)
        target.event=type;target.receiver={source:source.id,minimum,random}
        continue
      }
      if(a.op==='add'){
        const e=emitter({id:a.id||uid(),end:p.duration,seed:(p.emitters.length+1)*153})
        e.scripts=[];e.timing={...defaults,duration:p.duration};assign(e,a.values||{},allowed);if(a.modules)e.modules=clone(a.modules)
        p.emitters.push(e);selected=e.id;continue
      }
      if(a.op==='install'){
        const m={target:a.target,expr:a.expr,name:a.name}
        p.plugins=p.plugins.filter(x=>x.name!==a.name);p.plugins.push(m);continue
      }
      if(a.op==='uninstall'){p.plugins=p.plugins.filter(x=>x.name!==a.name);continue}
      const e=getEmitter(p,a.id||selected)
      switch(a.op){
        case 'select':selected=e.id;break
        case 'set':assign(e,a.values,allowed);if(Object.hasOwn(a.values,'texture'))delete e.spriteAsset;break
        case 'duplicate':{
          const copy={...clone(e),id:uid(),seed:(e.seed+11)%65536,name:e.name+' 副本'}
          if(copy.editorPos)copy.editorPos[0]+=238;p.emitters.splice(p.emitters.indexOf(e)+1,0,copy);selected=copy.id;break
        }
        case 'remove':if(p.emitters.length===1)throw Error('至少保留一个发射器');p.sequence.tracks=p.sequence.tracks.filter(t=>t.target!==e.id);p.emitters.splice(p.emitters.indexOf(e),1);if(selected===e.id)selected=p.emitters[0].id;break
        case 'move':p.emitters.splice(p.emitters.indexOf(e),1);p.emitters.splice(a.index,0,e);break
        case 'module':{
          const k=a.key;if(!Object.hasOwn(groups,k))throw Error('未知模块 '+k)
          const old=e.modules.indexOf(k)
          e.modules=e.modules.filter(m=>m!==k)
          if(!a.remove)e.modules.splice(a.index??(old<0?e.modules.length:old),0,k)
          if(a.enabled!==undefined||a.remove){e.muted=e.muted.filter(m=>m!==k);if(a.enabled===false&&!a.remove)e.muted.push(k)}
          break
        }
        case 'curvePreset':
          if(!getChannel(p,e,a.key)||!Object.hasOwn(curveTemplates,a.name))throw Error('曲线或预设不存在')
          Object.assign(getChannel(p,e,a.key),clone(curveTemplates[a.name]));break
        case 'curveKey':{
          const points=getChannel(p,e,a.key)?.points
          if(!points)throw Error('未知曲线')
          if(!Number.isFinite(a.time)||(richChannel(a.key)?Math.abs(a.time)>1e7:a.time<0||a.time>1))throw Error('关键帧时间超出范围')
          let index=points.findIndex(x=>Math.abs(x[0]-a.time)<.00001)
          if(a.remove){if(index<0)throw Error('关键帧不存在');points.splice(index,1);break}
          if(index<0){if(!Number.isFinite(a.value))throw Error('缺少数值');points.push([a.time,a.value]);points.sort((a,b)=>a[0]-b[0]);index=points.findIndex(x=>x[0]===a.time)}
          else if(a.value!==undefined)points[index][1]=a.value
          if(a.mode)editKeyMode(points,index,a.mode)
          break
        }
        case 'curve':{
          const ch=getChannel(p,e,a.key)
          if(!ch&&!privateCurve(a.key))throw Error('未知曲线')
          const pool=a.key.startsWith('si_')?p.systemCurves:e.curves
          Object.assign(ch||(pool[a.key]=curve([[0,0],[1,1]])),clone(a.value));break
        }
        case 'gradient':e.palette=clone(a.stops);break
        case 'initial':
          e.initial??={}
          if(!Object.hasOwn(initialValues,a.key))throw Error('无效初始化属性')
          if(a.value==null)delete e.initial[a.key];else e.initial[a.key]=clone(a.value)
          break
        case 'bind':
          if(!inputKeys.includes(a.key))throw Error('该参数不支持动态输入')
          if(!a.value)delete e.bindings[a.key];else e.bindings[a.key]=clone(a.value)
          break
        case 'graph':graphFn(a.graph);e.graph=clone(a.graph);break
        default:throw Error('未知指令 '+a.op)
      }
    }
    return this.commit(p,selected,label)
  }
}
export const catalog=()=>({
  limits,workflow,layers:layersCatalog,stack:stackCatalog,
  eventHandler:{op:'eventHandler',create:true,id:'sparks',source:'SOURCE_ID',event:'death',random:true,minimum:2,values:{eventCount:5,eventLife:.7,eventSpeed:2,eventColor:'#ffee88'}},
  vfx:vfxCatalog,production:productionCatalog,parameterInputs:{attributes:'attribute 使用 path，例如 System.Power、Emitter.Gain 或 Particles.Offset，支持 type、value、rename 和 remove。Module 按阶段读写，Engine 内置属性只读。',userKinds,enumTypes,records,arrayTypes,curveTypes,objectTypes,functions,fieldLabels,initialValues,inputKeys,examples:[
   {op:'curve',key:'di_rate_lo',value:{type:'linear',points:[[0,1],[1,0]]}},
   {op:'bind',key:'rate',value:{mode:'random',lo:0,hi:4100,recalculate:true,loInput:{mode:'curve',channel:'di_rate_lo',index:{mode:'parameter',path:'Emitter.NormalizedLoopAge'},scale:1800}}},
   {op:'user',name:'强度包络',type:'Curve'},{op:'curvePreset',key:'User.强度包络.Curve',name:'PulseOut'},
   {op:'bind',key:'glow',value:{mode:'curve',channel:'User.强度包络.Curve',scale:2,index:{mode:'parameter',path:'Particles.NormalizedAge'}}},
   {op:'attribute',path:'Particles.偏移',type:'vec3',value:[.1,0,0]},
   {op:'user',name:'Rates',type:'ArrayFloat',value:[80,900,2000]},{op:'bind',key:'rate',value:{mode:'array',fn:'Get',path:'User.Rates',index:1}},
   {op:'user',name:'Surface',type:'MaterialInterface',value:'rim'},{op:'actor',id:'fx',values:{materialParam:'Surface'}},
   {op:'user',name:'Density',type:'float',value:800},{op:'bind',key:'rate',value:{mode:'parameter',path:'User.Density'}},
   {op:'user',name:'Density',rename:'SpawnRate'},{op:'bind',key:'life',value:{mode:'random',lo:1,hi:3}},
   {op:'bind',key:'size',value:{mode:'function',fn:'Multiply Float',args:{A:{mode:'parameter',path:'User.Intensity'},B:4}}},
  ],moduleInputs:{usage:'在 swarmfx_read 的目标阶段找到实例 id 和定义的输入名。以下两个操作任选其一，用 reset 清除覆盖。',examples:[
    {op:'instance',id:'em1',instance:'brightness',bindings:{Gain:{mode:'random',lo:.6,hi:1.4}}},
    {op:'instance',id:'em1',instance:'brightness',links:{Gain:'Particles.亮度'}}
  ]}},curveTemplates:Object.keys(curveTemplates),keyModes,
  semantic:'原子应用 actions 数组。id 为发射器 ID 或名称，省略时操作当前选择。内置归一化通道横坐标 0–1，独立曲线可使用任意有限时间（±1e7），动态绑定替换基础值。使用受限参数表达式写 Module，禁止 JS 或原始 WGSL。',
  examples:[{op:'preset',key:'galaxy'},{op:'system',values:{duration:8,quality:1,loop:true,variable:1,background:'#080910'}},
    {op:'add',id:'dust',values:{name:'星尘',shape:'sphere',kind:'sprite',rate:500}},
    {op:'select',id:'dust'},{op:'set',values:{spin:.5}},{op:'module',key:'gravity',enabled:true,index:3},
    {op:'gradient',stops:[[0,'#55ccff'],[1,'#9966ff']]},{op:'curve',key:'size',value:{type:'smooth',points:[[0,0],[.5,1],[1,0]]}},
    {op:'curvePreset',key:'maxBound',name:'PulseOut'},{op:'curveKey',key:'maxBound',time:.5,value:.7,mode:'auto'},
    {op:'bind',key:'alpha',value:{mode:'random',lo:.1,hiCurve:'maxBound',sample:'particle'}},
    {op:'bind',key:'size',value:{mode:'expression',expr:'input*(1+0.2*sin(time))'}},
    {op:'install',target:'size',name:'呼吸',expr:'input*(1+0.2*sin(time))'},
    {op:'graph',graph:{nodes:[{id:1,op:'age',args:[],x:10,y:24}],out:1}},{op:'bind',key:'alpha',value:{mode:'graph'}},
    {op:'duplicate'},{op:'move',index:0},{op:'remove'}],
  formats:{bind:'value = null 清除，或 {mode:random,lo,hi,loCurve?,hiCurve?,sample:particle|age} / {mode:variable} / {mode:curve,channel} / {mode:graph} / {mode:parameter,path:Emitter.LoopedAge} / {mode:expression,expr}',graph:'args 由数字或 {link:节点id} 构成，op 取函数名、age、seed、life、input、variable、system、time、pi、dt、constant。constant 节点含 value',module:'remove:true 移除，enabled:false 禁用',curve:'type = smooth|linear|step. source = age|time|system|variable. wrap = clamp|repeat|mirror. points = [x,y,入切线,出切线,关键帧模式][]'},
  pipeline:{...extraCatalog,attributes,availableWrites,scriptOps,defaults,timingNames,timingEnums,ageModes,ownerKeys,cameraKeys,actorKeys,emitterKeys},
  presets:Object.keys(assets),fields,enums,extra:['start','end','name','enabled','prewarm','eventColor'],modules:groups,curves:channels,dynamic,functions:ops
})
const colors={蓝:'#408aff',青:'#42edff',紫:'#ac63ff',金:'#ffbd40',橙:'#ff832a',红:'#ff425d',粉:'#ff75b5',绿:'#36efac',白:'#ffffff',黄:'#ffef86'}
export function localRequest(text,studio){
  const s=text.trim()
  if(s[0]==='['||s[0]==='{'){const a=JSON.parse(s);return Array.isArray(a)?a:a.actions||[a]}
  const actions=[]
  const index=s.match(/第\s*([一二三四五六七八九\d]+)\s*(?:个|层|组|条|个发射器)?/)
  const target=index?studio.p.emitters[(Number(index[1])||'一二三四五六七八九'.indexOf(index[1])+1)-1]:studio.p.emitters.find(e=>s.includes(e.name))||studio.e
  if(!target)throw Error('工程里没有这层粒子')
  const id=target.id,values={}
  if(/(?:创建|生成|制作|切换|来个|加载|做一|新建|换成|打开|切到)/.test(s)){
    const key=Object.keys(assets).find(k=>s.includes(assets[k][0]))||(/能量球|光球/.test(s)?'orb':/烟雾|烟流/.test(s)?'smoke':/火花|焰火/.test(s)?'fire':/星系|银河|星涡/.test(s)?'galaxy':/水晶|碎片/.test(s)?'shards':/极光/.test(s)?'ribbons':null)
    if(key)return [{op:'preset',key}]
  }
  if(/(?:新增|添加|新建|创建|加一)(?:一个|一层|一组|个|层)?(?:发射器|粒子)/.test(s))return [{op:'add',values:{name:'粒子层 '+(studio.p.emitters.length+1)}}]
  if(/删除.*(?:发射器|层)/.test(s))return [{op:'remove',id}]
  if(/复制.*(?:发射器|层|星尘)/.test(s))return [{op:'duplicate',id}]
  if(/隐藏|显示/.test(s))values.enabled=s.includes('显示')
  if(/反转|反向|逆时针/.test(s))values.spin=-target.spin
  if(/顺时针/.test(s)&&!/逆时针/.test(s))values.spin=-Math.abs(target.spin)
  const numbers='(-?\\d+(?:\\.\\d+)?)'
  const parse=(k,regexp,mod)=>{
    const m=s.match(regexp);if(!m)return
    const tail=s.slice(m.index+m[0].length).split(/[，。；,、]/)[0],prefix=s.slice(0,m.index).split(/[，。；,、]/).at(-1)
    if(/保留|不变|别改|不修改/.test(prefix+tail))return
    const n=tail.match(new RegExp(numbers)),base=target[k]
    if(/一半|减半|降低一半/.test(tail))values[k]=base*.5
    else if(/翻倍|加倍|两倍/.test(tail))values[k]=base*2
    else if(n)values[k]=tail.includes('%')?base*(1+(/减|降低|少/.test(tail)?-1:1)*Number(n[1])/100):tail.includes('倍')?base*Number(n[1]):Number(n[1])
    else if(/小|降低|减|慢|少|弱|暗/.test(tail)||/减小|减少|降低/.test(prefix))values[k]=base*.65
    else values[k]=(base||.15)*1.5
    if(mod&&!has(target,mod))actions.push({op:'module',id,key:mod,enabled:true})
  }
  parse('spin',/旋转速度|旋转|转速|转动/,'vortex')
  parse('rate',/粒子数量|粒子数|发射率|生成速率|密度|发射速率/);parse('size',/粒子大小|尺寸|直径/);parse('life',/生命周期|寿命/);parse('radius',/半径|范围/)
  parse('alpha',/不透明度|透明度/);parse('glow',/辉光|亮度|发光/);parse('rise',/上升速度|垂直速度/);parse('gravity',/重力/,'gravity')
  if(/噪声|扰动|湍流/.test(s)){
    const off=/关闭|去掉|移除|禁用/.test(s)
    actions.push({op:'module',id,key:'noise',enabled:!off})
    if(!off)parse('noise',/噪声|扰动|湍流/)
  }
  if(/拖尾/.test(s))values.kind=/关闭|去掉|移除|禁用/.test(s)?'sprite':'ribbon'
  if(/流体/.test(s))actions.push({op:'module',id,key:'fluid',enabled:!/关闭|移除/.test(s)})
  if(/碰撞/.test(s))actions.push({op:'module',id,key:'collision',enabled:!/关闭|移除/.test(s)})
  if(/淡出|消失|渐隐/.test(s))actions.push({op:'curve',id,key:'alpha',value:curve([[0,0],[.12,1],[.75,.85],[1,0]])})
  if(/先大后小|先变大.*变小/.test(s))actions.push({op:'curve',id,key:'size',value:curve([[0,.04],[.35,1.3],[1,0]])})
  const cols=(s.match(/#[a-fA-F0-9]{6}|[蓝青紫金橙红粉绿白黄]/g)||[]).map(c=>colors[c]||c)
  if(cols.length){
    if(cols.length===1)cols.unshift('#fff4e4')
    actions.push({op:'gradient',id,stops:cols.map((v,i)=>[i/(cols.length-1),v])})
  }
  if(/优化|性能|降采样/.test(s))actions.push({op:'system',values:{quality:Math.max(.1,studio.p.quality*.7)}})
  if(Object.keys(values).length)actions.push({op:'set',id,values})
  if(!actions.length)throw Error('本地指令暂不支持这句话。可试“第二层旋转速度减半”，或连接模型处理自由描述。')
  return actions
}

