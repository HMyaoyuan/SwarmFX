import {initialDock,exampleDock,restoreDock,areas,arrange,dropZone,layoutPixels,modes,editorOf,sides} from './dock-model.js'
import {makeSession,attachSession} from './editor-session.js'
import {editorURL} from './editor-url.js'
import {$,icon,esc} from './ui.js'
const names={level:'关卡编辑器',material:'材质编辑器',niagara:'Niagara 系统',mesh:'骨骼网格体',animation:'动画序列',sequencer:'Sequencer',viewport:'视口',details:'细节',outliner:'大纲',graph:'材质图表',curves:'曲线编辑器',stack:'Niagara 选择项'}
const icons={level:'mountain',material:'disc',niagara:'atom',mesh:'box',animation:'activity',sequencer:'film',viewport:'grid-2x2',details:'pen-line',outliner:'list-tree',graph:'git-fork',curves:'chart-spline',stack:'list-filter'}
const label={left:'停靠到左侧',right:'停靠到右侧',top:'停靠到上方',bottom:'停靠到下方',center:'合并为标签页',float:'在窗口内浮动'}
const position=(el,r)=>Object.assign(el.style,{left:r.x+'px',top:r.y+'px',width:r.w+'px',height:r.h+'px'})
const create=(parent,tag,cls)=>{const el=document.createElement(tag);el.className=cls;parent.append(el);return el}
const button=(op,ic,title,text='',cls='')=>`<button type="button" class="${cls}" data-dk="${op}" aria-label="${esc(title)}" title="${esc(title)}">${icon(ic,14)}${text}</button>`
const headMode=el=>el?.closest('.wdTab')?.dataset.act?.split(':')[1]||el?.closest('[data-dk^="tab:"]')?.dataset.dk.split(':')[1]
const panelMode=el=>el?.closest('#wdDetails>.dockTitle>b')?'details':el?.closest('#wdOut>.dockTitle>b')?'outliner':null
const rectOf=el=>el?.getBoundingClientRect?.()||{left:24,bottom:48}
export function docking(api,key,receive){
 const args=editorURL.searchParams,embedded=!!window.frameElement?.dataset.fluxUrl
 const peer=embedded?window.parent:window.opener
 let owner
 try{owner=peer?.__fluxWindows?.join(args.get('group'),key)}catch{}
 const group=owner?.group||crypto.randomUUID(),hub=owner?.hub||makeSession()
 if(owner?.files)api.files=owner.files
 const session=attachSession(hub,api,receive)
 const initial=session.initial()
 let viewMode=args.get('pane'),current=()=>viewMode||api.desk.mode()
 function updateTitle(){
  if(owner)document.title=names[current()]+' · '+api.st.p.name
 }
 function setPane(mode,first=false){
  if(!modes.includes(mode))return
  const editor=editorOf(mode)
  viewMode=mode
  document.body.dataset.pane=mode===editor&&mode!=='sequencer'?'':mode
  document.body.classList.toggle('singleTool',!!document.body.dataset.pane)
  if(!first||editor!==api.desk.mode()&&editor!=='sequencer')api.desk.workspace(editor)
  if(mode==='curves')api.run('tab:curves')
  if(mode==='stack')api.mobile('props')
  if(mode==='niagara')api.mobile('overview')
  if(mode==='details'||mode==='viewport'||mode==='outliner'||mode==='level'||mode==='sequencer')api.desk.follow(session.initial().actor)
  if(mode==='material'||mode==='graph')api.desk.followMaterial(session.initial().material)
  updateTitle()
 }
 function begin(){
  document.body.classList.toggle('embedded',embedded)
  if(embedded){const narrow=()=>document.body.classList.toggle('dkNarrow',innerWidth<900);narrow();window.addEventListener('resize',narrow)}
  if(owner){
   api.desk.follow(initial.actor);api.desk.followMaterial(initial.material)
   if(api.st.p.emitters.some(e=>e.id===initial.emitter))api.st.selected=initial.emitter
  }
  if(viewMode)setPane(viewMode,true)
 }
 if(embedded&&owner){
  window.__fluxWindows={setPane,mode:current}
  return {session,updateTitle,linked:true,start:()=>{begin();owner.ready(window)},action:p=>owner.action(p),menu:()=>{},closePane:()=>owner.closeChild(window)}
 }
 const persistence=key+'-docking-v2'
 let model=initialDock(),zoom='',pixels,sourceDoc='',eatClick=false
 if(!owner){
  const demo=args.get('example')==='docking'&&args.get('workspace')==='level'
  let saved=null
  try{saved=localStorage.getItem(persistence)}catch{}
  model=demo&&!saved?exampleDock():restoreDock(saved)
 }
 const frames=new Map(),windows=new Map()
 const layer=create(document.body,'div','dkLayer')
 const lines=create(layer,'div','dkLines'),hint=create(layer,'div','dkHint')
 const box=create(document.body,'div','dkMenu')
 hint.hidden=box.hidden=true
 const find=id=>areas(model).find(a=>a.id===id)
 const report=()=>({layout:structuredClone(model),zoom,mode:current(),...session.status(),windows:[...windows].filter(([w])=>!w.closed).map(([,s])=>s.mode),detached:!!owner})
 const urlFor=mode=>{
  const url=new URL(editorURL)
  url.searchParams.set('workspace',editorOf(mode));url.searchParams.set('pane',mode);url.searchParams.set('group',group)
  return url.href
 }
 const persist=()=>{if(!owner)try{localStorage.setItem(persistence,JSON.stringify(model))}catch{}}
 const drawBar=(panel,node)=>{
  const bar=panel.firstChild,show=zoom===node.id
  bar.innerHTML=node.tabs.map(t=>button('tab:'+t,icons[t],names[t],'<span>'+names[t]+'</span>',t===node.active?'dkTab sel':'dkTab')).join('')+
   button('more','plus','添加标签页')+'<div class="dkGrip"></div>'+
   (node.rect?button('dock','panel-right','停靠到右侧'):button('float','app-window','在窗口内浮动'))+
   button('popout','external-link','在独立窗口中打开')+button('zoom',show?'minimize':'maximize',show?'还原窗口':'最大化面板')+button('close','x','关闭标签页')
 }
 function mount(node){
  const panel=create(layer,'section','dkArea');panel.dataset.area=node.id
  create(panel,'div','dkBar')
  // Reuse only the two trusted build artifacts. Never interpolate project data
  // or the live editor DOM into a frame; the native bridge stays non-frameable.
  sourceDoc||='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">'+$('#fluxStyle').outerHTML+'</head><body><div id="app"></div>'+($('#swarmfx-hdr')?.outerHTML||'')+($('#vfx-bundles')?.outerHTML||'')+$('#fluxEntry').outerHTML+'</body></html>'
  const frame=document.createElement('iframe');frame.className='dkEditor'
  frame.dataset.fluxUrl=urlFor(node.active);frame.dataset.mode=node.active
  frame.title=names[node.active];frame.srcdoc=sourceDoc;panel.append(frame)
  create(panel,'div','dkCorner')
  frames.set(node.id,panel)
  return panel
 }
 function draw(){
  if(!find(zoom))zoom=''
  for(const key of ['details','outliner'])document.body.classList.toggle('dkMoved-'+key,areas(model).some(a=>a.active===key))
  for(const [id,panel] of frames)if(!find(id)){panel.remove();frames.delete(id)}
  for(const [index,node] of areas(model).entries()){
   if(node.id==='home')continue
   const panel=frames.get(node.id)||mount(node),frame=panel.querySelector('iframe')
   panel.classList.toggle('floating',!!node.rect&&!zoom)
   panel.style.zIndex=node.rect?5+index:1
   drawBar(panel,node)
   if(frame.dataset.mode!==node.active){
    frame.dataset.mode=node.active;frame.title=names[node.active]
    frame.contentWindow?.__fluxWindows?.setPane(node.active)
   }
  }
  geometry();persist()
 }
 function geometry(){
  pixels=layoutPixels(model,innerWidth,innerHeight,zoom)
  const {rects,bars}=pixels,r=rects.home
  const html=document.documentElement
  document.body.classList.toggle('dkSplit',!!model.root.axis&&!zoom)
  document.body.classList.toggle('dkHideHome',!r)
  if(r)for(const k of ['x','y','w','h'])html.style.setProperty('--dk'+k,r[k]+'px')
  if(r)document.body.classList.toggle('dkNarrow',r.w<900)
  for(const [id,panel] of frames){panel.hidden=!rects[id];if(rects[id])position(panel,rects[id])}
  while(lines.children.length>bars.length)lines.lastChild.remove()
  bars.forEach((b,i)=>{
   const el=lines.children[i]||create(lines,'div','dkSplitLine')
   el.dataset.bar=i;el.dataset.axis=b.node.axis;el.tabIndex=0;el.role='separator'
   el.setAttribute('aria-orientation',b.node.axis==='x'?'vertical':'horizontal')
   el.setAttribute('aria-label','调整分栏大小');el.setAttribute('aria-valuenow',Math.round(b.node.ratio*100));position(el,b)
  })
 }
 function switchHome(mode){
  viewMode=null;document.body.dataset.pane='';document.body.classList.remove('singleTool')
  if(editorOf(mode)!==mode||mode==='sequencer')setPane(mode)
  else api.desk.workspace(mode)
 }
 function pop(mode,source){
  const w=window.open(urlFor(mode),'_blank','popup=yes,resizable=yes,width=1180,height=780,left='+Math.round(screenX+50+windows.size*22)+',top='+Math.round(screenY+55+windows.size*20))
  if(!w){
   api.toast('浏览器拦截了独立窗口，已改为窗口内浮动。请允许此站点弹出窗口。')
   return action({action:'float',mode,source})
  }
  windows.set(w,{mode,source})
  w.focus()
  return report()
 }
 function action(p={}){
  const {action:op='inspect',target='home',source,side='right',ratio=.5,index=0}=p
  const mode=p.mode||find(source||target)?.active||current()
  if(!find(target)||source&&!find(source))throw Error('未找到窗口')
  if(!modes.includes(mode))throw Error('无效编辑器')
  if(op==='inspect')return report()
  if(op==='popout')return pop(mode,source)
  if(op==='return'){
   if(!owner||peer.closed)throw Error('原窗口已关闭')
   owner.action({action:'split',mode,side});peer.focus();window.close();return report()
  }
  if(op==='ratio'){
   const bar=pixels.bars[index]
   if(!bar||!Number.isFinite(ratio))throw Error('未找到分隔条')
   bar.node.ratio=Math.min(.9,Math.max(.1,ratio))
  }else if(op==='maximize'){
   if(!find(target))throw Error('未找到窗口')
   zoom=zoom===target?'':target
  }else if(op==='example'){zoom='';model=exampleDock();switchHome('level')}
  else if(op==='restore'){zoom='';model=initialDock();if(viewMode)switchHome(editorOf(viewMode))}
  else if(op==='focus'){
   const pane=find(target)
   if(!pane)throw Error('未找到窗口')
   if(target==='home')switchHome(mode)
   else if(pane.tabs.includes(mode))pane.active=mode
   else throw Error('标签页未打开')
   zoom=''
  }else{
   if(!['split','stack','close','float'].includes(op)||!sides.includes(side))throw Error('未知窗口操作')
   const dest=op==='close'?'close':op==='stack'?'center':op==='float'?'float':side
   if(op==='close'&&(source||target)==='home')throw Error('主编辑器必须保留')
   model=arrange(model,{source:op==='close'?source||target:source,mode,target,side:dest,ratio,rect:p.rect})
   if(dest==='center'&&target==='home')switchHome(mode)
   zoom=''
  }
  draw();return report()
 }
 function ready(w){
  const pop=windows.get(w)
  if(pop?.source&&find(pop.source)?.tabs?.includes(pop.mode)){
   action({action:'close',target:pop.source,mode:pop.mode});pop.source=null
  }
  for(const [id,panel] of frames)if(panel.querySelector('iframe').contentWindow===w){
   const mode=find(id).active
   if(w.__fluxWindows?.mode()!==mode)w.__fluxWindows?.setPane(mode)
  }
 }
 const closeChild=w=>{for(const [id,panel] of frames)if(panel.querySelector('iframe').contentWindow===w)return action({action:'close',target:id})}
 window.__fluxWindows={mode:current,join:(token,k)=>token===group&&k===key?{group,hub,action,ready,closeChild,files:api.files}:null}
 const safe=fn=>{try{fn()}catch(e){api.toast(e.message)}}
 function menu(el,mode,id='home',tabsOnly=false){
  const r=rectOf(el),pane=find(id),child=id!=='home'
  mode||=pane?.active||current()
  const entries=[],item=(name,ic,fn)=>entries.push([name,ic,fn])
  if(!tabsOnly){
   item('在独立窗口中打开','external-link',()=>pop(mode,child?id:null))
   item(label.float,'app-window',()=>action({action:'float',mode,source:child?id:null}))
   for(const side of sides)item(label[side],{left:'panel-left',right:'panel-right',top:'rows-2',bottom:'panel-bottom'}[side],()=>action({action:'split',target:'home',source:child?id:null,mode,side}))
   if(child)item('移回主窗口','panels-top-left',()=>action({action:'stack',mode,source:id}))
   if(owner)item('停靠回原窗口','panels-top-left',()=>action({action:'return',mode}))
   if(model.root.axis||zoom)item(zoom?'还原窗口':'最大化面板',zoom?'minimize':'maximize',()=>action({action:'maximize',target:id}))
   entries.push(null)
  }
  if(!child||tabsOnly){
   for(const k of modes)if(!tabsOnly||!pane.tabs.includes(k))item(names[k],icons[k],()=>action({action:tabsOnly?'stack':'split',mode:k,target:id,side:['sequencer','curves'].includes(k)?'bottom':'right',ratio:['details','stack','outliner'].includes(k)?.7:.5}))
   entries.push(null)
  }
  if(!child&&!tabsOnly)item('关卡、Sequencer 和细节','panels-top-left',()=>action({action:'example'}))
  if(!tabsOnly)item('恢复单窗口布局','rotate-ccw',()=>action({action:'restore'}))
  if(child&&!tabsOnly)item('关闭标签页','x',()=>action({action:'close',target:id,mode}))
  box.innerHTML='<b>'+esc(tabsOnly?'添加标签页':names[mode])+'</b>'+entries.map((e,i)=>e?button('menu:'+i,e[1],e[0],e[0]):'<hr>').join('')
  if(!child&&!tabsOnly)box.querySelector('hr')?.insertAdjacentHTML('afterend','<b>在分栏中打开</b>')
  box.hidden=false;box.scrollTop=0
  box.style.left=Math.max(0,Math.min(r.left,innerWidth-box.offsetWidth-4))+'px'
  box.style.top=Math.max(0,Math.min(r.bottom,innerHeight-box.offsetHeight-4))+'px'
  box.onclick=e=>{const b=e.target.closest('button');if(b){box.hidden=true;safe(entries[b.dataset.dk.split(':')[1]][2])}}
 }
 function beginPointer(e,move,finish=()=>{}){
  const origin=document.documentElement
  let moved=false
  const onMove=v=>{
   if(!moved&&Math.hypot(v.clientX-e.clientX,v.clientY-e.clientY)<4)return
   if(!moved){moved=true;origin.setPointerCapture(e.pointerId);document.body.classList.add('dkDragging')}
   move(v)
  }
  const up=v=>{
   window.removeEventListener('pointermove',onMove,true);window.removeEventListener('pointerup',up,true);window.removeEventListener('pointercancel',up,true)
   document.body.classList.remove('dkDragging');hint.hidden=true
   if(moved){
    eatClick=true;setTimeout(()=>eatClick=false,0)
    if(v.type==='pointerup')safe(()=>finish(v));persist()
   }
  }
  window.addEventListener('pointermove',onMove,true);window.addEventListener('pointerup',up,true);window.addEventListener('pointercancel',up,true)
 }
 function destination(e,source){
  const x=e.clientX,y=e.clientY
  if(x<0||y<0||x>innerWidth||y>innerHeight)return {side:'popout'}
  if(!e.shiftKey)for(const [id,r] of Object.entries(pixels.rects).reverse()){
   if(find(id).rect&&source===id)continue
   let side=dropZone(x-r.x,y-r.y,r.w,r.h)
   if(!side)continue
   if(find(id).rect)side='center'
   if(side==='center'&&(!source&&id==='home'||id===source))break
   return {target:id,side}
  }
  return {side:'float'}
 }
 function dragTab(e,mode,id){
  const source=id==='home'?undefined:id
  let dest
  beginPointer(e,v=>{
   dest=destination(v,source)
   const {target,side}=dest,r=pixels.rects[target]
   const halfX=['left','right'].includes(side),halfY=['top','bottom'].includes(side)
   position(hint,r?{x:r.x+(side==='right'?r.w/2:0),y:r.y+(side==='bottom'?r.h/2:0),w:r.w/(halfX?2:1),h:r.h/(halfY?2:1)}:{x:v.clientX-95,y:v.clientY-15,w:190,h:34})
   hint.textContent=names[mode]+' · '+(label[side]||'独立窗口');hint.hidden=false
  },v=>{
   const {target,side}=destination(v,source)
   if(side==='popout')return pop(mode,source)
   if(side==='float')return action({action:'float',source,mode,rect:[Math.max(0,(v.clientX-120)/innerWidth),Math.max(0,(v.clientY-14)/innerHeight),.63,.73]})
   action({action:side==='center'?'stack':'split',source,target,mode,side:side==='center'?'right':side})
  })
 }
 window.addEventListener('pointerdown',e=>{
  if(!box.contains(e.target))box.hidden=true
  if(e.button!==0)return
  const target=e.target,panel=target.closest('.dkArea'),id=panel?.dataset.area||'home',node=find(id)
  if(node?.rect){
   model.floating=model.floating.filter(n=>n!==node).concat(node)
   model.floating.forEach((n,i)=>frames.get(n.id).style.zIndex=20+i)
  }
  if(target.dataset.bar!=null){
   const b=pixels.bars[+target.dataset.bar]
   beginPointer(e,v=>{b.node.ratio=Math.min(.9,Math.max(.1,((b.node.axis==='x'?v.clientX:v.clientY)-b.base)/Math.max(1,b.total)));geometry()})
   return
  }
  const mode=headMode(target)||panelMode(target)
  if(mode){dragTab(e,mode,id);return}
  const corner=target.closest('.dkCorner')
  if(node?.rect&& !zoom&&(corner||target.closest('.dkBar')&&!target.closest('button'))){
   const r=pixels.rects[id]
   beginPointer(e,v=>{
    const dx=v.clientX-e.clientX,dy=v.clientY-e.clientY
    const x=corner?r.x:Math.max(0,Math.min(r.x+dx,innerWidth-r.w)),y=corner?r.y:Math.max(0,Math.min(r.y+dy,innerHeight-r.h))
    node.rect=[x/innerWidth,y/innerHeight,Math.min(innerWidth-x,Math.max(328,r.w+(corner?dx:0)))/innerWidth,Math.min(innerHeight-y,Math.max(182,r.h+(corner?dy:0)))/innerHeight]
    geometry()
   })
  }
 },true)
 window.addEventListener('click',e=>{
  if(eatClick){e.preventDefault();e.stopImmediatePropagation();return}
  if(e.target.closest('.wdTab')&&viewMode){document.body.dataset.pane='';document.body.classList.remove('singleTool');viewMode=null}
  const b=e.target.closest('.dkBar button')
  if(!b)return
  const [op,mode]=b.dataset.dk.split(':'),id=b.closest('.dkArea').dataset.area
  safe(()=>{
   if(op==='more')menu(b,null,id,true)
   else if(op==='tab')action({action:'focus',target:id,mode})
   else if(op==='zoom')action({action:'maximize',target:id})
   else if(op==='close')action({action:'close',target:id})
   else action({action:op==='dock'?'split':op,source:id,mode:find(id).active})
  })
 },true)
 window.addEventListener('contextmenu',e=>{
  const mode=headMode(e.target)||panelMode(e.target)
  if(!mode)return
  e.preventDefault();e.stopImmediatePropagation()
  menu({getBoundingClientRect:()=>({left:e.clientX,bottom:e.clientY})},mode,e.target.closest('.dkArea')?.dataset.area)
 },true)
 window.addEventListener('dblclick',e=>{
  const bar=e.target.closest('.dkBar'),line=e.target.closest('.dkSplitLine')
  if(line){action({action:'ratio',index:+line.dataset.bar});return}
  if(bar||e.target.closest('.wdTab')&&model.root.axis)action({action:'maximize',target:bar?.closest('.dkArea').dataset.area||'home'})
 },true)
 window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&(!box.hidden||zoom)){e.stopImmediatePropagation();if(!box.hidden)box.hidden=true;else{zoom='';draw()}}
  if(e.target.dataset?.bar!=null&&e.key.startsWith('Arrow')){
   e.preventDefault();e.stopImmediatePropagation();const index=+e.target.dataset.bar
   action({action:'ratio',index,ratio:pixels.bars[index].node.ratio+(['ArrowUp','ArrowLeft'].includes(e.key)?-.025:.025)})
  }
 },true)
 window.addEventListener('resize',geometry)
 window.addEventListener('blur',()=>{box.hidden=true})
 const start=()=>{
  begin()
  if(owner){
   const back=create(document.body,'div','dkBack')
   back.innerHTML=button('return','panels-top-left','停靠回原窗口','停靠回原窗口')
   back.onclick=()=>safe(()=>action({action:'return'}))
   document.body.classList.add('detached')
   owner.ready(window)
  }
  draw()
 }
 return {session,start,action,menu,updateTitle,linked:!!owner,closePane:()=>owner?window.close():switchHome('level')}
}
