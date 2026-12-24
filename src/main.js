import {retainSpriteMaps,setSpriteMap} from './gpu.js'
import {loadAsset} from './content.js'
import {isLibraryTexture} from './vfx-media.js'
import {chooseIcons,initIcons} from './local-icons.js'
import {editorURL} from './editor-url.js'
import {docking} from './docking.js'
import {getChannel} from './user-schema.js'
import {invalidatePrograms} from './pipeline.js'
import profile from './editor-profile.json' with {type:'json'}
import {clone,clamp,curveAt,expression,graphFn,ops,sources,gradient,rgbHex} from './math.js'
import {preset,emitter,validate,fields,groups,has,stage,assets,channels,dynamic,uid,enums} from './model.js'
import {Studio} from './actions.js'
import {layout,$,$$,esc,icon,cmd,options,grad,outliner,inspector,precision} from './ui.js'
import {editors} from './editors.js'
import {viewport} from './view.js'
import {registerAutomation} from './automation.js'
import {localFiles,archiveDraft} from './local-files.js'
import {layeredExample} from './layer-example.js'
import {impactExample} from './impact-example.js'
import {auroraExample,curveExample,sequenceExample,productionExample} from './example.js'
import {desk} from './desk.js'
import {slate} from './slate.js'
import {workbench} from './workbench.js'
import {dialogs} from './dialogs.js'
const startDefault=editorURL.searchParams.get('new')==='default'&&!editorURL.searchParams.has('group')
if(startDefault){
 editorURL.searchParams.delete('new')
 try{window.history.replaceState(window.history.state,'',editorURL.href)}catch{}
}
const sampleName=editorURL.searchParams.get('example')
const examples={
 curves:()=>curveExample(false),shared:()=>curveExample(true),
 production:productionExample,details:productionExample,docking:productionExample,
 impact:impactExample,layered:()=>layeredExample(false),stack:()=>layeredExample(true),aurora:auroraExample
}
const example=Object.hasOwn(examples,sampleName)?examples[sampleName]:null
const localKey=sampleName==='production'?'flux-production-v1':example?'flux-niagara-'+sampleName+'-v1':'flux-studio-v1'
function restore(){
 try{return validate(JSON.parse(localStorage.getItem(localKey)))}catch{return example?example():preset()}
}
const st=new Studio(restore())
const ui={tab:'timeline',inspection:'emitter',focusOnly:true,channel:'size',list:['size','alpha','speed'],visible:['size','alpha','speed'],point:null,yMin:0,yMax:1,graphTarget:'size',library:false,fold:{},solo:null,time:0,playing:true,grid:false,orbit:false,speed:1,raised:false}
$('#app').innerHTML=layout()
initIcons()
const popup=$('#popup'),dialog=$('#dialog')
let toastTimer,saveTimer,previewBefore,anchor,clipboardCurve
function toast(msg){
 const t=$('#toast');t.textContent=msg;t.classList.add('shown');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('shown'),3200)
}
let draftWrite=0
async function save(){
 clearTimeout(saveTimer);saveTimer=null
 const draft=previewBefore?.p||st.p,write=++draftWrite
 try{
  try{localStorage.setItem(localKey,JSON.stringify(draft))}
  catch{
   await archiveDraft(localKey,draft)
   // A smaller replacement may already have been saved while IndexedDB was busy.
   if(write!==draftWrite)return
   localStorage.setItem(localKey,'large-draft')
  }
  api.files.draft('')
 }catch{
  if(write!==draftWrite)return
  api.files.draft('浏览器草稿空间不足，请保存到本机文件')
  toast('浏览器存储不可用，请保存到本机文件')
 }
}
function scheduleSave(){
 if(api.dock?.linked)return
 api.files?.changed();clearTimeout(saveTimer);saveTimer=setTimeout(save,280)
}
function download(name,data){
  const a=document.createElement('a');a.href=URL.createObjectURL(data instanceof Blob?data:new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download=name.replace(/[<>:"/\\|?*]/g,'-');a.click();setTimeout(()=>URL.revokeObjectURL(a.href),9000)
}
function upload(accept,fn){
 const input=$('#open');input.value='';input.accept=accept
 input.onchange=async()=>{try{const f=input.files[0];if(!f)return;if(f.size>16*1024*1024)throw Error('文件最大 16 MB');await fn(await f.text(),f)}catch(e){toast(e.message)}}
 input.click()
}
function drag(move,stop=()=>{}){
  const update=e=>{try{move(e)}catch(err){toast(err.message)}}
  function end(e){
    window.removeEventListener('pointermove',update);window.removeEventListener('pointerup',end);window.removeEventListener('pointercancel',end)
    document.body.style.userSelect=''
    try{stop(e)}catch(err){toast(err.message);if(previewBefore){st.p=previewBefore.p;previewBefore=null}refresh()}
  }
  document.body.style.userSelect='none';window.addEventListener('pointermove',update);window.addEventListener('pointerup',end);window.addEventListener('pointercancel',end)
}
function preview(fn){
  if(!previewBefore){previewBefore=st.snapshot();st.p=clone(st.p)}
  fn(st.e);invalidatePrograms(st.p);st.rev++;view.invalidate()
}
function endPreview(label){
 if(!previewBefore)return
 const old=previewBefore;previewBefore=null
 try{st.commit(st.p,st.selected,label,old);changed()}catch(e){st.p=old.p;refresh();throw e}
}
function changed(){
  if(ui.bypass){ui.bypass=null;view.invalidate()}
  if(!document.body.classList.contains('inWorld')&&ui.resetOnChange&&(ui.playing||!ui.resimulate)){ui.time=0;ui._anchor=ui._tick=0}
  if(ui.solo&&!st.p.emitters.some(e=>e.id===ui.solo))ui.solo=null
  ui.time=clamp(ui.time,0,st.p.duration-.0001)
  scheduleSave()
  refresh()
}
function apply(actions,label,rev){
 if(previewBefore)endPreview('调整参数')
 const result=st.apply(actions,label,rev)
 changed();return result
}
function history(forward){
 if(st.history(forward)){changed();toast(st.log[0].label)}
}
function controls(){
 const toggle=(op,on)=>document.querySelector('[data-act="'+op+'"]')?.classList.toggle('active',on)
 $('[data-act=play]').innerHTML=icon(ui.playing?'pause':'play')
 $('[data-act=play]').setAttribute('aria-label',ui.playing?'暂停':'播放')
 $('[data-act=undo]').disabled=!st.past.length;$('[data-act=redo]').disabled=!st.future.length
 toggle('loop',st.p.loop);toggle('rotate',ui.orbit);toggle('grid',ui.grid)
 $('#projection').textContent=view.cam.perspective?'透视':'正交'
 $('#notice').textContent=ui.bypass?'B · 旁路 '+ui.bypass+'　Esc 恢复':ui.solo?'独显 · '+st.p.emitters.find(e=>e.id===ui.solo)?.name:''
 timeDisplay()
}
function timeDisplay(){
 wb?.layerFrame?.()
 const value=ui.time.toFixed(2)
 if($('#time').dataset.t!==value||$('#time').dataset.d!==String(st.p.duration)) {
   $('#time').dataset.t=value;$('#time').dataset.d=st.p.duration
   $('#time').innerHTML='<b>'+value+'</b> / '+st.p.duration.toFixed(2)+' s'
 }
 if($('#needle')){
   $('#needle').style.left=100*ui.time/st.p.duration+'%'
   $('#needle').dataset.current=value
 }
}
function seek(t){ui.time=clamp(+t,0,st.p.duration-.0001);ui.playing=false;view.invalidate();controls();if(api.desk?.mode()==='level')api.dock?.session.transport(ui.time,false)}
function play(on){
 if(on&&ui.time>=st.p.duration-.001)ui.time=0
 ui.playing=on;controls();if(api.desk?.mode()==='level')api.dock?.session.transport(ui.time,on)
}
function mobile(item){
 document.body.dataset.show=item
 $$('#mobile button').forEach(b=>b.classList.toggle('active',b.dataset.act===item))
 if(innerWidth<=840&&item==='editors')setBottom(innerHeight*.54)
 if(innerWidth<=840&&item==='viewport')document.documentElement.style.removeProperty('--bottom')
}
function renderLeft(){
 wb.left()
}
function renderRight(reset=false){
 const scroll=reset?0:$('.properties')?.scrollTop||0
 $('#right').innerHTML=api.slate?.right()||wb.inspect();wb.filters();$('.properties').scrollTop=scroll
 $$('.properties details').forEach(d=>d.addEventListener('toggle',()=>{if(d.isConnected)ui.fold[d.dataset.group]=!d.open}))
}
let spriteAssets=new Set()
function refresh(){
 const active=new Set(st.p.emitters.filter(e=>e.material==='texture'&&e.spriteAsset).map(e=>e.spriteAsset))
 retainSpriteMaps(active)
 for(const a of st.p.production.assets)if(active.has(a.id)&&!spriteAssets.has(a.id)&&isLibraryTexture(a)){
  loadAsset(a).then(({texture})=>{
   if(spriteAssets.has(a.id)){setSpriteMap(a,texture);view.invalidate()}
  }).catch(err=>{spriteAssets.delete(a.id);toast('已使用低分辨率备用图 · '+err.message)})
 }
 spriteAssets=active
 $('#projectTitle').textContent=st.p.name
 document.title=st.p.name+' · SwarmFX'
 $('#footInfo').textContent=st.p.emitters.filter(e=>e.enabled).length+' / '+st.p.emitters.length+' 个发射器 · '+Math.round(st.p.quality*100)+'% 采样'
 renderLeft();renderRight();ed.bottom();controls();api.slate?.sync();api.desk?.sync();view.invalidate()
}
function menu(items,el=anchor){
 popup.innerHTML=items.filter(Boolean).map(a=>a==='-'?'<hr>':typeof a==='string'?'<small>'+esc(a)+'</small>':cmd(a[0],a[1],a[2],esc(a[2]),a[3]||'')).join('')
 popup.hidden=false
 const r=el?.getBoundingClientRect?.()||{bottom:50,left:innerWidth/2,top:60}
 popup.style.left=clamp(r.left,6,innerWidth-popup.offsetWidth-6)+'px'
 popup.style.top=clamp(r.bottom+5+popup.offsetHeight>innerHeight?r.top-popup.offsetHeight-5:r.bottom+5,6,innerHeight-popup.offsetHeight-6)+'px'
}
function closeMenu(){popup.hidden=true}
function setBottom(size){document.documentElement.style.setProperty('--bottom',clamp(size,145,Math.max(160,$('main').clientHeight-155))+'px')}
function setProp(k,v){
 const e=st.e
 if(k==='speedFactor'){ui.speed=+v;return}
 if(k==='graphTarget'){ui.graphTarget=v;ed.bottom();return}
 if(k==='curveType'){ed.setCurve({type:v,points:getChannel(st.p,st.e,ui.channel).points.map(p=>p.slice(0,4))});return}
 if(k==='shape'&&v==='data'&&!e.data){renderRight();run('data');return}
 if(k==='material'&&v==='texture'&&!e.texture){renderRight();run('texture');return}
 if(k==='model'&&v==='custom'&&!e.mesh){renderRight();run('obj');return}
 if(!Object.hasOwn(e,k))return
 const val=fields[k]?Number(v):v
 apply([{op:'set',values:{[k]:val}}],'更改'+(fields[k]?.[0]||enums[k]?.[0]||'名称'))
}
function showGroup(k){
 mobile('props');ui.fold[k]=false;renderRight()
 const detail=$('[data-group="'+k+'"]')
 if(detail){detail.scrollIntoView({block:'nearest'});detail.animate([{background:'#8f70ef33'},{background:'transparent'}],{duration:650})}
}
function showChannel(k){
 document.body.classList.remove('hide-bottom')
 ui.channel=k;ui.tab='curves';ui.point=null
 if(!ui.list.includes(k))ui.list.push(k)
 if(!ui.visible.includes(k))ui.visible.push(k)
 if(innerWidth<=840)mobile('editors')
 ed.fit()
}
function resetProjectView(){
 previewBefore=null
 wb.reset()
 Object.assign(ui,{_anchor:0,_tick:0,solo:null,bypass:null,time:0,library:false,point:null,fold:{},playing:ui.autoplay!==false,
  channel:'size',list:['size','alpha','speed'],visible:['size','alpha','speed'],graphTarget:'size',initialGroup:null})
 if($('.properties'))$('.properties').scrollTop=0
 api.desk.resetProject();view.reset();mobile('viewport')
}
function newProject(p,fromFile=false){
 const project=validate(p)
 if(!fromFile)api.files.disconnect()
 st.p=project;st.selected=project.emitters[0].id;st.past=[];st.future=[];st.log=[]
 resetProjectView()
 st.record('打开工程','open');changed();ed.fit()
}
function projectDialog(restore=false){
 const file=api.files.status()
 if(file.dirty)throw Error('请先保存当前工程，或另存为副本后再切换')
 const title=restore?'切换到上个草稿':'新建默认工程'
 const fields=restore?'':`<label>工程名称<input name="name" value="未命名工程" maxlength="60" required autofocus></label>
  <p>包含一个基础发射器、特效预览关卡、灯光、相机和两份材质。</p>`
 const note=file.name?'将断开「'+esc(file.name)+'」，原文件保持不变。':'可通过「文件 → 切换到上个草稿」找回当前工程。仅保留一份。'
 modal(title,fields+'<p class="note">'+note+'</p>',async ({name})=>{
  await api.files.switchDraft({name,restore})
  toast(api.files.status().temporaryBackup?'上个草稿仅在本页保留，刷新前请另存':'已打开「'+st.p.name+'」 · Ctrl+S 保存到本机')
 },restore?'切换':'创建')
 dialog.querySelector('input[name=name]')?.select()
}
function handle(action){
 const [op,k,x]=action.split(':'),e=st.e
 if(op==='tab')document.body.classList.remove('hide-bottom')
 if(op==='leftTab')document.body.classList.remove('hide-left')
 if(op==='details'||op==='scene')document.body.classList.remove('hide-right')
 if(op==='previewPane'){document.body.classList.remove('hide-preview');return}
 if(op==='dock'){api.dock.menu(anchor,k);return}
  if(ed.curveAction(op,k,anchor)||api.desk?.handle(op,k,x,anchor)||api.slate.handle(op,k,x,anchor)||wb.handle(op,k,x,anchor))return
 const module=(key,params)=>apply([{op:'module',key,...params}],'编辑'+groups[key][0])
 switch(op){
 case 'undo':history(false);break
 case 'redo':history(true);break
 case 'demo':newProject(sequenceExample());ui.tab='seq';ed.bottom();break
 case 'newDefaultProject':case 'previousDraft':projectDialog(op==='previousDraft');break
 case 'file':menu([...api.files.menuItems(),['wdPack','package','导出含资源的工程包'],'-',['system','settings-2','工程设置'],['library','library','预设库'],['demo','film','打开模块与序列示例'],['history','history','操作历史'],['help','circle-help','使用指南']]);break
 case 'localIcons':chooseIcons(k==='reset',toast);break
 case 'localFiles':menu([...api.files.menuItems(),['api','braces','自动化接口与本机工具']]);break
 case 'export':menu([['download','file-json','工程文件 · JSON'],['emExport:'+e.id,'box','当前发射器'],['shot','camera','保存画面 · PNG'],['video','film','录制一个周期'],['api','braces','自动化接口']]);break
 case 'save':case 'saveAs':case 'fileDetach':case 'fileReload':case 'reconnect':case 'importCopy':case 'download':case 'openProject':api.files.action(op);break
 case 'emExport':{const obj=st.p.emitters.find(v=>v.id===k);download(obj.name+'.emitter.json',{version:1,type:'emitter',emitter:obj,library:st.p.library.filter(m=>obj.scripts.some(s=>s.script===m.id)),user:st.p.user});break}
 case 'importEmitter':upload('.json',str=>{const pkg=JSON.parse(str),v=pkg.emitter;if(!v)throw Error('请选择发射器文件');v.id=uid();const p=clone(st.p);p.user={...pkg.user,...p.user}
    for(const m of pkg.library||[]){const id=uid();for(const a of v.scripts||[])if(a.script===m.id)a.script=id;p.library.push({...m,id})}
    delete v.editorPos;p.emitters.push(v);st.commit(p,v.id,'导入发射器');ui.library=false;changed()});break
 case 'layers':case 'library':ui.library=op==='library';mobile('layers');renderLeft();renderRight();break
 case 'props':mobile('props');renderRight();break
 case 'editors':case 'viewport':mobile(op);renderRight();break
 case 'preset':if(k==='basic')projectDialog();else newProject({...preset(k),production:st.p.production});break
 case 'select':if(st.selected!==k)st.rev++;st.selected=k;api.dock?.session.selectEmitter(k);ui.point=null;refresh();if(innerWidth<=840)mobile('props');break
 case 'eye':apply([{op:'set',id:k,values:{enabled:!st.p.emitters.find(v=>v.id===k).enabled}}],'切换发射器可见性');break
 case 'makeEvent':{
   ui.inspection='emitter';ui.focusOnly=false
   apply([{op:'eventHandler',create:true,source:k,event:x}],'添加事件接收发射器');mobile('props');break
 }
 case 'unbindEvent':apply([{op:'eventHandler',id:k,remove:true}],'解除事件绑定');break
 case 'emMenu':menu([...(st.p.emitters.find(v=>v.id===k)?.receiver?[]:[['makeEvent:'+k+':death','plus','添加子发射器 · Death'],['makeEvent:'+k+':hit','plus','添加子发射器 · Collision'],'-']),['rename:'+k,'pen-line','重命名'],['dup:'+k,'copy','复制发射器'],['solo:'+k,'headphones',ui.solo===k?'关闭独显':'单独预览'],['emExport:'+k,'file-down','导出发射器'],'-',['del:'+k,'trash-2','删除发射器','danger']]);break
 case 'dup':apply([{op:'duplicate',id:k}],'复制发射器');break
 case 'del':apply([{op:'remove',id:k}],'删除发射器');break
 case 'solo':ui.solo=ui.solo===k?null:k;view.invalidate();controls();break
 case 'add':menu([['make:basic','sparkles','基础发射器'],['make:galaxy','orbit','星系粒子'],['make:orb','globe','能量粒子'],['make:ribbons','spline','拖尾粒子'],['make:shards','box','网格粒子'],['make:smoke','cloud','流体烟雾'],['make:fire','flame','碰撞火花'],'-',['importEmitter','file-up','导入发射器…']]);break
 case 'make':{
    const v=preset(k).emitters[0];v.id=uid();v.end=st.p.duration;v.seed+=st.p.emitters.length*117;v.name+=' '+(st.p.emitters.length+1)
    const p=clone(st.p);p.emitters.push(v);st.commit(p,v.id,'新增发射器');ui.library=false;changed();break
 }
 case 'toggle':module(k,{enabled:!has(e,k)});break
 case 'go':showGroup(k);break
 case 'warm':apply([{op:'set',values:{prewarm:!e.prewarm}}],'发射器预热');break
 case 'modMenu':menu([['toggle:'+k,'check',has(e,k)?'禁用模块':'启用模块'],['up:'+k,'chevron-up','向上移动'],['down:'+k,'chevron-down','向下移动'],['modDel:'+k,'trash-2','移除模块','danger']]);break
 case 'up':case 'down':wb.handle(op==='up'?'rowUp':'rowDown',k);break
 case 'modDel':module(k,{remove:true});break
 case 'modules':menu([...Object.keys(groups).filter(m=>k==null||stage(m)===+k).map(m=>['attach:'+m,has(e,m)?'check':groups[m][1],groups[m][0]]),'-',['plugins','blocks','自定义函数插件']]);break
 case 'attach':module(k,{enabled:true});showGroup(k);break
 case 'allFold':{let flag=!!$('details[open]');for(const key of e.modules)ui.fold[key]=flag;renderRight();break}
 case 'channel':showChannel(k);break
 case 'channelMenu':menu(Object.entries(channels).map(([key,[n]])=>['channel:'+key,ui.list.includes(key)?'check':'plus',n]));break
 case 'track':if(ui.visible.includes(k)){if(ui.visible.length===1){toast('至少显示一条曲线');break}ui.visible=ui.visible.filter(v=>v!==k);if(k===ui.channel){ui.channel=ui.visible[0];ui.point=null}}else ui.visible.push(k);ed.bottom();break
 case 'tab':ui.tab=k;ed.bottom();break
 case 'fit':ed.fit();break
 case 'raise':ui.raised=!ui.raised;if(ui.raised)setBottom($('main').clientHeight*.58);else document.documentElement.style.removeProperty('--bottom');ed.bottom();break
 case 'keyPlus':ed.addKey(ui.time/st.p.duration);break
 case 'keyRemove':ed.delKey();break
 case 'copyCurve':clipboardCurve=clone(getChannel(st.p,e,ui.channel));closeMenu();toast('已复制曲线');break
 case 'pasteCurve':if(!clipboardCurve)throw Error('请先复制一条曲线');ed.setCurve(clipboardCurve);closeMenu();ed.fit();break
 case 'bindGraph':apply([{op:'bind',key:ui.graphTarget,value:e.bindings[ui.graphTarget]?.mode==='graph'?null:{mode:'graph'}}],'切换节点输出绑定');break
 case 'deleteNode':ed.graphEdit(g=>{if(g.nodes.length===1)throw Error('请保留一个节点');g.nodes=g.nodes.filter(n=>n.id!==+k);if(g.out===+k)g.out=g.nodes.at(-1).id;for(const n of g.nodes)n.args=n.args.map(a=>a?.link===+k?0:a)});break
 case 'pickOutput':ed.graphEdit(g=>g.out=+k);break
 case 'cut':ed.connect(null,k+':'+x);break
 case 'loop':apply([{op:'system',values:{loop:!st.p.loop}}],'循环播放');break
 case 'restart':ui._tick=0;ui._anchor=0;ui.time=0;view.invalidate();controls();if(api.desk?.mode()==='level')api.dock?.session.transport(0,ui.playing);break
 case 'play':play(!ui.playing);break
 case 'end':seek(st.p.duration);break
 case 'back':case 'next':seek(ui.time+(op==='back'?-1:1)/st.p.sequence.fps);break
 case 'projection':menu([['camera:perspective','box','透视'],['camera:ortho','square','正交'],['camera:front','frame','正视图'],['camera:top','layers','顶视图'],['camera:side','panel-left','侧视图']]);break
 case 'camera':view.reset();view.cam.perspective=k==='perspective';if(!['ortho','perspective'].includes(k))Object.assign(view.cam,{yaw:k==='side'?Math.PI/2:0,pitch:k==='top'?Math.PI/2:0,roll:0});controls();break
 case 'rotate':ui.orbit=!ui.orbit;controls();break
 case 'grid':ui.grid=!ui.grid;controls();break
 case 'reset':view.reset();controls();break
 case 'maximize':document.body.classList.toggle('maximized');$('[data-act=maximize]').innerHTML=icon(document.body.classList.contains('maximized')?'minimize':'maximize');break
 case 'shot':view.snapshot().toBlob(b=>download(st.p.name+'.png',b));break
 case 'video':view.recordVideo();break
 case 'close':dialog.close();break
 default:forms.show(op,k,x)
 }}
function run(a,el){if(el)anchor=el;try{handle(a)}catch(e){toast(e.message);if(dialog.open&&$('.error'))$('.error').textContent=e.message}}
function modal(title,html,ok,confirmLabel='确定'){
 closeMenu()
 dialog.innerHTML=`<form><div class="dialogHead"><b>${esc(title)}</b>${cmd('close','x','关闭')}</div><div class="dialogContent">${html}<div class="error"></div></div>${ok?`<div class="buttons">${cmd('close','','取消','取消')}<button class="primary" type="submit">${esc(confirmLabel)}</button></div>`:''}</form>`
 const form=dialog.querySelector('form')
 dialog.oncancel=ev=>{if(form.inert)ev.preventDefault()}
 form.onsubmit=async ev=>{
  ev.preventDefault()
  if(form.inert)return
  try{
   const result=ok?.(Object.fromEntries(new FormData(form)))
   if(result?.then)form.inert=true
   if(await result!==false&&form.isConnected)dialog.close()
  }catch(e){form.querySelector('.error').textContent=e.message}
  finally{form.inert=false}
 }
 if(!dialog.open)dialog.showModal()
}
const api={st,ui,toast,apply,drag,run,preview,endPreview,controls,timeDisplay,seek,play,history,download,upload,refresh,mobile,modal,menu,renderLeft,renderRight,changed,showChannel}
const ed=api.ed=editors(api),view=api.view=viewport(api),forms=dialogs(api)
if(['stack','layered'].includes(sampleName)&&st.e.scripts.some(a=>a.id==='grain')){
 ui.time=Math.min(108/st.p.sequence.fps,st.p.duration-.0001)
 ui.playing=false;ui.initialGroup='script-grain';ui.leftTab='user'
 for(const key of ['Energy','Pulse'])ui.fold['value_'+key]=false
}
if(sampleName==='aurora'&&st.e.id==='glow'){
 ui.initialGroup='initialize'
 Object.assign(view.cam,{pitch:.09,yaw:.08,zoom:1.28})
}
const wb=api.workbench=workbench(api);wb.mount()
api.slate=slate(api)
if(sampleName==='shared'){
 ui.leftTab='user'
 for(const [name,type] of Object.entries(st.p.userTypes))if(type==='Curve')ui.fold['value_'+name]=false
}
api.newProject=newProject
api.files=localFiles(api,localKey,()=>!!previewBefore||dialog.open||!!document.activeElement?.matches('input:focus:not([type=checkbox]):not([type=range]),textarea:focus,[contenteditable=true]:focus'))
api.desk=desk(api)
document.addEventListener('click',ev=>{
 const btn=ev.target.closest('[data-act]')
 if(!ev.target.closest('#popup')||btn)closeMenu()
 if(!btn)return
 ev.stopPropagation()
 if(btn.closest('summary'))ev.preventDefault()
 run(btn.dataset.act,btn)
})
document.addEventListener('change',ev=>{
 const t=ev.target
 try{if(t.dataset.prop)setProp(t.dataset.prop,t.value);if(t.dataset.slide)endPreview('拖动'+fields[t.dataset.slide][0])}
 catch(e){toast(e.message);refresh()}
})
document.addEventListener('input',ev=>{
 const t=ev.target,k=t.dataset.slide;if(!k)return
 t.style.setProperty('--pos',(t.value-t.min)/(t.max-t.min)*100+'%')
 $('#f-'+k).value=t.value;preview(e=>e[k]=Number(t.value))
})
document.addEventListener('keydown',ev=>{
 const key=ev.key.toLowerCase(),ctrl=ev.ctrlKey||ev.metaKey
 if(dialog.open)return
 if(ctrl&&key==='s'){ev.preventDefault();if(!ev.repeat){if(ev.target.matches('input,textarea'))ev.target.blur();run(ev.shiftKey?'saveAs':'save')}return}
 if(ctrl&&key===' '){ev.preventDefault();if(!ev.repeat)run('wdDrawer:content');return}
 if(key==='escape'&&ui.bypass){ev.preventDefault();run('insRestore');return}
 if(api.desk.keydown(ev))return
 if(key==='escape'){closeMenu();if(document.body.classList.contains('boardFull')){document.body.classList.remove('boardFull');return}if(document.body.classList.contains('maximized'))run('maximize');else{mobile('viewport');renderRight()}return}
 if(ev.target.matches('input,textarea,select,[contenteditable]')){if(key==='enter'&&ev.target.tagName==='INPUT'&&ev.target.id!=='console')ev.target.blur();return}
 if(ui.tab==='curves'&&!ctrl&&!ev.altKey&&(/^[0-6]$/.test(key)||key==='enter')){
  ev.preventDefault();if(!ev.repeat)run(key==='enter'?'keyPlus':'setKeyMode:'+['smart','auto','user','break','linear','step','flatten'][+key]);return
 }
 const chord=(ctrl?'ctrl+':'')+(ev.shiftKey?'shift+':'')+key
 const mapped={ResetSimulation:'restart',OpenAddEmitterMenu:'add',CollapseStackToHeaders:'collapseHeaders',IsolateSelectedEmitters:'solo:'+st.selected,EnableSelectedEmitters:'enableEmitter',DisableSelectedEmitters:'disableEmitter',HideDisabledModules:'hideDisabled',FindInCurrentView:'findStack',ZoomToFit:'fitSelection',ZoomToFitAll:'fitBoard'}
 const op=mapped[profile.shortcuts[chord]]||(ctrl?({s:'save',z:ev.shiftKey?'redo':'undo',y:'redo',o:'collapseHeaders',m:'hideDisabled',f:'findStack',d:'dup:'+st.selected,'1':'overviewLOD:1','2':'overviewLOD:2','3':'overviewLOD:3'})[key]:({' ':'restart',e:'add',s:'solo:'+st.selected,d:ev.shiftKey?'enableEmitter':'disableEmitter',arrowleft:'back',arrowright:'next',home:'restart',end:'end',f:'fitSelection',g:'grid',m:'maximize',delete:ui.tab==='curves'?'keyRemove':'',a:'fitBoard'})[key])
 if(op&&!ev.altKey){ev.preventDefault();if(!ev.repeat||op==='next'||op==='back')run(op)}
})
let moving=null
$('#left').addEventListener('dragstart',ev=>{const t=ev.target.closest('[draggable]');if(t){moving={...t.dataset};ev.dataTransfer.setData('text/plain',moving.mod||moving.em)}})
$('#left').addEventListener('dragover',ev=>{if(moving)ev.preventDefault()})
$('#left').addEventListener('drop',ev=>{
 ev.preventDefault();const dest=ev.target.closest('[draggable]')?.dataset;if(!dest||!moving)return
 if(dest.em&&moving.em)apply([{op:'move',id:moving.em,index:st.p.emitters.findIndex(e=>e.id===dest.em)}],'调整发射器顺序')
 if(dest.mod&&moving.mod){
  const rect=ev.target.closest('[data-mod]').getBoundingClientRect()
  try{apply([{op:'stackMove',id:st.selected,key:moving.mod,[ev.clientY<rect.top+rect.height/2?'before':'after']:dest.mod}],'移动模块')}
  catch(err){toast(err.message)}
 }
 moving=null
})
document.addEventListener('dragend',()=>moving=null)
for(const k of ['h','l','r'])$('#'+k+'Split').onpointerdown=ev=>{
 const rect=$('main').getBoundingClientRect()
 drag(e=>{if(k==='h')setBottom(rect.bottom-e.clientY);else document.documentElement.style.setProperty(k==='l'?'--left':'--right',clamp(k==='l'?e.clientX:rect.right-e.clientX,k==='l'?160:240,Math.min(k==='l'?600:600,rect.width*.43))+'px')})
}
// Removing or closing a passive pane must not overwrite a newer saved project.
window.addEventListener('pagehide',()=>{if(saveTimer&&!api.dock?.linked)save()})
mobile('viewport');ed.install()
api.dock=docking(api,localKey,change=>{
  clearTimeout(saveTimer);saveTimer=null
  if(change?.op==='open')resetProjectView()
  if(previewBefore){previewBefore=null;toast('另一窗口已修改工程，已取消本次拖动')}
  if(ui.solo&&!st.p.emitters.some(e=>e.id===ui.solo))ui.solo=null
  ui.time=clamp(ui.time,0,st.p.duration-.0001)
  if(api.dock)scheduleSave()
  refresh()
})
refresh();api.dock.start()
if(!api.dock.linked)api.files.start().then(()=>{if(startDefault&&!dialog.open)run('newDefaultProject')})
else setInterval(()=>api.files.paint(document),600)
view.init().then(()=>api.desk.start());registerAutomation(api)

