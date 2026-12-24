import {stackRows,isInstance} from './stack-order.js'
import {fields,groups,enums,has,assets,channels,dynamic} from './model.js'
import {clamp,curveAt} from './math.js'
export const $=s=>document.querySelector(s),$$=s=>Array.from(document.querySelectorAll(s))
export const esc=v=>String(v??'').replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]))
const glyphs={...LUCIDE,brand:'<path d="M20 5H9L4 12h16l-5 7H4" stroke-width="2.5"/>'}
export const icon=(k,n=16)=>`<svg class="i i-${k}" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${glyphs[k]||glyphs.sparkles}</svg>`
export const cmd=(op,k='',title='',content='',cls='',extra='')=>`<button type="button" class="${cls} ${content?'label':'ib'}" data-act="${esc(op)}" title="${esc(title)}" aria-label="${esc(title)}" ${extra}>${k?icon(k):''}${content}</button>`
export const options=(items,value)=>Object.entries(items).map(([k,v])=>`<option value="${esc(k)}" ${k==value?'selected':''}>${esc(v)}</option>`).join('')
export const select=(k,items,value,title='')=>`<select data-prop="${k}" aria-label="${esc(title||k)}">${options(items,value)}</select>`
export const grad=e=>'linear-gradient(90deg,'+e.palette.map(v=>v[1]+' '+v[0]*100+'%').join(',')+')'
export const dotColor=e=>e.palette[Math.floor(e.palette.length*.55)][1]
export const shapeIcon=e=>({galaxy:'orbit',sphere:'globe',box:'box',cone:'flame',ring:'circle-dashed',spline:'spline',point:'sparkles',data:'database'}[e.shape])
export const precision=n=>Number(n.toFixed(3))
export const miniCurve=(c,color,w=156,h=34)=>{
  const pts=Array.from({length:81},(_,i)=>(i*w/80).toFixed(2)+','+(h-3-(h-7)*clamp(curveAt({...c,cycles:1,reverse:false,wrap:'clamp'},i/80)/1.12)).toFixed(2)).join(' ')
  return `<svg width="100%" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none"><polygon points="0,${h} ${pts} ${w},${h}" fill="${color}" fill-opacity=".10"/><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.6"/>${c.points.map(p=>`<circle cx="${p[0]*w}" cy="${h-3-(h-7)*clamp(p[1]/1.12)}" r="2.1" fill="${color}"/>`).join('')}</svg>`
}
export function logo(){
  let rings=''
  for(let j=0;j<3;j++)for(let i=0;i<11;i++){
    const a=j*2.094+i*.193,r=3.8+i*1.21
    rings+=`<circle cx="${19+Math.cos(a)*r}" cy="${19+Math.sin(a)*r}" r="${2.44-i*.147}" fill="${['#b6a2ff','#9d78ff','#7963f6'][j]}"/>`
  }
  return `<svg width="35" height="35" viewBox="0 0 38 38" role="img" aria-label="SwarmFX">${rings}</svg>`
}
export function layout(){
  return `<header><div class="brand">${logo()}<span>Swarm<b>FX</b></span></div><i class="sep"></i>
  ${cmd('file','folder-open','工程菜单','<span id="projectTitle"></span>'+icon('chevron-down',13),'project')}
  <span id="saved" class="quiet"></span><div class="grow"></div>
  ${cmd('undo','undo-2','撤销 Ctrl Z')}${cmd('redo','redo-2','重做 Ctrl Shift Z')}<i class="sep"></i>
  ${cmd('save','save','保存工程 Ctrl S','<span>保存</span>','top-action')}
  ${cmd('export','download','导出工程、图像或视频','<span>导出</span>'+icon('chevron-down',13),'top-action export')}
  </header>
  <main><aside id="left"></aside>
    <section id="center">
    <div id="viewport">
      <canvas id="world"></canvas><canvas id="preview" aria-label="粒子三维预览"></canvas><canvas id="grid"></canvas>
      <div class="vtools"><div class="seg view-mode">${cmd('projection','box','视图与投影','<span id="projection">透视</span>'+icon('chevron-down',13))}</div>
      <div class="seg">${cmd('grid','grid-3x3','显示地面网格 G')}${cmd('reset','focus','聚焦并复位相机 F')}${cmd('rotate','rotate-3d','自动环绕')}</div><div class="grow"></div>
      <div class="seg">${cmd('shot','camera','保存预览 PNG')}${cmd('maximize','maximize','最大化视口 M')}</div></div>
      <div id="stats"></div><svg id="axis" width="76" height="76" viewBox="0 0 76 76"></svg>
      <div id="notice" role="status"></div><div id="recording" hidden></div>
    </div>
    <div id="transport">
    ${cmd('loop','repeat-2','循环播放','', 'loop')}
    <div class="grow"></div>${cmd('restart','skip-back','重置模拟 Space / Home')}${cmd('back','step-back','后退一帧 ←')}
    ${cmd('play','pause','播放或暂停','','play')}${cmd('next','step-forward','前进一帧 →')}${cmd('end','skip-forward','跳到结尾 End')}
    <div class="grow"></div><button data-act="time" id="time" title="修改当前时间和总时长"></button>
    ${select('speedFactor',{'0.1':'0.1×','0.25':'0.25×','0.5':'0.5×','1':'1.0×','1.5':'1.5×','2':'2.0×'},1,'播放速度')}
    </div></section>
    <aside id="right"></aside>
    <section id="bottom"></section>
    <div class="split" id="hSplit"></div><div class="split" id="lSplit"></div><div class="split" id="rSplit"></div>
  </main>
  <footer><div id="engine"></div><i class="sep"></i><span id="footInfo"></span><div class="grow"></div><span class="hint">左键旋转 · 右键平移 · 滚轮缩放</span>${cmd('help','circle-help','使用指南与快捷键','<span>帮助</span>')}</footer>
  <nav id="mobile">${cmd('layers','layers','系统','系统')}${cmd('viewport','box','预览','预览')}${cmd('props','sliders-horizontal','属性','属性')}${cmd('editors','spline','编辑','编辑')}</nav>
  <div id="popup" hidden></div><dialog id="dialog"></dialog><input type="file" id="open" hidden><div id="toast" role="status"></div>`
}
function moduleRow(p,e,k){
  if(k==='solve'||isInstance(k)){
   const a=e.scripts.find(v=>v.id===k.slice(7)),m=a&&p.library.find(v=>v.id===a.script)
   const name=a?a.label||m.name:'Solve Forces and Velocity',on=a?a.enabled:e.solve
   return `<div class="modrow ${on?'':'off'}" draggable="true" data-mod="${k}">${icon('grip-vertical',14)}<button class="modlabel" data-act="pick:${e.id}:${k}">${esc(name)}</button>${cmd(a?'insToggle:'+e.id+':'+a.id:'solver:'+e.id,on?'check':'','启用或禁用'+name,'','tick '+(on?'checked':''))}</div>`
  }
  const [name,ico]=groups[k],on=has(e,k)
  return `<div class="modrow ${on?'':'off'}" draggable="true" data-mod="${k}">
   ${icon('grip-vertical',14)}<button class="modlabel" data-act="go:${k}">${icon(ico,15)}<span>${name}</span></button>
   ${cmd('toggle:'+k,on?'check':'','启用或禁用'+name,'','tick '+(on?'checked':''))}${cmd('modMenu:'+k,'ellipsis','模块操作','','more')}</div>`
}
export function outliner(st,ui){
 const e=st.e
 return `<div class="bar tabs"><button data-act="layers" class="${ui.library?'':'active'}">${icon('layers')}系统</button><button data-act="library" class="${ui.library?'active':''}">${icon('library')}资产库</button><div class="grow"></div>${cmd('add','plus','添加发射器')}</div>
  ${ui.library?`<div class="scroll assetlist"><button class="asset" data-act="demo"><span class="thumb t-orb"></span><span>脉冲装置<small>自定义模块和序列示例</small></span></button>${Object.entries(assets).map(([k,[name,sub]])=>`<button data-act="preset:${k}" class="asset"><span class="thumb t-${k}"></span><span>${name}<small>${sub}</small></span></button>`).join('')}<hr>${cmd('importEmitter','file-up','导入发射器','导入发射器','outlined')}${cmd('plugins','blocks','管理函数插件','函数插件','outlined')}</div>`:`
  <div id="emitters">
   <div class="sectionTitle">发射器 <span class="amount">${st.p.emitters.length}</span><div class="grow"></div>${cmd('system','settings-2','系统设置')}</div>
   <div class="elist scroll">${st.p.emitters.map(v=>`<div class="erow ${e===v?'chosen':''} ${v.enabled?'':'off'}" data-em="${v.id}" draggable="true">
    <button data-act="select:${v.id}" class="elabel"><span class="symbol" style="color:${dotColor(v)}">${icon(shapeIcon(v),17)}</span><span>${esc(v.name)}</span></button>
    ${cmd('eye:'+v.id,v.enabled?'eye':'eye-off','切换可见性')+cmd('emMenu:'+v.id,'ellipsis','发射器操作')}</div>`).join('')}</div>
   </div>
   <div class="stackhead">${icon('list-tree',17)}<b>模块堆栈</b><div class="grow"></div>${cmd('modules','plus','添加模块')}</div>
   <div class="scroll modList">${['粒子生成','粒子更新','渲染'].map((name,i)=>`<div class="subhead c${i}">${icon('chevron-down',13)}${name}<div class="grow"></div>${cmd('modules:'+i,'plus','添加'+name+'模块')}</div>${[['emitterSpawn','emitterUpdate','particleSpawn'],['particleUpdate'],['render']][i].flatMap(phase=>stackRows(st.p,e,phase)).map(k=>moduleRow(st.p,e,k)).join('')}`).join('')}</div>`}`
}
export function field(e,k){
 if(k==='eventColor')return '<div class="field"><span>子粒子颜色</span><input aria-label="子粒子颜色" data-prop="eventColor" type="color" value="'+e.eventColor+'"></div>'
 if(k==='palette')return `<div class="field"><span>颜色渐变</span><button class="palette" data-act="palette" title="编辑渐变色标" style="background:${grad(e)}"></button></div>`
 if(k.endsWith('Curve')){
   const ck=k.slice(0,-5)
   return `<div class="field"><span>${channels[ck][0]}曲线</span><button data-act="channel:${ck}" aria-label="编辑${channels[ck][0]}曲线" class="mini">${miniCurve(e.curves[ck],channels[ck][1])}</button></div>`
 }
 if(enums[k]){
   const [name,items]=enums[k]
   return `<div class="field"><span>${name}</span>${select(k,items,e[k],name)}</div>`
 }
 const [name,lo,hi,step,unit]=fields[k],v=e[k],dyn=dynamic.includes(k)
 return `<div class="field numberRow"><label for="f-${k}">${name}</label><div class="numeric">
 <input type="range" data-slide="${k}" aria-label="${name}" min="${lo}" max="${hi}" step="${step}" value="${v}" style="--pos:${100*(v-lo)/(hi-lo)}%">
 <label class="num"><input type="number" id="f-${k}" aria-label="${name}数值" data-prop="${k}" min="${lo}" max="${hi}" step="${step}" value="${precision(v)}">${unit&&!dyn?'<small>'+unit+'</small>':''}</label>
 ${dyn?cmd('bind:'+k,'square-function',name+'动态输入','',e.bindings[k]?'fx live':'fx'):''}
 </div></div>`
}
export function inspector(st,ui){
  const e=st.e
  return `<div class="bar"><b>${icon('sliders-horizontal',17)}属性检查器</b><div class="grow"></div>${cmd('search','search','搜索参数')+cmd('allFold','list-filter','折叠或展开属性')}</div>
  <div class="scroll properties">
  <div class="namebox"><span class="symbol" style="color:${dotColor(e)}">${icon(shapeIcon(e),19)}</span><input data-prop="name" aria-label="发射器名称" value="${esc(e.name)}"><span class="smalltag">${esc(e.kind.toUpperCase())}</span></div>
  ${e.modules.map(k=>{
    const [name,ico,props]=groups[k]
    const hidden=ui.fold[k]??!['spawn','shape','size','color'].includes(k)
    const skip=v=>['x','y','z'].includes(v)||['rotation','uvSpin','material'].includes(v)&&e.kind!=='sprite'||v.startsWith('event')&&v!=='event'&&e.event==='none'||v==='model'&&e.kind!=='mesh'||v==='trail'&&e.kind!=='ribbon'||v==='arms'&&e.shape!=='galaxy'||v==='twist'&&!['galaxy','spline'].includes(e.shape)
    return `<details data-group="${k}" ${hidden?'':'open'} class="${has(e,k)?'':'muted'}"><summary>${icon('chevron-right',14)}${icon(ico,15)}<b>${name}</b><span class="grow"></span>${cmd('toggle:'+k,'','切换模块','<i></i>','switch '+(has(e,k)?'on':''))}</summary>
    <div class="settings">${props.filter(v=>!skip(v)).map(v=>field(e,v)).join('')}
    ${k==='spawn'?`<div class="field"><span>预热</span>${cmd('warm','','预热','<i></i>','switch '+(e.prewarm?'on':''))}</div>`:''}
    ${k==='shape'?`<div class="xyz">${['x','y','z'].map(v=>`<label class="num"><b>${v.toUpperCase()}</b><input type="number" data-prop="${v}" value="${e[v]}" min="-6" max="6" step=".1" aria-label="位置 ${v}"></label>`).join('')}</div>`:''}
    ${k==='shape'?cmd('data','file-up','导入点云','导入点云','textlink'):k==='render'?cmd('obj','file-up','导入 OBJ','导入 OBJ','textlink')+cmd('texture','image','导入贴图','导入贴图','textlink'):''}</div></details>`
  }).join('')}
  ${cmd('modules','plus','添加模块','添加模块','outlined addModule')}</div>`
}

