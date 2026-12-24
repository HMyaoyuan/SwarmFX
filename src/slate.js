import {editorURL} from './editor-url.js'
import profile from './editor-profile.json' with {type:'json'}
import {counts} from './links.js'
import {$,$$,cmd,esc,icon} from './ui.js'
import {stages} from './modules.js'
import {computeFor,render} from './shaders.js'
import {evaluateScene} from './pipeline.js'
import {has} from './model.js'
const local=editorURL.host==='127.0.0.1:4838'
const tab=(op,ic,n,on)=>cmd(op,ic,n,n,on?'sel':'')
const mark=b=>b?'check':''
const scaleLabels={enabled:'启用距离与质量剔除',minDistance:'最小可见距离',maxDistance:'最大可见距离',spawnScale:'生成数量倍率',minQuality:'最低采样比例'}
const modes={autoplay:'打开工程时自动播放',resetOnChange:'更改时重置模拟',resimulate:'暂停时在原时间重新模拟',hideDisabled:'隐藏已禁用的模块',axis:'显示坐标轴',counts:'显示粒子槽位',fps:'显示刷新率'}
const defaults={autoplay:true,resetOnChange:false,resimulate:true,hideDisabled:false,axis:true,counts:false,fps:false}
const key='flux-ue-settings'
export function slate(api){
 const {st,ui,run,menu,toast,modal,refresh,renderRight,apply}=api
 let settings={}
 try{settings=JSON.parse(localStorage.getItem(key)||'{}')}catch{}
 for(const [k,v] of Object.entries(defaults))ui[k]=typeof settings?.[k]==='boolean'?settings[k]:v
 Object.assign(ui,{leftTab:'parameters',playing:ui.autoplay,detailMode:'',scaleMode:false,usedOnly:false})
 const live=()=>api.live?.emitters.find(e=>e.id===st.selected)
 const screen=()=>evaluateScene(st.p,ui.time,1/60,api.view.cam).project
 let seen=new Set()
 function sync(){
  document.body.classList.toggle('scalability',!!ui.scaleMode)
  document.body.classList.toggle('noFps',!ui.fps)
  document.body.classList.toggle('noCount',!ui.counts)
  document.body.classList.toggle('noAxis',!ui.axis)
  $('[data-act="scaleMode"]').classList.toggle('blue',!!ui.scaleMode)
  const b=$('[data-act="fxApply"]');b.disabled=!ui.scratch
  tick()
 }
 function tick(){
  for(const el of $$('[data-live-slots]')){
    const e=api.live?.emitters.find(e=>e.id===el.dataset.liveSlots)
    if(e)el.textContent=e._culled?'已剔除':(e._vars['Emitter.NumParticles']?.[0]||0).toLocaleString()
  }
  const distance=$('#viewDistance')
  if(distance)distance.textContent=(live()?._vars?.['Engine.Owner.LODDistance']?.[0]||0).toFixed(2)
  const perf=$('#statsRuntime')
  if(perf){const info=api.view.info();perf.textContent=info.backend+'　'+info.fps+' fps　CPU 提交 '+info.cpuSubmissionMs+' ms'}
 }
 function leftTabs(){
  if(ui.usedOnly){
   seen=new Set(Object.keys(counts(st.p,st.selected)))
  }
  return `<div class="dockTitle leftDock">${profile.panels[1].map(key=>({SystemParameters:['parameters','list-tree','参数'],UserParameters:['user','user','用户参数'],ScratchPadScripts:['modules','file-code','本地模块']})[key]).map(([id,ic,n])=>tab('leftTab:'+id,ic,n,ui.leftTab===id)).join('')}</div>`+
  (ui.leftTab==='parameters'?`<div class="modeStrip">${cmd('paramScope:all','','显示可用属性','激活概览',ui.usedOnly?'':'blue')+cmd('paramScope:used','','仅显示脚本、动态绑定与序列直接引用的参数','激活模块',ui.usedOnly?'blue':'')}</div>`:'')
 }
 function modules(){
  return `<div class="modeStrip">${cmd('fxNew','plus','新建本地模块','新建')+cmd('fxImport','file-up','导入模块','导入')}</div><div class="paramBody scroll">${st.p.library.map(m=>cmd('fxOpen:'+m.id,'file-code',m.name,'<b>'+esc(m.name)+'</b><small>'+esc(stages[m.stage])+'</small>','moduleItem')).join('')||'<p class="note">新建本地模块后，可在多个发射器中添加实例。</p>'}</div>`
 }
 function limits(){
  return Object.entries(scaleLabels).map(([k,n])=>{
    const v=st.e.scalability[k]
    return `<div class="attr"><span>${n}</span><div><input aria-label="${n}" data-attr="scalability:${k}:${st.selected}" ${typeof v==='boolean'?'type="checkbox" '+(v?'checked':''):'type="number" step="any" value="'+v+'"'}></div></div>`
  }).join('')
 }
 function stats(){
   const rows=screen().emitters.map(e=>{
     const instructions=computeFor(e._program)
     return `<tr><td>${cmd('select:'+e.id,'',e.name,esc(e.name))}</td><td>${e.modules.filter(k=>has(e,k)).length}</td><td>${e.scripts.filter(a=>a.enabled).length}</td><td>${new TextEncoder().encode(instructions).length.toLocaleString()} B</td><td data-live-slots="${e.id}">${e._vars['Emitter.NumParticles'][0]}</td><td>${cmd('code:'+e.id,'code-xml','查看生成的 WGSL')}</td></tr>`
   }).join('')
   return `<div class="scroll statsPanel"><div id="statsRuntime">${esc(api.view.info().backend)}</div><table><thead><tr><th>发射器</th><th>启用模块</th><th>脚本实例</th><th>计算着色器源码</th><th>粒子槽位</th><th>代码</th></tr></thead><tbody>${rows}</tbody></table></div>`
 }
 function right(){
   if(ui.scaleMode)return `<div class="dockTitle"><b>${icon('scaling')}可扩展性预览</b><span class="grow"></span>${cmd('scaleMode','x','退出可扩展性模式')}</div><div class="properties scroll"><div class="scaleContext"><div class="stageStrip">预览上下文</div><div class="attr"><span>相机距离</span><div id="viewDistance"></div></div><div class="attr"><span>系统采样比例</span><div><input type="number" data-attr="system:quality" aria-label="系统采样比例" min=".1" max="1" step=".1" value="${st.p.quality}"></div></div>
    <div class="modeStrip">${[.25,.5,.75,1].map((v,i)=>cmd('quality:'+v,'','采样 '+100*v+'%',['低','中','高','极高'][i],v===st.p.quality?'blue':'')).join('')}</div></div>
    <div class="stageStrip">已解析的设置 · 槽位</div>${st.p.emitters.map(e=>`<button class="moduleItem ${e.id===st.selected?'chosen':''}" data-act="select:${e.id}">${esc(e.name)}<small data-live-slots="${e.id}"></small></button>`).join('')}
    <div class="stageStrip">${esc(st.e.name)}</div>${limits()}</div>`
   if(!ui.detailMode)return ''
   const code=ui.detailMode==='code',e=screen().emitters.find(v=>v.id===st.selected)
   return `<div class="dockTitle"><b>${code?'生成的代码':'属性电子表格'}</b><div class="grow"></div>${cmd('details','x','返回细节')}</div><div class="properties scroll">${code?`<div class="modeStrip">${cmd('shader:compute','','计算','计算',ui.renderShader?'':'blue')+cmd('shader:render','','渲染','渲染',ui.renderShader?'blue':'')+cmd('saveShader','file-down','导出 WGSL')}</div><pre class="codeView">${esc(ui.renderShader?render:computeFor(e._program))}</pre>`:`<div class="modeStrip"><input type="number" id="slot" aria-label="粒子索引" value="0" min="0" step="1">${cmd('readSlot','database','读取粒子','读取粒子')}</div><div id="slotData" class="statsPanel">${variableTable(e._vars)}</div>`}</div>`
 }
 function variableTable(values){
   return '<table><tbody>'+Object.entries(values).map(([k,v])=>'<tr><td>'+esc(k)+'</td><td>'+esc([v].flat().map(x=>Number.isFinite(x)?+x.toFixed(4):x).join(', '))+'</td></tr>').join('')+'</tbody></table>'
 }
 function choices(keys){return keys.map(k=>['option:'+k,mark(ui[k]),modes[k]])}
 function menuItems(k,rows){
    if(k==='win')return [['leftTab:parameters','list-tree','参数'],['leftTab:user','user','用户参数'],['leftTab:modules','file-code','本地模块'],['details','pen-line','细节'],...rows.slice(0,-1),['tab:stats','table-2','脚本统计数据'],['code','code-xml','生成的代码'],['baker','film','烘焙器'],['sheet','database','属性电子表格'],['scaleMode','scaling','可扩展性'],'-',rows.at(-1)]
    if(k==='sim')return [...rows,'-',...choices(['autoplay','resetOnChange','resimulate'])]
    if(k==='show')return [...rows,...choices(['axis','fps','counts'])]
    if(k==='debug')return [...rows,['sheet','table-2','属性电子表格'],['code','code-xml','生成的代码']]
    if(k==='tools'&&local)return [...rows,['nativeMenu','monitor','本机 Unreal Editor 5.8']]
    return rows
 }
 function baker(){
    modal('烘焙器 · 纹理图集',`<div class="row"><label>列数<input name="x" value="4" type="number" min="1" max="16" required></label><label>行数<input name="y" value="4" type="number" min="1" max="16" required></label><label>单帧宽度<input name="w" value="256" type="number" min="32" max="1024" required></label></div><div class="row"><label>开始时间<input name="a" value="0" type="number" min="0" step="any" required></label><label>结束时间<input name="b" value="${st.p.duration}" type="number" step="any" required></label></div><p>按视口比例等间隔采样，逐行写入 PNG。结束帧不重复。</p>`,d=>{
      const {x,y,w,a,b}=Object.fromEntries(Object.entries(d).map(([k,v])=>[k,+v]))
      if(!(b>a&&b<=st.p.duration))throw Error('请检查时间范围')
      const out=document.createElement('canvas'),h=api.view.snapshot(w).height
      if(x*w>8192||y*h>8192||x*y*w*h>16777216)throw Error('图集过大，请降低分辨率或帧数')
      out.width=x*w;out.height=y*h
      const ctx=out.getContext('2d'),time=ui.time,playing=ui.playing,age=ui._tick,anchor=ui._anchor,prev=ui._prevTime,elapsed=ui._elapsed
      try{
       for(let i=0;i<x*y;i++){
         const t=a+(b-a)*i/(x*y)
         api.seek(t);ui._prevTime=t;ui._elapsed=0;ui._anchor=st.p.sequence.start;ui._tick=Math.max(0,t-st.p.sequence.start)*st.p.sequence.speed
         ctx.drawImage(api.view.snapshot(w),i%x*w,Math.floor(i/x)*h)
       }
      }finally{api.seek(time);ui._tick=age;ui._anchor=anchor;ui._prevTime=prev;ui._elapsed=0;api.play(playing);api.view.draw(0,true);ui._elapsed=elapsed}
      out.toBlob(blob=>blob?api.download(st.p.name+'_Flipbook.png',blob):toast('PNG 写入失败'))
    },'烘焙 PNG')
 }
 const request=async(path,body)=>{
   if(!local)throw Error('请在本机工作台运行')
   const res=await fetch(path,body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})
   const data=await res.json();if(!res.ok)throw Error(data.error);return data
 }
 async function native(action,extra=[]){
   if(action==='status')return request('/api/status')
   if(!['asset','sequence','convert'].includes(action))throw Error('未知原生指令')
   const {id}=action==='convert'?await request('/api/convert',{...st.p,nativeModules:extra}):await request('/api/open',{open:action})
   for(let n=0;n<180;n++){
    await new Promise(r=>setTimeout(r,500))
    const result=await request('/api/job/'+id)
    if(!result.pending){if(!result.ok)throw Error(result.error||'UE 未能打开资产');return result}
   }
   throw Error('任务仍在队列中，请检查 UE 日志。任务 '+id)
 }
 async function nativeSearch(q=''){
   const data=await request('/api/inventory')
   if(!data)throw Error('没有找到本机审计索引')
   return data.rows.filter(r=>JSON.stringify(r).toLowerCase().includes(String(q).toLowerCase())).slice(0,35)
 }
 function handle(op,k,x,anchor){
   if(['pick','scene','inspectEmitter','props','select','system','go','showScratch','fxOpen','fxCreate','attach','make','demo'].includes(op))ui.detailMode=''
   if(['scene','inspectEmitter','go','props','demo','fxCreate','fxOpen','showScratch'].includes(op)&&ui.scaleMode){ui.scaleMode=false;refresh()}
   if(['scene','go','inspectEmitter','props','select','make','dup','demo','attach','details','fxApply','mount','resetLayout'].includes(op))ui.focusOnly=false
   if(op==='resetLayout'){ui.leftTab='parameters';ui.scaleMode=false;ui.detailMode='';delete document.body.dataset.lod;return false}
   switch(op){
    case 'leftTab':ui.library=false;ui.leftTab=k;ui.scaleMode=false;api.mobile('layers');refresh();break
    case 'paramScope':ui.usedOnly=k==='used';api.workbench.left();break
    case 'collapseHeaders':for(const d of $$('.properties details')){d.open=false;ui.fold[d.dataset.group]=true}break
    case 'hideDisabled':run('option:hideDisabled');break
    case 'enableEmitter':case 'disableEmitter':apply([{op:'set',id:st.selected,values:{enabled:op==='enableEmitter'}}],'切换发射器启用状态');break
    case 'findStack':run('details');$('#stackFind')?.focus();$('#stackFind')?.select();break
    case 'overviewLOD':document.body.dataset.lod=k;break
    case 'wbSettings':menu([['system','settings','系统设置'],['scene','boxes','预览场景设置'],['tab:seq','film','Sequencer'],['tab:nodes','workflow','动态输入节点图'],['collapseHeaders','list','折叠至标题'],...choices(['hideDisabled']),['resetLayout','scan','重置布局']]);break
    case 'option':
     if(!Object.hasOwn(defaults,k))break
     ui[k]=!ui[k]
     try{localStorage.setItem(key,JSON.stringify(Object.fromEntries(Object.keys(defaults).map(k=>[k,ui[k]]))))}catch{}
     refresh();break
    case 'scaleMode':ui.scaleMode=!ui.scaleMode;ui.detailMode='';ui.scratch=false;api.mobile(ui.scaleMode?'props':'overview');refresh();break
    case 'quality':apply([{op:'system',values:{quality:+k}}],'调整预览质量');break
    case 'details':case 'code':case 'sheet':
     if(op==='code'&&k)run('select:'+k)
     ui.scaleMode=false;ui.detailMode=op==='details'?'':op;api.mobile('props');refresh();break
    case 'shader':ui.renderShader=k==='render';renderRight();break
    case 'saveShader':api.download((ui.renderShader?'render':'compute')+'.wgsl',new Blob([$('.codeView').textContent],{type:'text/plain'}));break
    case 'readSlot':{
     const dest=$('#slotData')
     api.view.inspect({index:+$('#slot').value}).then(r=>{dest.innerHTML=variableTable({...live()?._vars,...r.attributes})}).catch(e=>toast(e.message));break
    }
    case 'baker':baker();break
    case 'nativeMenu':menu([['ueOpen','monitor','打开 UE 5.8 编辑器'],['ue:convert','file-up','从当前工程生成新资产'],['ue:asset','atom','切换到 Niagara 系统'],['ue:sequence','film','切换到 Level Sequence'],['nativeIndex','list','UE 5.9 对照清单与 5.8 模块索引']]);break
    case 'ueOpen':case 'nativeIndex':if(local)window.open(op==='ueOpen'?'/ue':'/inventory',op==='ueOpen'?'FluxEditor':'FluxInventory');break
    case 'ue':toast('正在请求本机编辑器…');native(k).then(r=>{
     if(k==='convert')modal('本机转换报告',`<p>${esc(r.asset)}</p><p>${esc(r.sequence||'未生成序列')}</p><p>${r.mapped.length} 个模块实例。自定义代码、曲线、材质和场景轨道需要在原生编辑器中核对。</p><pre class="codeView">${esc(r.notes.join('\n'))}</pre>`)
     else toast('已切换原生资产')
    }).catch(e=>toast(e.message));break
    default:return false
   }
   return true
 }
 return {sync,handle,right,limits,stats,menuItems,leftTabs,modules,tick,referenced:k=>seen.has(k),native:local?native:null,nativeSearch}
}
