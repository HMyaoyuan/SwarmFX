import {layerTypes,layerType} from './particle-layers.js'
import {curveAt} from './math.js'
import {editorURL} from './editor-url.js'
import profile from './editor-profile.json' with {type:'json'}
import {zoomAt,wheelZoom,fitZoom} from './graph-zoom.js'
import {counts,fieldLabels} from './links.js'
import {parameterEditor} from './parameters.js'
import {$,$$,icon,esc,cmd,options,outliner,field,precision} from './ui.js'
import {inputKeys,uid,groups,has,stage,fields,kinds,dynamic,validate} from './model.js'
import {typeMap,stages,compileModule,attributes} from './modules.js'
import {timingNames,timingEnums,sceneTypes,ownerKeys,actorKeys,cameraKeys,defaults} from './pipeline.js'
import {scratchPad} from './scratch.js'
import {sequencer} from './sequencer.js'
import {clamp,clone} from './math.js'
import {localRequest} from './actions.js'

const nsNames={User:'用户公开',System:'系统属性',Emitter:'发射器属性',Particles:'粒子属性',Engine:'引擎参数'}
const button=(op,ic,title,cls='')=>cmd(op,ic,title,esc(title),cls)
const tick=(op,on,title)=>cmd(op,on?'check':'',title,'','boxTick '+(on?'on':''))
const attr=(label,id,value,opts,reset='',unit='')=>{
 const data=`data-attr="${esc(id)}" aria-label="${esc(label)}"`
 const input=opts?`<select ${data}>${options(opts,value)}</select>`:typeof value==='boolean'?`<input type="checkbox" ${data} ${value?'checked':''}>`:`<input ${data} type="${id.endsWith(':color')?'color':typeof value==='number'?'number':'text'}" step="any" value="${esc(typeof value==='number'?precision(value):value)}">`
 return `<div class="attr"><span title="${esc(label)}">${esc(label)}</span><div>${input}${unit?'<small>'+unit+'</small>':''}${reset?cmd(reset,'rotate-ccw','恢复默认值'):''}</div></div>`
}
const advanced=(key,html)=>`<div class="niAdvanced" ${key?'':'hidden'}>${html}</div>`
const panel=(id,title,content,open=true,extra='',cls='')=>`<details class="${cls}" data-group="${id}" ${open?'open':''}><summary>${icon('chevron-right',13)}<b>${esc(title)}</b><span class="grow"></span>${extra}</summary><div class="settings">${content}</div></details>`
const sub=t=>`<div class="substrip">${icon('chevron-down',12)}${esc(t)}</div>`
const titlebar=(ic,title,extra='')=>`<div class="dockTitle"><b>${icon(ic,15)}${esc(title)}</b><div class="grow"></div>${extra}</div>`
const search=(id,label,q='')=>`<label class="searchline">${icon('search',14)}<input id="${id}" placeholder="${label}" aria-label="${label}" value="${esc(q)}"></label>`
const lifeKeys=['mode','response','loop','loops','duration','delay','firstOnly','interval','warmup']
const scriptId=a=>'script-'+a.id
const scope=k=>k.startsWith('system')?'system':k.startsWith('emitter')?'emitter':k.startsWith('particle')?'particle':'renderer'
const position=(e,i)=>e.editorPos||[245+i*244,0]
const labelMod=(e,k)=>({spawn:'Spawn Rate',shape:'Shape Location',motion:'Add Velocity',gravity:'Gravity Force',vortex:'Vortex Force',drag:'Drag',noise:'Curl Noise Force',fluid:'Fluid',collision:'Collision',size:'SpriteSize',color:'Color',point:'Point Attraction Force',render:(({mesh:'Mesh',ribbon:'Ribbon'})[e.kind]||'Sprite')+'渲染器'})[k]||groups[k][0]
const systemName=p=>p.name.startsWith('NS_')?p.name:'NS_'+p.name
const emitterName=(p,e)=>/^FX_\d+_/.test(e.name)?e.name:'FX_'+(p.emitters.indexOf(e)+1)+'_'+e.name
const shortVal=v=>Array.isArray(v)?v.map(precision).join(', '):v==null?'—':String(precision(v))
export function workbench(api){
 const {st,ui,apply,run,toast,menu,drag,modal}=api
 const scratch=scratchPad(api),seq=sequencer(api),pins=parameterEditor(api,ns=>{closedNS.delete(ns);query='';ui.usedOnly=false;ui.leftTab='parameters'})
 const pan={x:19,y:30,z:1},collapsed=new Set(),closedNS=new Set(['Emitter','Engine','Particles'])
 let query='',stackQuery='',selected=ui.initialGroup||'spawn',currentId='',sysPos=[0,0],initialFit=true,autoFit=true
 const consoleLog=[]
 const log=(msg)=>{consoleLog.unshift({label:msg,time:new Date().toLocaleTimeString('zh-CN',{hour12:false})});consoleLog.length=Math.min(100,consoleLog.length);if(ui.tab==='log')api.ed.bottom()}
 const live=()=>api.live?.emitters.find(e=>e.id===st.selected)
 const sep='<i class="sep"></i>'
 const menus={
  edit:[['undo','undo-2','撤销'],['redo','redo-2','重做'],['dup','copy','复制当前发射器'],['history','history','操作历史']],
  asset:[['demo','film','打开模块与序列示例'],['library','library','内容浏览器'],['add','plus','添加发射器'],['importEmitter','file-up','导入发射器'],['compile','badge-check','编译系统'],['export','file-down','导出与烘焙']],
  win:[['dock','panels-top-left','停靠和独立窗口…'],'-',['previewPane','grid-2x2','预览'],['workspace:level','mountain','关卡编辑器'],['workspace:material','disc','材质编辑器'],['workspace:mesh','bone','网格体与动画'],['showOverview','layers','系统概览'],['showScratch','pen-line','暂存区'],['scene','boxes','预览场景设置'],['tab:timeline','film','时间轴'],['tab:seq','film','Sequencer'],['tab:curves','chart-spline','曲线'],['tab:log','terminal','输出日志'],['resetLayout','scan','重置布局']],
  tools:[['api','braces','自动化接口'],['localIcons','folder-open','加载本机 UE 小图标…'],['localIcons:reset','rotate-ccw','清除本机图标缓存'],'-',['fxNew','square-function','新建 Module'],['plugins','blocks','函数插件'],['tab:nodes','workflow','动态输入节点图']],
  sim:[['play','play','播放或暂停'],['restart','skip-back','重新模拟'],['seqOptions','timer','年龄更新模式'],['time','settings','时长和采样比例'],['rotate','rotate-3d','自动环绕']],
  debug:[['perf','activity','运行统计'],['tab:log','terminal','输出日志'],['monitor','database','当前参数快照'],['particleRead','crosshair','粒子属性读回'],['bounds','box','显示边界']],
  show:[['scene','boxes','预览场景设置'],['grid','grid-3x3','地面网格'],['bounds','box','显示边界'],['rotate','rotate-3d','自动环绕'],['reset','focus','复位相机'],['shot','camera','保存画面']]
 }
 function mount(){
   $('header').innerHTML=`<div class="topRow"><div class="appMark">${icon('brand',28)}</div><div><div class="topMenus">${[['file','文件'],['wm:edit','编辑'],['wm:asset','资产'],['wm:win','窗口'],['wm:tools','工具'],['help','帮助']].map(([op,n])=>button(op,'',n)).join('')}</div>
    <button class="assetTab" data-act="system">${icon('box',14)}<span id="projectTitle"></span>${icon('settings-2',12)}</button></div><div class="grow"></div><div class="windowTools">${(editorURL.host==='127.0.0.1:4838'?cmd('nativeMenu','monitor','本机 UE 5.8','','nativeLink'):'')+cmd('fullWindow','maximize-2','切换全屏')+cmd('workspace:level','x','关闭资产编辑器，返回关卡')}</div></div>
    <div class="toolRow">${button('save','save','保存')+button('wdDrawer:content','folder-open','浏览')+sep+cmd('undo','undo-2','撤销','','shortcutOnly')+cmd('redo','redo-2','重做','','shortcutOnly')+
    button('fxApply','file-code','应用暂存')+button('compile','badge-check','编译','compiled')+sep+button('shot','image','缩略图')+button('bounds','box','边界')+sep+button('perf','chart-no-axes-combined','性能')+button('wm:debug','sun','调试')+button('wm:sim','play','模拟')+button('baker','film','烘焙器')+sep+button('scaleMode','scaling','可扩展性')+cmd('wbSettings','settings','系统编辑器设置')}</div>`
   $('footer').innerHTML=button('wdDrawer:content','folder-open','内容侧滑菜单')+sep+button('tab:log','terminal','输出日志')+sep+`<span>Cmd</span><input id="console" autocomplete="off" aria-label="控制台命令" placeholder="输入控制台命令"><span id="cmdResult"></span><div class="grow"></div><span id="footInfo"></span>${sep}<button id="saved" data-act="localFiles" title="本机工程文件">本机草稿</button>${sep}<div id="engine"></div>`
   $('main').insertAdjacentHTML('beforeend','<section id="overview"></section><div class="split" id="pSplit"></div>')
   $('main').append($('#transport'))
   $('#center').insertAdjacentHTML('afterbegin',titlebar('grid-2x2','预览',cmd('workspace:blueprint','boxes','在关卡中查看特效实例，尚不支持蓝图编译','关卡预览')+cmd('scene','settings-2','预览场景设置')))
   $('.vtools').innerHTML=`<div class="seg">${cmd('projection','video','视图与投影','<span id="projection"></span>')+button('scene','sun','光照')+cmd('wm:show','eye','显示')+cmd('wm:debug','wand-sparkles','调试')+cmd('wm:sim','chart-spline','模拟选项')}</div><div class="grow"></div><div class="seg">${cmd('maximize','maximize','最大化视口 M')}</div>`
   $('#center').querySelector('.dockTitle b').insertAdjacentHTML('beforeend',cmd('pane:preview','x','关闭预览'))
   pins.mount()
   $('#right').addEventListener('change',ev=>{
    const el=ev.target,{layerMeta,instance,layerValue}=el.dataset
    try{
     if(layerMeta){
      const host=ui.inspection==='system'?'system':st.selected
      apply([{op:'instance',id:host,instance,[layerMeta]:el.value}],'修改模块名称或注释')
     }else if(el.id==='layerFrame'){
      if(Number.isFinite(el.valueAsNumber))api.seek(Math.round(el.valueAsNumber)/st.p.sequence.fps)
      layerFrame(true)
     }else if(layerValue){
      if(!Number.isFinite(el.valueAsNumber))throw Error('需要有效的关键帧数值')
      stamp(instance,layerValue,el.valueAsNumber)
     }
    }catch(error){toast(error.message);api.renderRight()}
   })
   $('#right').addEventListener('focusin',ev=>{
    if(ev.target.id==='layerFrame'||ev.target.dataset.layerValue)api.play(false)
   })
   $('#right').addEventListener('change',ev=>{
    const k=ev.target.dataset.receive,e=st.e
    if(!k||!e.receiver)return
    const v=ev.target.value
    const count=k==='eventCount'?Number(v):e.eventCount
    try{api.apply([{op:'eventHandler',id:e.id,source:k==='source'?v:e.receiver.source,event:k==='event'?v:e.event,random:k==='random'?ev.target.checked:e.receiver.random,minimum:k==='minimum'?Number(v):k==='random'&&ev.target.checked&&e.receiver.minimum===count?1:Math.min(count,e.receiver.minimum),values:{eventCount:count}}],'更新事件处理器')}
    catch(err){api.toast(err.message);api.renderRight()}
   })
   const fitOnResize=new ResizeObserver(()=>{
     const board=$('#board')
     if(autoFit&&!initialFit&&!ui.scratch&&board?.clientWidth>300&&board.clientHeight>140)handle('fitBoard')
   })
   fitOnResize.observe($('#overview'))
   $('#mobile').insertAdjacentHTML('afterbegin',button('mobileOverview','layers','概览'))
   $('#console').onkeydown=async ev=>{
      if(ev.key!=='Enter')return
      const s=ev.target.value.trim()
      try{
        let result='已应用'
        const get=s.match(/^(?:get|read)\s+(\S+)(?:\s+(\d+))?$/i),set=s.match(/^set\s+(\S+)\s+(.+)$/i)
        if(get){
          const path=get[1],isParticle=path.startsWith('Particles.'),v=isParticle?(await api.view.inspect({index:+(get[2]||0)})).attributes[path]:live()?._vars?.[path]
          if(v===undefined)throw Error(isParticle?'此中间属性仅能在粒子模块内读取':'未知参数 '+path)
          result=path+' = '+(v==null?'当前槽位未激活':shortVal(v))
        }else if(set){
          const path=set[1],val=JSON.parse(set[2])
          if(path.startsWith('User.'))apply([{op:'user',name:path.slice(5),value:val}],'设置 '+path)
          else if(Object.hasOwn(st.p.parameters,path))apply([{op:'attribute',path,value:val}],'设置 '+path)
          else{
            const keys={'Emitter.SpawnRate':'rate','Emitter.SpawnCount':'burst','Emitter.LifeTime':'life','Emitter.Radius':'radius','Emitter.Gravity':'gravity','Emitter.RandomSeed':'seed'}
            if(!keys[path])throw Error('请使用可写的发射器参数或 User.*')
            apply([{op:'set',values:{[keys[path]]:val}}],'设置 '+path)
          }
        }else if(s==='help')run('cmdHelp')
        else if(['play','restart','undo','redo','compile'].includes(s))run(s)
        else apply(localRequest(s,st),'控制台指令')
        $('#cmdResult').textContent=result;log(s+'　'+result);toast(result);ev.target.value=''
      }catch(err){toast(err.message);log('错误　'+err.message)}
   }
   $('#pSplit').onpointerdown=()=>drag(e=>{const rect=$('main').getBoundingClientRect();document.documentElement.style.setProperty('--previewHeight',clamp(e.clientY-rect.top,125,rect.height-140)+'px')})
   let dragSource
   const overview=$('#overview')
   document.addEventListener('dragstart',ev=>{
     const param=ev.target.closest('[data-path]'),row=ev.target.closest('[data-row]')
     dragSource=null
     if(param){ev.dataTransfer.setData('text/plain',param.dataset.path);return}
     if(!row)return
     dragSource=row;ev.dataTransfer.setData('text/plain',row.dataset.row)
   })
   document.addEventListener('dragend',()=>{dragSource=null;for(const node of $$('.dropLine'))node.classList.remove('dropLine')})
   overview.addEventListener('dragover',ev=>{
     const dest=ev.target.closest('[data-row]')
     if(!dest||!dragSource||dest===dragSource)return
     ev.preventDefault();dest.classList.add('dropLine')
   })
   overview.addEventListener('dragleave',ev=>ev.target.closest('[data-row]')?.classList.remove('dropLine'))
   overview.addEventListener('drop',ev=>{
     const dest=ev.target.closest('[data-row]'),src=dragSource
     if(!src||!dest)return
     ev.preventDefault();dest.classList.remove('dropLine')
     if(src===dest)return
     if(src.closest('.nodeGroup')!==dest.closest('.nodeGroup')){toast('请在同一对象的同一阶段中排序');return}
     const id=src.closest('[data-card]').dataset.card,obj=id==='system'?st.p:st.p.emitters.find(e=>e.id===id)
     const a=src.dataset.row,b=dest.dataset.row
     try{
       if(a.startsWith('script-')&&b.startsWith('script-'))apply([{op:'instance',id,instance:a.slice(7),index:obj.scripts.findIndex(m=>m.id===b.slice(7))}],'调整自定义模块顺序')
       else if(Object.hasOwn(groups,a)&&Object.hasOwn(groups,b))apply([{op:'module',id,key:a,index:obj.modules.indexOf(b)}],'调整内置模块顺序')
       else toast('内置模块和暂存区模块分别排序')
     }catch(e){toast(e.message)}
   })
   $('#overview').addEventListener('wheel',ev=>{
     const board=ev.target.closest('.nodeBoard');if(!board)return
     ev.preventDefault();if(!ev.deltaY)return
     autoFit=false
     const clicks=Math.max(1,Math.round(Math.abs(ev.deltaY)/(ev.deltaMode===1?3:100)))
     const r=board.getBoundingClientRect(),z=wheelZoom(pan.z,-Math.sign(ev.deltaY)*clicks,ev.ctrlKey)
     pan.x=ev.clientX-r.x-(ev.clientX-r.x-pan.x)*z/pan.z;pan.y=ev.clientY-r.y-(ev.clientY-r.y-pan.y)*z/pan.z;pan.z=z;transform()
   },{passive:false})
   $('#overview').addEventListener('pointerdown',ev=>{
     const node=ev.target.closest('[data-card]'),board=ev.target.closest('.nodeBoard')
     if(!board||ev.target.closest('button')||node&&!ev.target.closest('.nodeHead')&&ev.button===0)return
     const card=node&&ev.button===0?node:null
     const [x,y]=card?[card.offsetLeft,card.offsetTop]:[pan.x,pan.y]
     let next
     drag(e=>{
       const dx=e.clientX-ev.clientX,dy=e.clientY-ev.clientY
       if(dx||dy)autoFit=false
       if(card){next=[x+dx/pan.z,y+dy/pan.z];card.style.left=next[0]+'px';card.style.top=next[1]+'px'}
       else {pan.x=x+dx;pan.y=y+dy;transform()}
     },()=>{
       if(!card)return
       const id=card.dataset.card
       if(next){if(id==='system')sysPos=next;else apply([{op:'layout',id,position:next}],'移动发射器节点')}
       else select(id,id==='system'?'systemState':'emitterState',false)
     })
   })
   $('#overview').addEventListener('contextmenu',e=>{if(e.target.closest('.nodeBoard')){e.preventDefault();run('add',e.target)}})
   $('#right').addEventListener('change',ev=>{
     const t=ev.target;if(!t.dataset.attr)return
     const [type,key,id]=t.dataset.attr.split(':')
     const val=t.type==='checkbox'?t.checked:t.type==='number'?+t.value:t.value
     try{
       if(type==='lifetimeMode'){apply([{op:'bind',key:'life',value:val==='random'?{mode:'random',lo:1,hi:st.e.life}:null}],'修改 Lifetime Mode');return}
       if(type==='camera'){api.view.cam[key]=val;api.view.invalidate();return}
       if(type==='object'){const objects=clone(st.p.scene.objects);objects.find(o=>o.id===id)[key]=val;apply([{op:'scene',values:{objects}}],'编辑场景对象');return}
       if(type==='input'){
        const host=ui.inspection==='system'?'system':st.selected
        const values=String(val).split(/[,，]/).map(Number)
        apply([{op:'instance',id:host,instance:id,inputs:{[key]:values}}],'修改模块输入');return
       }
       if(type==='user'){apply([{op:'user',name:key,value:String(val).split(/[,，]/).map(Number)}],'用户参数');return}
       apply([{op:type,values:{[key]:val},id}],'更改 '+(timingNames[key]||key))
     }catch(e){toast(e.message);api.renderRight()}
   })
 }
 function transform(){
    const board=$('.nodeBoard');if(!board)return
    $('#worldNodes').style.transform=`translate(${pan.x}px,${pan.y}px) scale(${pan.z})`
    board.style.setProperty('--step',16*pan.z+'px');board.style.backgroundPosition=pan.x+'px '+pan.y+'px'
    const level=zoomAt(pan.z)
    board.dataset.zoomLod=level.lod
    $('#scaleRead').textContent='缩放'+(level.amount===1?' ':'')+level.label
 }
 function liveUpdate(){
   api.slate?.tick();pins.tick()
   const vars=live()?._vars||{}
   for(const n of $$('#left [data-value]')){
     const v=vars[n.dataset.value]
     n.textContent=v?shortVal(v):n.dataset.dim
     n.title=n.dataset.value+'　'+(v?shortVal(v):'逐粒子读取')
   }
   if($('#stackCount'))$('#stackCount').textContent=(live()?._visible&&live()?.enabled?Math.round((live().rate*live().life+live().burst)*st.p.quality):0).toLocaleString()+' 粒子槽位'
 }
 function params(){
   const node=$('#left'),scroll=$('.paramBody')?.scrollTop||0
   if(ui.library){node.innerHTML=outliner(st,ui);return}
   const map=typeMap(st.p)
   for(const k of Object.keys(map))if(k.startsWith('User.'))delete map[k]
   for(const [name,v] of Object.entries(st.p.user))map['User.'+name]=[v].flat().length
   for(const [path,desc] of Object.entries(st.p.parameters)){
     for(const k of Object.keys(map))if(k.startsWith(path+'.'))delete map[k]
     map[path]=[desc.value].flat().length
   }
   const tabs=api.slate.leftTabs(),refs=counts(st.p,st.selected)
   if(ui.leftTab==='user'){pins.userPanel(node,tabs);return}
   if(ui.leftTab==='modules'){node.innerHTML=tabs+api.slate.modules();return}
   node.innerHTML=tabs+search('findParam','搜索',query)+
    `<div class="paramBody scroll">${Object.entries(nsNames).filter(([ns])=>ui.leftTab!=='user'||ns==='User').map(([ns,label])=>{
      const rows=Object.entries(map).filter(([k])=>k.startsWith(ns+'.')&&(!ui.usedOnly||refs[k])).sort(([a],[b])=>a.localeCompare(b,'en'))
      return `<div class="nsBlock" data-ns="${ns}"><div class="nsTitle"><button data-act="nsFold:${ns}">${icon(closedNS.has(ns)?'chevron-right':'chevron-down',13)}${label}</button><div class="grow"></div>${ns==='Engine'?'':cmd('namespaceAdd:'+ns,'plus',ns==='User'?'添加参数':'添加'+label)}</div>
       <div class="nsRows" ${closedNS.has(ns)&&!query?'hidden':''}>${rows.map(([k,d])=>pins.parameter(k,d,refs[k])).join('')}</div></div>`
    }).join('')}</div>`
   const filter=()=>{
     query=$('#findParam').value.toLowerCase()
     for(const block of $$('.nsBlock')){
       const rows=[...block.querySelectorAll('[data-path]')]
       for(const el of rows)el.hidden=!el.dataset.path.toLowerCase().includes(query)
       block.hidden=!!query&&!rows.some(r=>!r.hidden)
       block.querySelector('.nsRows').hidden=!query&&closedNS.has(block.dataset.ns)
     }
   }
   $('#findParam').oninput=filter;filter();$('.paramBody').scrollTop=scroll;liveUpdate()
 }
 function overview(){
   $('#overview').innerHTML=`<div class="dockTitle"><button data-act="showOverview" class="${!ui.scratch?'sel':''}">${icon('chart-no-axes-combined',15)}系统概览</button>${ui.scratch?'<button data-act="showScratch" class="sel">'+icon('pen-line',15)+'本地模块</button>':''}<span class="dockClose">${cmd('pane:overview','x','关闭系统概览')}</span><div class="grow"></div>${cmd('fitBoard','scan','适配所有节点')+cmd('add','plus','添加发射器')+cmd('boardFull','maximize-2','最大化或还原工作区')}</div><div id="board"></div>`
   if(ui.scratch){scratch.draw();return}
   const p=st.p
   function card(o,i){
     const sys=i===-1,host=sys?'system':o.id,here=sys?ui.inspection==='system':st.selected===host&&ui.inspection==='emitter'
     const [x,y]=sys?sysPos:position(o,i)
     const go=k=>'pick:'+host+':'+k
     const row=(k,n,tail='',c='')=>`<div ${Object.hasOwn(groups,k)||k.startsWith("script-")?`draggable="true" data-row="${k}"`:""} class="nodeRow ${here&&selected===k?'chosen':''} ${c}"><button data-act="${go(k)}" title="${esc(n)}">${k==='size'||k==='color'?'<span class="setText">集  <em>粒子</em> </span>':''}${esc(n)}${k==='shape'?'<small>'+({galaxy:'Ring / Disc',ring:'Ring / Disc',sphere:'Sphere',box:'Box / Plane',cone:'Cone',spline:'Spline',data:'Point Cloud'})[o.shape]+'</small>':''}</button>${tail}</div>`
     function group(key){
       const section=host+'-'+key,fold=collapsed.has(section)
       let content=''
       if(key==='receiveEvent'){
        const source=p.emitters.find(e=>e.id===o.receiver.source),name=o.event==='death'?'Death':'Collision'
        content=row('receiveEvent','Event Handler Properties',icon('settings-2',12))+row('receiveEvent','Receive '+name+' Event',icon('link-2',12))
        return `<div class="nodeGroup ${scope('particleUpdate')}"><div><button data-act="foldNode:${section}" title="${esc(source.name)}">${icon(fold?'chevron-right':'chevron-down',12)}Event Handler · ${name}</button></div>${fold?'':content}</div>`
       }
       if(key==='systemUpdate')content+=row('systemState','System State',icon('lock',11))
       if(key==='emitterUpdate')content+=row('emitterState','Emitter State','<small>'+(o.timing.mode==='self'?'Self':'System')+'</small><small>'+({once:'Once',multiple:'Multiple',infinite:'Infinite'})[o.timing.loop]+'</small>'+icon('lock',11))
       if(key==='particleUpdate'){
         for(const k of ['size','color'])if(o.modules.includes(k)&&(!ui.hideDisabled||has(o,k)))content+=row(k,labelMod(o,k),tick('nodeToggle:'+host+':'+k,has(o,k),'启用或禁用 '+groups[k][0]),has(o,k)?'':'off')
         content+=row('particleState','Particle State',icon('lock',11))
       }
       if(key==='particleSpawn')content+=row('initialize','Initialize Particle',icon('lock',11))
       for(const k of o.modules||[]){
         if(k==='size'||k==='color')continue
         const target=k==='spawn'?'emitterUpdate':stage(k)===0?'particleSpawn':stage(k)===1?'particleUpdate':'render'
         if(target===key&&(!ui.hideDisabled||has(o,k)))content+=row(k,labelMod(o,k),tick('nodeToggle:'+host+':'+k,has(o,k),'启用或禁用 '+groups[k][0]),has(o,k)?'':'off')
       }
       for(const a of o.scripts){
         const m=p.library.find(m=>m.id===a.script)
         if(m.stage===key&&(!ui.hideDisabled||a.enabled))content+=row(scriptId(a),(layerType(m)?'':'ƒ　')+(a.label||m.name),tick('insToggle:'+host+':'+a.id,a.enabled,'切换模块实例'),'custom'+(!a.enabled||ui.bypass===host+'/'+a.id?' off':''))
       }
       if(key==='particleUpdate')content+=row('solve','Solve Forces and Velocity',tick('solver:'+host,o.solve!==false,'启用或禁用 Solve Forces and Velocity'),o.solve===false?'off':'')
       return `<div class="nodeGroup ${scope(key)}"><div><button data-act="foldNode:${section}">${icon(fold?'chevron-right':'chevron-down',12)}${stages[key]||'渲染'}</button>${cmd('stageAdd:'+host+':'+key,'circle-plus','添加'+(stages[key]||'渲染')+'模块')}</div>${fold?'':content}</div>`
     }
     return `<div data-card="${host}" class="stackNode ${sys?'systemNode':''} ${here?'picked':''}" style="left:${x}px;top:${y}px"><div class="nodeHead">${sys?'':cmd('foldEmitter:'+host,'chevron-down','折叠或展开节点')+tick('eye:'+host,o.enabled,'启用发射器')}<b>${esc(sys?systemName(p):emitterName(p,o))}</b>${sys?cmd('system','settings-2','系统设置'):cmd('emMenu:'+host,'ellipsis','发射器操作')}</div>
     ${sys?row('systemState','属性',icon('settings-2',13))+row('userPanel','用户参数',cmd('userNew','circle-plus','添加用户参数')):`<div class="stackMeta">${cmd('solo:'+host,'headphones','独显','',ui.solo===host?'blue':'')}<span class="renderSphere">${icon('box',16)}</span><i style="background:radial-gradient(#eee 26%,#888 33%,#131313 48%)"></i><div class="grow"></div>${cmd('emMenu:'+host,'settings-2','发射器设置')}</div>`+(o.receiver?row('receiveEvent','Source · '+p.emitters.find(e=>e.id===o.receiver.source).name,icon('link-2',13)):row('emitterProps','属性',cmd('stageAdd:'+host+':emitterUpdate','plus','阶段','阶段'))+row('emitterProps','发射器摘要',icon('list-tree',13)))}
     ${(sys?['systemSpawn','systemUpdate']:o.receiver?['receiveEvent','render']:['emitterSpawn','emitterUpdate','particleSpawn','particleUpdate','render']).map(group).join('')}</div>`
   }
   $('#board').className='nodeBoard'
   $('#board').innerHTML=`<strong id="scaleRead"></strong><div class="watermark">系统</div><div class="boardCaption">${esc(systemName(p))}</div><div id="worldNodes">${card(p,-1)+p.emitters.map(card).join('')}</div>`
   if(currentId!==st.selected){
      currentId=st.selected
      const [x]=position(st.e,p.emitters.indexOf(st.e)),w=$('#board').clientWidth||innerWidth
      if(st.e===p.emitters[0]&&pan.z===1&&w<430)pan.z=Math.max(.65,(w-26)/400)
      if(pan.x+(x+208)*pan.z>w-4||pan.x+x*pan.z<0)pan.x=Math.min(16,w-18-(x+207)*pan.z)
   }
   transform()
   if(initialFit&&$('#board').clientWidth>300&&$('#board').clientHeight>140){
     initialFit=false
     handle('fitBoard')
   }
 }
 function timingPanel(id,keys){
   const sys=id==='system',tm=sys?st.p.state:st.e.timing
   return keys.filter(k=>!(k==='mode'&&sys||k==='loops'&&tm.loop!=='multiple'||k==='firstOnly'&&!tm.delay||k==='interval'&&tm.loop==='once'||k!=='mode'&&lifeKeys.includes(k)&&!sys&&tm.mode==='system'))
    .map(k=>attr(timingNames[k],'timing:'+k+':'+id,tm[k],timingEnums[k],'tmReset:'+id+':'+k,['delay','duration','interval','warmup','burstTime'].includes(k)?'s':'')).join('')
 }
 function layerFrame(force=false){
  const box=$('#layerFrame')
  if(!box)return
  const fps=st.p.sequence.fps,frame=Math.round(ui.time*fps)
  if(!force&&box.dataset.frame===String(frame))return
  box.dataset.frame=String(frame)
  if(force||document.activeElement!==box)box.value=frame
  for(const el of $$('#right [data-layer-value]')){
   const c=st.e.curves[el.dataset.channel]
   if(!c)continue
   if(document.activeElement!==el)el.value=+curveAt(c,frame/fps).toFixed(5)
   el.closest('.layerKeyRow').classList.toggle('keyed',c.points.some(k=>Math.abs(k[0]-frame/fps)<.00001))
  }
 }
 function stamp(instance,input,value,remove=false){
  const e=st.e,a=e.scripts.find(v=>v.id===instance),b=a?.bindings?.[input],fps=st.p.sequence.fps
  const frame=Math.min(Math.floor(st.p.duration*fps),Math.round(ui.time*fps))
  let action
  if(b?.mode==='curve'&&b.channel?.startsWith('di_')&&b.index?.path==='Engine.Time'){
   action={op:'layerKey',id:e.id,instance,input,frame,remove,value:value??curveAt(e.curves[b.channel],frame/fps)}
  }else{
   if(b||a.links?.[input]||remove)throw Error('请在对应的动态输入曲线中编辑')
   const def=compileModule(st.p.library.find(m=>m.id===a.script),st.p)
   const v=a.inputs[input]||def.params[input]
   action={op:'layer',id:e.id,instance,curves:{[input]:{frames:[[frame,value??v[0]]]}}}
  }
  api.seek(frame/fps);ui.fold['pin_module|'+instance+'|'+input]=false
  apply([action],remove?'移除当前帧的键':'在当前帧打点')
  api.seek(frame/fps)
 }
 function layerPin(host,a,key,values){
  const b=a.bindings?.[key],time=b?.mode==='curve'&&b.channel?.startsWith('di_')&&b.index?.path==='Engine.Time'
  const canKey=host!=='system'&&values.length===1&&(time||!b&&!a.links?.[key])
  const pin='module|'+a.id+'|'+key
  const control=pins.control(pin,{label:key.replace(/([a-z])([A-Z])/g,'$1 $2'),toggle:canKey?cmd('insKey:'+a.id+':'+key,'diamond-plus','在当前帧打点，使用 Engine.Time'):''})
  if(!time||host==='system')return control
  return control+`<div class="layerKeyRow">${cmd('insPrev:'+a.id+':'+key,'chevron-left','上一关键帧')}<span>当前帧</span><input type="number" step="any" aria-label="${esc(key)} 当前帧曲线值" data-layer-value="${esc(key)}" data-channel="${esc(b.channel)}" data-instance="${a.id}">${cmd('insKey:'+a.id+':'+key,'diamond','插入关键帧')}${cmd('insUnkey:'+a.id+':'+key,'trash-2','删除此帧关键帧')}${cmd('insNext:'+a.id+':'+key,'chevron-right','下一关键帧')}</div>`
 }
 function instances(host,phase){
  const obj=host==='system'?st.p:st.e
  return obj.scripts.map(a=>{
   const m=st.p.library.find(d=>d.id===a.script)
   if(m.stage!==phase||ui.hideDisabled&&!a.enabled)return ''
   const {params}=compileModule(m,st.p)
   const bypass=ui.bypass===host+'/'+a.id
   return panel(scriptId(a),a.label||m.name,
    `<div class="layerMeta"><input data-layer-meta="label" data-instance="${a.id}" maxlength="60" placeholder="${esc(m.name)}" title="${esc(m.name)} · ${a.id}" aria-label="模块实例名称" value="${esc(a.label)}"><textarea data-layer-meta="note" data-instance="${a.id}" maxlength="500" rows="1" placeholder="添加注释…" aria-label="模块注释">${esc(a.note)}</textarea></div>`+
    Object.entries(params).map(([k,v])=>layerPin(host,a,k,v)).join('')+
    `<div class="insBtns">${button('fxOpen:'+m.id,'pen-line','编辑模块')+cmd('insUp:'+a.id,'chevron-up','上移')+cmd('insDown:'+a.id,'chevron-down','下移')+cmd('insRemove:'+a.id,'trash-2','移除实例')}</div>`,
    ui.fold[scriptId(a)]!==true,(a.enabled?cmd('insCompare:'+host+':'+a.id,bypass?'eye-off':'eye',bypass?'B · 已旁路，点击恢复完整效果':'A/B · 临时旁路此层，不改工程',bypass?'B':'A/B','layerCompare'+(bypass?' blue':'')):'')+cmd('insCopy:'+a.id,'copy','复制模块实例，独立复制私有曲线')+tick('insToggle:'+host+':'+a.id,a.enabled,'模块启用'),'custom'+(bypass||!a.enabled?' muted':''))
  }).join('')
 }
 function sceneProps(){
  const s=st.p.scene
  return panel('env','预览场景',Object.entries(ownerKeys).map(([k,label])=>attr(label,'scene:'+k,s[k],null,'seqNew:owner:'+k).replace('恢复默认值','添加关键帧').replace(icon('rotate-ccw'),icon('diamond-plus'))).join('')+attr('环境','scene:environment',s.environment,sceneTypes)+attr('地面高度','scene:ground',s.ground)+attr('环境亮度','scene:brightness',s.brightness)+attr('显示边界','scene:bounds',s.bounds)+button('actorAdd','plus','添加场景物体','outlined'))+
   panel('cam','摄像机',Object.entries(cameraKeys).map(([k,v])=>attr(v,'camera:'+k,api.view.cam[k],null,'seqNew:camera:'+k).replace('恢复默认值','添加关键帧').replace(icon('rotate-ccw'),icon('diamond-plus'))).join('')+'<p>启用的序列轨道将覆盖手动相机。角度单位为弧度。</p>',ui.fold.cam!==true)+
   s.objects.map(o=>panel('actor-'+o.id,o.name,[['name','名称'],['color','颜色'],...Object.entries(actorKeys)].map(([k,v])=>attr(v,'object:'+k+':'+o.id,o[k])).join('')+
     button('seqNew:'+o.id,'diamond-plus','关键帧')+button('actorDel:'+o.id,'trash-2','删除'),ui.fold['actor-'+o.id]!==true,tick('actorEye:'+o.id,o.enabled,'物体可见性'))).join('')
 }
 function inspect(){
   const e=st.e,p=st.p,id=e.id,sys=ui.inspection==='system',scene=ui.inspection==='scene'
   const control=pins.control
   const opt=(k,checked,action,txt='')=>control(k,{label:txt,toggle:cmd(action,checked?'check':'','启用 '+(txt||fieldLabels[k]),'','niCheck '+(checked?'checked':'')),disabled:!checked})
   const adv=(k,html)=>advanced(ui.advanced?.[k],html)+cmd('advanced:'+k,ui.advanced?.[k]?'chevron-up':'chevron-down','显示高级选项','','niReveal')
   const group=(k)=>{
      if(!e.modules.includes(k)||ui.hideDisabled&&!has(e,k))return ''
      const skip=v=>['x','y','z'].includes(v)||['rotation','uvSpin','material'].includes(v)&&e.kind!=='sprite'||v.startsWith('event')&&v!=='event'&&e.event==='none'||v==='model'&&e.kind!=='mesh'||v==='trail'&&e.kind!=='ribbon'||v==='arms'&&e.shape!=='galaxy'||v==='twist'&&!['galaxy','spline'].includes(e.shape)
      let body=groups[k][2].filter(v=>!skip(v)).map(v=>inputKeys.includes(v)?control(v):v.endsWith('Curve')?pins.channel(v.slice(0,-5)):field(e,v)).join('')
      if(k==='spawn')body=control('rate')+opt('probability',e.timing.probability!==1||ui.spawnProb||e.bindings.probability,'spawnProb')+adv(k,control('rateScale')+control('burst')+control('burstTime')+control('seed')+'<div class="attr"><span>预热</span>'+tick('warm',e.prewarm,'切换预热')+'</div>')
      if(k==='shape')body+=sub('Transform')+['x','y','z'].map(v=>control(v)).join('')+button('data','file-up','导入点云','textlink')
      if(k==='motion')body=control('initialVelocity')+body
      if(k==='render')body+=button('obj','file-up','导入 OBJ','textlink')+button('texture','image','导入贴图','textlink')+button('vfxSprites','library','特效贴图','textlink')
      const extra=cmd('modDel:'+k,'trash-2','移除 '+labelMod(e,k))+tick('toggle:'+k,has(e,k),'启用或禁用 '+labelMod(e,k))
      return panel(k,labelMod(e,k),body,!ui.fold[k],extra,(k==='spawn'?'emitter':k==='render'?'renderer':'particle')+(has(e,k)?'':' muted'))
   }
   const head=key=>`<div class="stageStrip ${scope(key)}">${icon('chevron-down',12)}${icon('move-up-right',14)}${stages[key]||'渲染'}<span class="grow"></span>${cmd('stageAdd:'+(sys?'system':id)+':'+key,'circle-plus','添加模块')}</div>`
   const open=k=>ui.fold[k]??false
   const sysBody=()=>panel('userPanel','用户参数',Object.entries(p.user).map(([k,v])=>pins.userRow(k,v)).join(''),!open('userPanel'),cmd('userNew','plus','添加用户参数'))+
   head('systemSpawn')+instances('system','systemSpawn')+head('systemUpdate')+panel('systemState','System State',sub('生命周期')+timingPanel('system',lifeKeys)+button('system','settings-2','工程设置'),!open('systemState'))+instances('system','systemUpdate')
   const handler=()=>panel('receiveEvent','Event Handler Properties',sub('Source')+
    `<label class="miProp">Source<select data-receive="source">${options(Object.fromEntries(p.emitters.filter(n=>!n.receiver).map(n=>[n.id,n.name])),e.receiver.source)}</select></label><label class="miProp">Event Name<select data-receive="event">${options({death:'Death',hit:'Collision'},e.event)}</select></label>`+
    sub('Spawned Particles')+`<label class="miProp">Spawn Number<input type="number" min="1" max="8" data-receive="eventCount" value="${e.eventCount}"></label><label class="miProp">Random Spawn Number<input type="checkbox" data-receive="random" ${e.receiver.random?'checked':''}></label><label class="miProp">Min Spawn Number<input type="number" min="0" ${e.receiver.random?'':'disabled'} max="${e.eventCount}" data-receive="minimum" value="${e.receiver.minimum}"></label>`+
    ['eventLife','eventSpeed','eventSize','eventColor'].map(k=>field(e,k)).join('')+button('unbindEvent:'+id,'unlink','解除事件绑定'),true,icon('link-2',12),'particle')
   const emitterBody=()=>e.receiver?handler()+group('render'): head('emitterSpawn')+instances(id,'emitterSpawn')+head('emitterUpdate')+
    panel('emitterState','Emitter State',`<div class="stateTabs">${['Life Cycle','Scalability','所有'].map((l,i)=>button('lifeTab:'+i,'',l,(ui.lifeTab??2)===i?'blue':'')).join('')}</div>`+
    (ui.lifeTab!==1?sub('Life Cycle')+timingPanel(id,lifeKeys):'')+
    (ui.lifeTab!==0?sub('Scalability')+attr('系统采样比例','system:quality',p.quality)+api.slate.limits():''),!open('emitterState'),icon('lock',12),'emitter')+
    group('spawn')+instances(id,'emitterUpdate')+head('particleSpawn')+
    panel('initialize','Initialize Particle',`<div class="stateTabs">${['Ribbon','Mesh','Sprite','Point','所有'].map((l,i)=>button('initTab:'+i,'',l,(ui.initTab??4)===i?'blue':'')).join('')}</div>`+
    ((ui.initTab??4)>=3?sub('Point Attributes')+attr('Lifetime Mode','lifetimeMode:mode',e.bindings.life?.mode==='random'?'random':'direct',{direct:'Direct Set',random:'Random'})+control('life')+control('initialColor')+control('initialPosition')+control('initialMass'):'')+
    ([2,4].includes(ui.initTab??4)?sub('Sprite Attributes')+control('initialSize')+control('rotation'):'')+
    ([1,4].includes(ui.initTab??4)?sub('Mesh Attributes')+field(e,'model'):'')+
    ([0,4].includes(ui.initTab??4)?sub('Ribbon Attributes')+control('trail'):'')+
    adv('init',control('lifeRandom')+control('initialAge')+control('seed')),!open('initialize'),icon('lock',12),'particle')+
    e.modules.filter(k=>stage(k)===0&&k!=='spawn').map(group).join('')+instances(id,'particleSpawn')+
    head('particleUpdate')+panel('particleState','Particle State',control('kill')+control('ageScale')+control('initialAge'),!open('particleState'),icon('lock',12),'particle')+
    e.modules.filter(k=>stage(k)===1).map(group).join('')+instances(id,'particleUpdate')+panel('solve','Solve Forces and Velocity',control('speedLimit')+control('initialMass'),!open('solve'),tick('solver:'+id,e.solve,'启用解算'),'particle')+head('render')+group('render')
   return titlebar('pen-line',scene?'预览场景设置':'细节',cmd('pane:right','x','关闭细节'))+
     `<div class="stackTitle">${scene?icon('boxes')+'预览场景设置':sys?icon('boxes')+esc(systemName(p)):tick('eye:'+id,e.enabled,'发射器启用')+'<div class="niEmitterTitle"><input data-prop="name" aria-label="发射器名称" value="'+esc(emitterName(p,e))+'"><span>'+esc(e.template||profile.nativeTemplate.split('/').at(-1))+'</span></div>'}${scene?cmd('inspectEmitter','x','关闭场景设置'):cmd(sys?'system':'emMenu:'+id,'settings','设置')}</div>
      ${sys||scene?'':`<div class="layerTransport"><div id="stackCount"></div><span class="grow"></span>${cmd('back','chevron-left','上一帧')}<input id="layerFrame" type="number" min="0" max="${Math.floor(p.duration*p.sequence.fps)}" step="1" value="${Math.round(ui.time*p.sequence.fps)}" aria-label="定位到帧"><span>帧</span>${cmd('next','chevron-right','下一帧')}</div>`}<div class="niFind">${search('stackFind','搜索堆栈',stackQuery)}${cmd('wbSettings','settings','堆栈视图选项')}</div>
      <div class="properties scroll">${scene?sceneProps():sys?sysBody():emitterBody()}</div>`
 }
 function filters(){
   const input=$('#stackFind');if(!input)return
   input.oninput=()=>{
     stackQuery=input.value.toLowerCase()
     const isolate=ui.focusOnly&&ui.inspection!=='scene'&&!stackQuery&&$$('.properties details').some(d=>d.dataset.group===selected)
     for(const row of $$('.properties>.stageStrip'))row.hidden=!!isolate
     for(const d of $$('.properties details')){
        d.hidden=isolate?d.dataset.group!==selected:!!stackQuery&&!d.textContent.toLowerCase().includes(stackQuery)&&!d.dataset.group.toLowerCase().includes(stackQuery)
        if(stackQuery&&!d.hidden)d.open=true
     }
   }
   input.oninput();layerFrame(true);liveUpdate()
 }
 function focus(key){
   const d=$('.properties [data-group="'+key+'"]')
   if(d){d.open=true;d.scrollIntoView({block:'nearest'});d.animate([{background:'#2f6f9f'},{background:'#242424'}],{duration:570})}
 }
 function select(host,key,single=true){
   document.body.classList.remove('hide-right');ui.focusOnly=single&&key!=='emitterProps'
   if(key==='emitterProps')key='emitterState'
   if(host!=='system'&&host!==st.selected){st.selected=host;st.rev++;ui.point=null}
   ui.inspection=host==='system'?'system':'emitter';stackQuery='';selected=key;ui.fold[key]=false
   if(innerWidth<=840)api.mobile('props')
   api.refresh();focus(key)
 }
 function handle(op,k,x,anchor){
  if(pins.handle(op,k,x,anchor))return true
  if(scratch.handle(op,k,x)||seq.handle(op,k,x))return true
  const p=st.p,e=st.e,host=ui.inspection==='system'?'system':st.selected,o=host==='system'?p:e
  const instance=(id,instance,patch)=>apply([{op:'instance',id,instance,...patch}],'编辑模块实例')
  switch(op){
   case 'advanced':ui.advanced??={};ui.advanced[k]=!ui.advanced[k];api.renderRight();break
   case 'spawnProb':ui.spawnProb=!(e.timing.probability!==1||ui.spawnProb||e.bindings.probability);if(!ui.spawnProb)apply([{op:'timing',values:{probability:1}},{op:'bind',key:'probability',value:null}],'关闭 Spawn Probability');else api.renderRight();break
   case 'initTab':ui.initTab=+k;api.renderRight();break
   case 'solver':apply([{op:'set',id:k,values:{solve:p.emitters.find(v=>v.id===k).solve===false}}],'切换力和速度解算');break
   case 'fullWindow':if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen().catch(()=>toast('当前浏览器不支持全屏'));break
   case 'foldEmitter':anchor.closest('.stackNode').classList.toggle('isFolded');break
   case 'trackView':menu([['tab:timeline','film','时间轴'],['tab:seq','film','Sequencer'],['tab:curves','chart-spline','曲线'],['scene','boxes','预览场景设置']]);break
   case 'trackKey':if(!p.sequence.tracks.length)run('seqNew');else menu(p.sequence.tracks.map((t,i)=>['seqKey:'+i,'diamond-plus',t.target+' · '+t.key]));break
   case 'pane':document.body.classList.toggle('hide-'+k);break
   case 'wm':menu(api.slate.menuItems(k,menus[k]));break
   case 'showOverview':case 'mobileOverview':document.body.classList.remove('hide-overview');ui.scratch=false;api.mobile('overview');overview();api.slate.sync();break
   case 'showScratch':scratch.open();break
   case 'scene':ui.inspection='scene';stackQuery='';api.mobile('props');api.renderRight(true);break
   case 'inspectEmitter':select(e.id,'emitterState',false);break
   case 'pick':select(k,x);break
   case 'boardFull':document.body.classList.toggle('boardFull');break
   case 'foldNode':if(collapsed.has(k))collapsed.delete(k);else collapsed.add(k);overview();break
   case 'fitSelection':case 'fitBoard':{
     if(ui.scratch){ui.scratch=false;overview();api.slate.sync()}
     const cards=op==='fitSelection'?$$('.stackNode.picked'):$$('[data-card]'),area=$('#board')
     if(!cards.length)return true
     const minX=Math.min(...cards.map(c=>c.offsetLeft)),minY=Math.min(...cards.map(c=>c.offsetTop))
     autoFit=op==='fitBoard'
     const w=Math.max(...cards.map(c=>c.offsetLeft+c.offsetWidth))-minX,h=Math.max(...cards.map(c=>c.offsetTop+c.offsetHeight))-minY
     pan.z=fitZoom(area.clientWidth,area.clientHeight,w,h)
     pan.x=(area.clientWidth-w*pan.z)/2-minX*pan.z;pan.y=Math.max(32,(area.clientHeight-h*pan.z)/2-11)-minY*pan.z;transform();break
   }
   case 'resetLayout':for(const k of ['preview','overview','right','bottom','left'])document.body.classList.remove('hide-'+k);initialFit=true;for(const a of ['--params','--left','--right','--bottom','--previewHeight'])document.documentElement.style.removeProperty(a);document.body.classList.remove('boardFull');Object.assign(pan,{x:19,y:30,z:1});sysPos=[0,0];ui.scratch=false;apply(p.emitters.map(e=>({op:'layout',id:e.id,position:null})),'重置布局');break
   case 'lifeTab':ui.lifeTab=+k;api.renderRight();break
   case 'tmReset':apply([{op:'timing',id:k,values:{[x]:x==='duration'?p.duration:defaults[x]}}],'还原生命周期属性');break
   case 'actorAdd':menu([['actor:sphere','globe','球体'],['actor:cube','box','立方体'],['actor:platform','layers','台座']]);break
   case 'actor':{
      const obj={id:'obj_'+uid(),kind:k,name:({sphere:'球体',cube:'立方体',platform:'台座'})[k],scale:k==='platform'?2:.68,y:k==='platform'?p.scene.ground:-.58}
      apply([{op:'scene',values:{objects:[...p.scene.objects,obj]}}],'添加物体');focus('actor-'+obj.id);break
   }
   case 'actorEye':case 'actorDel':{
     const remove=op==='actorDel',objects=p.scene.objects.filter(o=>!(remove&&o.id===k)).map(o=>o.id===k?{...o,enabled:!o.enabled}:o)
     apply([{op:'scene',values:{objects}},...(remove?[{op:'sequence',values:{tracks:p.sequence.tracks.filter(t=>t.target!==k)}}]:[])],'更新场景物体');break
   }
   case 'bounds':apply([{op:'scene',values:{bounds:!p.scene.bounds}}],'切换预览边界');break
   case 'nsFold':if(closedNS.has(k))closedNS.delete(k);else closedNS.add(k);params();break
   case 'param':{
     const val=live()?._vars?.[k],user=k.startsWith('User.')
     if(ui.scratch){scratch.insert(k);break}
     menu([k,val?'当前值 '+shortVal(val):'在粒子作用域内逐粒子读取',user&&['userEdit:'+k.slice(5),'pen-line','编辑用户值'],['copyPath:'+k,'copy','复制参数路径'],['pinScratch:'+k,'file-code','在暂存区中插入'],user&&['userDel:'+k.slice(5),'trash-2','移除参数']],anchor);break
   }
   case 'pinScratch':scratch.open();scratch.insert(k);break
   case 'copyPath':navigator.clipboard.writeText(k).then(()=>toast('已复制 '+k),()=>toast(k));break
   case 'stageAdd':{
     if(k!=='system'&&st.selected!==k){st.selected=k;st.rev++}
     const list=Object.keys(groups).filter(g=>(g==='spawn'?'emitterUpdate':stage(g)===0?'particleSpawn':stage(g)===1?'particleUpdate':'render')===x)
     menu([stages[x]||'渲染器',...list.filter(g=>g!=='noise').map(g=>['attach:'+g,has(st.e,g)?'check':groups[g][1],labelMod(st.e,g)]),...(x==='particleUpdate'?['-',...Object.entries(layerTypes).map(([type,m])=>['layerAdd:'+k+':'+type,'plus',m.name])]:[]),...p.library.filter(m=>m.stage===x&&!layerType(m)).map(m=>['mount:'+k+':'+m.id,'file-code',m.name]),x!=='render'&&['fxCreate:'+x,'plus','新建暂存区 Module']],anchor)
     ui.inspection=k==='system'?'system':'emitter';break
   }
   case 'layerAdd':{
    const id=uid(),count=e.scripts.filter(a=>layerType(p.library.find(d=>d.id===a.script))===x).length
    apply([{op:'layer',id:k,instance:id,type:x,label:layerTypes[x].name+(count?' '+(count+1):'')}],'添加 '+layerTypes[x].name)
    select(k,'script-'+id);break
   }
   case 'insCopy':{
    const id=uid(),src=o.scripts.find(a=>a.id===k),base=src.label||p.library.find(m=>m.id===src.script).name
    instance(host,id,{copyFrom:k,label:base.slice(0,54)+' · 副本'})
    select(host,'script-'+id);break
   }
   case 'insCompare':case 'insRestore':{
    const key=k+'/'+x
    ui.bypass=op==='insRestore'||ui.bypass===key?null:key
    api.seek(ui.time);api.renderRight();api.renderLeft();api.view.draw(0,true);break
   }
   case 'insKey':case 'insUnkey':stamp(k,x,undefined,op==='insUnkey');break
   case 'insPrev':case 'insNext':{
    const b=e.scripts.find(a=>a.id===k).bindings[x],points=e.curves[b.channel].points
    const t=op==='insPrev'?points.findLast(p=>p[0]<ui.time-.00001):points.find(p=>p[0]>ui.time+.00001)
    if(t)api.seek(t[0]);else toast('没有更多关键帧')
    break
   }
   case 'mount':instance(k,uid(),{script:x});break
   case 'insToggle':instance(k,x,{enabled:!(k==='system'?p:p.emitters.find(e=>e.id===k)).scripts.find(a=>a.id===x).enabled});break
   case 'insReset':instance(host,k,{reset:x});break
   case 'insUp':case 'insDown':{
     const i=o.scripts.findIndex(a=>a.id===k),phase=a=>p.library.find(m=>m.id===a.script).stage,dir=op==='insUp'?-1:1
     let next=i+dir;while(o.scripts[next]&&phase(o.scripts[next])!==phase(o.scripts[i]))next+=dir
     if(o.scripts[next])instance(host,k,{index:next});else toast('已到达此阶段边界')
     break
   }
   case 'insRemove':instance(host,k,{remove:true});break
   case 'nodeToggle':apply([{op:'module',id:k,key:x,enabled:!has(p.emitters.find(v=>v.id===k),x)}],'切换模块');break
   case 'compile':{
      validate(p);api.view.draw(0,true);const msg='工程校验完成 · '+p.library.length+' 个自定义模块 · '+p.emitters.length+' 个发射器 · '+api.view.info().backend;toast(msg);log(msg);break
   }
   case 'perf':{
     const v=api.view.info()
     modal('性能 · '+v.backend,`<p>刷新率　${v.fps} FPS<br>粒子槽位　${v.count??0}<br>含事件槽位　${v.capacity??0}<br>CPU 提交　${v.cpuSubmissionMs} ms<br>已触发限流　${v.clipped?'是':'否'}</p><p>${esc(v.reason)}</p>`);break
   }
   case 'particleRead':{
     modal('粒子属性读回 · '+e.name,'<label>主粒子槽位（从 0 开始）<input id="sampleIndex" type="number" min="0" step="1" value="0"></label><pre id="sampleOutput"></pre>'+button('readAgain','refresh-ccw','读回当前帧'))
     run('readAgain');break
   }
   case 'readAgain':{
     const output=$('#sampleOutput')
     api.view.inspect({index:+$('#sampleIndex').value}).then(a=>{output.textContent=a.backend+' · '+precision(a.time)+' s\n'+Object.entries(a.attributes).map(([k,v])=>k+' = '+shortVal(v)).join('\n')},err=>{output.textContent=err.message});break
   }
   case 'monitor':modal('参数快照 · '+e.name,'<pre>'+esc(Object.entries(live()?._vars||{}).filter(([k])=>!k.startsWith('Module.')).map(([k,v])=>k+' = '+shortVal(v)).join('\n'))+'</pre>');break
   case 'cmdHelp':modal('控制台','<p>可输入工程指令 JSON，或者读取、写入参数。</p><pre>get Emitter.LoopedAge\nget Particles.Age 12\nget System.Age\nset User.Gain 1.2\nset Emitter.SpawnRate 350</pre>');break
   case 'allFold':{const ds=$$('.properties details'),open=!ds.some(d=>d.open);for(const d of ds){d.open=open;ui.fold[d.dataset.group]=!open}break}
   case 'select':case 'go':case 'attach':case 'make':case 'dup':case 'props':ui.inspection='emitter';stackQuery='';return false
   case 'tab':if(innerWidth<=840)api.mobile('editors');return false
   default:return false
  }
  return true
 }
 function reset(){initialFit=true;ui.focusOnly=false;scratch.reset();ui.scratch=false;ui.inspection='emitter';query=stackQuery='';currentId='';Object.assign(pan,{x:19,y:30,z:1})}
 return {mount,handle,liveUpdate,layerFrame,left(){params();overview()},inspect,filters,reset,seq,
  focusInstance(id){const a=(ui.inspection==='system'?st.p:st.e).scripts.filter(v=>v.script===id).at(-1);if(a)focus(scriptId(a))},
  logView:()=>'<div class="logView scroll">'+[...consoleLog,...st.log].sort((a,b)=>b.time.localeCompare(a.time)).map(l=>'<div>'+esc(l.time)+'　'+esc(l.label)+'</div>').join('')+'<div>SwarmFX　输入 help 查看控制台命令</div></div>'}
}
