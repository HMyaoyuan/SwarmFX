import {instanceEditor} from './instance-editor.js'
import {defaultPreview,graphTitle,titleColor,pinRows,pinTypes,wire,wireWidth} from './material-widgets.js'
import {visiblePorts,renderedPorts,portEnabled} from './authoring.js'
import {expressionClass,fieldsFor,getNative} from './detail-model.js'
import {$,$$,cmd,esc,icon,options} from './ui.js'
import {fitZoom,wheelZoom,zoomAt} from './graph-zoom.js'
import {materialNode,operations,ports,checkMaterial,nodePorts,materialShortcuts,materialDefaults,materialFunctions} from './authoring.js'
import {clone,clamp} from './math.js'
import {uid} from './model.js'
const bindings=Object.fromEntries(Object.entries(materialShortcuts).map(([k,v])=>[v,k]))
const convert={Scalar:'Parameter',Parameter:'Scalar',VectorParameter:'Color',Color:'VectorParameter'}
const base=id=>id.split('.')[0]
const category=t=>['Scalar','Color','Constant2Vector','Constant4Vector','Time'].includes(t)?'常量':t.includes('Parameter')?'参数':t.includes('Texture')||['Panner','BumpOffset','RadialGradient'].includes(t)?'纹理与坐标':t==='MaterialFunctionCall'?'材质函数':/Particle|Vertex|VectorWS|NormalWS|WorldPosition|Camera|Fresnel/.test(t)?'向量与粒子':'数学'
const labelPort=k=>({AGreaterThanB:'A > B',AEqualsB:'A = B',ALessThanB:'A < B',BaseReflectFraction:'Base Reflect Fraction',HeightRatioInput:'Height Ratio',Exp:'Exponent'})[k]||ports[k]||k
const label=n=>n.type==='Output'?'Material':({VectorParameter:'Vector Parameter',TextureCoordinate:'TextureCoordinate',TextureSample:'Texture Sample',Color:'Constant3Vector',Scalar:'Constant',Parameter:'Scalar Parameter',RadialGradient:'RadialGradientExponential'})[n.type]||n.type
export function materialGraph(api,current,sync,shape){
 const {st,apply,toast,drag,menu}=api
 const tintFilter=hex=>{
  const [r,g,b]=hex.slice(1).match(/../g).map(s=>parseInt(s,16)/255)
  return `<filter id="mn-${hex.slice(1)}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${r} 0 0 0 0 0 ${g} 0 0 0 0 0 ${b} 0 0 0 0 0 1 0"/></filter>`
 }
 const expanded=new Map()
 const previewOpen=n=>expanded.get(current().id+'|'+n.id)??defaultPreview(n)
 let types,used,autoFit=true
 const watching=typeof ResizeObserver==='undefined'?null:new ResizeObserver(()=>{
  if(!$('#mgCanvas')||!$('#mgCanvas').clientWidth)return
  if(autoFit)fit()
  connections()
 })
 let held='',preview='',popup=null,pending=null,stats=false,clip=null,hovered='',context=false
 let selected='out',last='',pan={x:0,y:0,z:1},open=false,dragged=null,source='',where=null,query='',tab='details'
 const node=()=>current().nodes.find(n=>n.id===selected)||current().nodes.at(-1)
 const renderGraph=()=>{
   const m=current();if(m.parent||!preview||!m.nodes.some(n=>n.id===preview&&n.type!=='Output'))return m
   const out=clone(m);out.shading='unlit';out.blend='opaque';out.nodes.find(n=>n.type==='Output').inputs={base:preview};return out
 }
 function closePalette(){open=false;popup=null;where=null;pending=null;query='';if($('#mgLibrary'))$('#mgLibrary').hidden=true}
 function spawnAt(e,local,pin=null){where=local(e);popup=[e.clientX,e.clientY];pending=pin;query='';open=true;palette();$('#mgLibrary input')?.focus()}
 function duplicate(n){
   if(!n||n.type==='Output')return
   selected='n'+uid()
   act(m=>m.nodes.push({...clone(n),id:selected,x:n.x+32,y:n.y+32}),'复制材质表达式')
 }
 const act=(fn,msg)=>{
   const m=clone(current());fn(m);checkMaterial(m)
   apply([{op:'materialGraph',material:m}],msg||'编辑材质')
 }
 function add(type,value){
   if(!Object.hasOwn(operations,type)||type==='Output')return
   const canvas=$('#mgCanvas'),x=where?.[0]??((canvas?.clientWidth||650)*.38-pan.x)/pan.z,y=where?.[1]??((canvas?.clientHeight||510)*.4-pan.y)/pan.z
   const key='n'+uid(),target=pending;selected=key;tab='details'
   if(popup)closePalette()
   where=null
   const n=materialNode(type,key,Math.round(x/16)*16,Math.round(y/16)*16,{},value)
   act(m=>{
     if(target?.to)m.nodes.find(v=>v.id===target.to).inputs[target.port]=key
     if(target?.source&&nodePorts(n).length)n.inputs[nodePorts(n)[0]]=target.source
     m.nodes.push(n)
   },'添加表达式 '+type)
 }
 function remove(){
  if(node()?.type==='Output')throw Error('不能删除 Material 输出')
  const id=selected;selected='out'
  act(m=>{m.nodes=m.nodes.filter(n=>n.id!==id);for(const n of m.nodes)for(const [port,key] of Object.entries(n.inputs))if(base(key)===id)delete n.inputs[port]},'删除表达式')
 }
 function link(to,port,from){
   act(m=>{const n=m.nodes.find(n=>n.id===to);if(from)n.inputs[port]=from;else delete n.inputs[port]},from?'连接材质引脚':'断开材质引脚')
 }
 function toolbar(){
   if(current().parent)return cmd('miHierarchy','git-fork','层次结构','层次结构')+cmd('wdMat:'+current().parent,'external-link','打开父材质','父材质')+cmd('miCreate:'+current().id,'plus','创建子材质实例','创建子实例')+cmd('mgAssign','check','应用到选中的关卡对象','应用到选择')
   return cmd('vfxShelf','library','浏览特效资源','特效资源')+cmd('miCreate:'+current().id,'disc','创建材质实例','创建实例')+cmd('mgApply','badge-check','应用并保存','应用')+cmd('mgFit','scan','适配整个图表','适配')+cmd('mgMenu','plus','添加表达式','添加表达式')+cmd('mgPalette','list-tree','调色板','调色板',open?'blue':'')+cmd('mgStats','table-2','统计数据','统计数据',stats?'blue':'')+cmd('mgPreview','eye',preview?'停止预览节点':'开始预览节点',preview?'停止预览':'预览节点',preview?'blue':'')+cmd('mgAssign','check','应用到选中的关卡对象','应用到选择')
 }
 function details(){
  if(current().parent)return ''
  const m=current(),n=node(),t=n.type
  const sel=(k,title,o,v=m[k])=>`<div class="wdField"><span>${title}</span><select aria-label="${title}" data-mat="${k}">${options(o,v)}</select></div>`
  const field=(k,l,v,type='text')=>`<div class="wdField"><span>${esc(l)}</span><input type="${type}" data-mat="${k}" aria-label="${esc(l)}" step="any" value="${esc(v)}"></div>`
  const input=(n,k)=>n.type==='TextureSample'?sel(k,'纹理',Object.fromEntries([['','无'],...st.p.production.assets.filter(a=>a.kind==='texture').map(a=>[a.id,esc(a.name)])]),n.value):field(k,n.type==='Output'?'':n.name,n.value,['Color','VectorParameter'].includes(n.type)?'color':'number')
  const defaults={...materialDefaults(n),...n.constants}
  const constants=Object.entries(defaults).map(([k,v])=>field('const:'+n.id+':'+k,labelPort(k),v,'number')).join('')
  const functionField=t==='MaterialFunctionCall'?sel('fn','材质函数',Object.fromEntries(Object.keys(materialFunctions).map(k=>[k,k])),n.fn||'MakeFloat2'):''
  const showValue=['Color','VectorParameter','Scalar','Parameter','TextureSample','Noise','Time','RadialGradient','ComponentMask'].includes(t)
  const scope=expressionClass(t),native=fieldsFor(scope)
  const param=(n,k,def)=>getNative(n,expressionClass(n.type),k,def)
  const params=m.nodes.filter(n=>['Parameter','VectorParameter','TextureSample'].includes(n.type)).sort((a,b)=>param(a,'Group','None').localeCompare(param(b,'Group','None'))||param(a,'SortPriority',32)-param(b,'SortPriority',32))
  const grouped=params.map((p,i)=>{
   const g=param(p,'Group','None'),min=param(p,'SliderMin',0),max=param(p,'SliderMax',0)
   return (!i||param(params[i-1],'Group','None')!==g?`<div class="stageStrip">${esc(g==='None'?'全局参数':g)}</div>`:'')+input(p,'node:'+p.id)+(p.type==='Parameter'&&max>min?`<input class="ddSlider" type="range" min="${min}" max="${max}" step="any" value="${p.value}" aria-label="${esc(p.name)} 滑块" data-mat="node:${p.id}">`:'')
  }).join('')
  const nativeFields=t==='Output'?api.details.render(m,'Material',{material:m.id}):api.details.render(n,scope,{material:m.id,node:n.id},{omit:t==='Constant4Vector'?['Constant']:[]})
  const legacyValue=showValue&&!native.some(f=>f.prop==='value')&&t!=='ComponentMask'?input(n,'node:'+n.id):''
  const legacyConstants=native.some(f=>f.constant)?'':constants
  return `<div class="dockTitle">${[['details','细节'],['params','参数默认值'],['overview','材质概览']].map(([k,n])=>cmd('mgTab:'+k,'',n,n,tab===k?'sel':'')).join('')}</div>
  <div class="scroll mgDetails">${tab==='params'?grouped||'<p class="wdNote">添加参数节点后在此编辑。</p>':tab==='overview'?m.nodes.map(n=>cmd('mgSelect:'+n.id,'square-function',n.name,esc(label(n))+' · '+esc(n.name),'moduleItem')).join(''):`
   <div class="stageStrip">${esc(label(n))}</div>
   ${t==='Output'?field('name','名称',m.name)+nativeFields:
    (native.some(f=>f.prop==='name')?'':field('nodeName','节点名称',n.name))+functionField+legacyValue+legacyConstants+nativeFields+(t==='TextureSample'?cmd('wdImport','file-up','导入纹理','导入纹理')+cmd('vfxPick:'+n.id,'library','从特效资源替换纹理','特效贴图'):'')+cmd('mgDelete','trash-2','删除所选节点','删除节点')+cmd('mgSelect:'+m.nodes.find(n=>n.type==='Output').id,'disc','材质属性','材质属性')}`}
   </div>`
 }
 function fit(){
  const box=$('#mgCanvas');if(!box)return
  const list=current().nodes
  if(!box.clientWidth||!list.length)return
  const sizes=new Map($$('.mgNode').map(el=>[el.dataset.node,[el.offsetWidth,el.offsetHeight]]))
  autoFit=true
  const x=Math.min(...list.map(n=>n.x)),y=Math.min(...list.map(n=>n.y))
  const width=Math.max(...list.map(n=>n.x+(sizes.get(n.id)?.[0]||0)))-x,height=Math.max(...list.map(n=>n.y+(sizes.get(n.id)?.[1]||0)))-y
  pan.z=fitZoom(box.clientWidth-40,box.clientHeight-10,width,height)
  pan.x=(box.clientWidth-width*pan.z)/2-x*pan.z;pan.y=(box.clientHeight-height*pan.z)/2-y*pan.z
  transform()
 }
 function transform(){
   const board=$('#mgNodes')
   if(!board)return
   board.style.transform=`translate(${pan.x}px,${pan.y}px) scale(${pan.z})`
   $('#mgCanvas').style.setProperty('--mgX',pan.x+'px');$('#mgCanvas').style.setProperty('--mgY',pan.y+'px')
   $('#mgCanvas').style.backgroundPosition=pan.x+'px '+pan.y+'px';$('#mgCanvas').style.setProperty('--mgStep',pan.z*16+'px')
   if($('#mgZoom'))$('#mgZoom').textContent=zoomAt(pan.z).label||Math.round(pan.z*100)+'%'
 }
 function connections(add=''){
  const board=$('#mgNodes')
  if(!board||!types)return
  const rect=board.getBoundingClientRect(),outputs=new Map(),paths=[]
  const center=el=>{
   const r=el.getBoundingClientRect()
   return [(r.left+r.width/2-rect.left)/pan.z,(r.top+r.height/2-rect.top)/pan.z]
  }
  for(const el of board.querySelectorAll('[data-source]'))outputs.set(el.dataset.source,center(el))
  const nodes=new Map(current().nodes.map(n=>[n.id,n]))
  for(const el of board.querySelectorAll('[data-port]')){
   const {to,port}=el.dataset,n=nodes.get(to),id=n?.inputs[port],a=outputs.get(id)
   if(!a)continue
   const b=center(el),color=types.input(n,port)
   paths.push(`<path data-from="${esc(id)}" data-end="${esc(to+':'+port)}" style="stroke:${color.hex};stroke-width:${wireWidth(color)}" d="${wire(...a,...b)}"/>`)
  }
  $('#mgLinks').innerHTML=paths.join('')+add
 }
 function palette(){
   const el=$('#mgLibrary')
   el.hidden=!open
   if(!open)return
   el.classList.toggle('mgFloat',!!popup)
   el.removeAttribute('style')
   const groups={}
   for(const k of Object.keys(operations)){
    if(k==='Output'||(pending?.source&&!nodePorts({type:k}).length))continue
    const g=category(k);(groups[g]??=[]).push(k)
   }
   el.innerHTML=`<div class="dockTitle"><b>${popup?'添加材质表达式':'调色板'}</b><div class="grow"></div>${cmd('mgPalette','x','收起调色板')}</div><label class="searchline">${icon('search',14)}<input placeholder="搜索" aria-label="搜索表达式" value="${esc(query)}"></label><div class="scroll">${Object.entries(groups).map(([g,list])=>`<details open class="mgGroup"><summary>${esc(g)}</summary>${list.sort().map(k=>cmd('mgAdd:'+k,'square-function',label({type:k}),esc(label({type:k}))+'<small>'+esc(bindings[k]||'')+'</small>','moduleItem')).join('')}</details>`).join('')}</div>`
   if(popup){
    const r=$('#wdGraph').getBoundingClientRect()
    el.style.left=clamp(popup[0]-r.left,1,r.width-el.offsetWidth-1)+'px'
    el.style.top=clamp(popup[1]-r.top,1,r.height-el.offsetHeight-1)+'px'
   }
   const f=()=>{
    for(const i of $$('#mgLibrary .moduleItem'))i.hidden=!i.textContent.toLowerCase().replaceAll(' ','').includes(query.toLowerCase().replaceAll(' ',''))
    for(const g of $$('#mgLibrary details')){g.hidden=!g.querySelector('button:not([hidden])');if(query)g.open=true}
   }
   const input=$('#mgLibrary input')
   input.oninput=e=>{query=e.target.value;f()}
   input.onkeydown=e=>{
    if(e.key==='Escape'){closePalette();e.stopPropagation()}
    if(e.key==='Enter'){e.stopPropagation();el.querySelector('button.moduleItem:not([hidden])')?.click()}
   };f()
 }
 function previewNode(id){
  const n=current().nodes.find(n=>n.id===id)
  if(!preview&&(!n||n.type==='Output'))throw Error('请选择材质表达式')
  preview=preview===id||!n||n.type==='Output'?'':id;sync()
 }
 function nodeMenu(n,e){
  selected=n.id;tab='details';$('#wdInspector').innerHTML=details();api.details.refresh()
  for(const el of $$('.mgNode'))el.classList.toggle('picked',el.dataset.node===n.id)
  const anchor={getBoundingClientRect:()=>({left:e.clientX,bottom:e.clientY,top:e.clientY})}
  menu([label(n),n.type!=='Output'&&['mgPreview','eye',preview===n.id?'停止预览节点':'开始预览节点   Shift+Space'],convert[n.type]&&['mgConvert','replace',n.type.includes('Parameter')?'转换为常量':'转换为参数'],['mgBreak','unlink','断开所有链接'],n.type!=='Output'&&['mgDup','copy','复制   Ctrl+D'],n.type!=='Output'&&['mgDelete','trash-2','删除   Delete']],anchor)
 }
 function nodeHTML(n,m){
  const end=n.type==='Output',t=n.type,[font,second]=graphTitle(n,m),tone=titleColor(n,n.id===preview)
  const d={...materialDefaults(n),...n.constants},open=previewOpen(n)
  const {rows,previewSide}=pinRows(n)
  const caption=`<div class="mnTitle"><div class="mnSpill" style="filter:url(#mn-${tone.slice(1)})"></div><span>${esc(font)}</span>${end?'':cmd('mgExpand:'+n.id,open?'chevron-up':'chevron-down',(open?'折叠':'展开')+'预览 · '+font,'','mnArrow')}</div>`
  const thumb=!end&&open?`<div class="mnThumb"><canvas width="128" height="128" aria-label="${esc(font)} 节点预览" data-mn-preview="${esc(n.id)}"></canvas></div>`:''
  const keys=end?visiblePorts(m):nodePorts(n)
  const left=keys.map(k=>{
   const linked=!!n.inputs[k],disabled=end&&!portEnabled(m,k)
   const tint=types.input(n,k).hex,tip=end&&!renderedPorts.includes(k)?'仅显示 UE 接口，网页尚未实现此着色路径':disabled?'当前材质设置下不启用':k
   const name=end&&m.shading==='clearcoat'?({custom0:'透明涂层',custom1:'透明涂层粗糙度'})[k]||labelPort(k):end&&m.shading==='cloth'&&k==='custom0'?'布料':labelPort(k)
   return `<div class="mnInput ${disabled?'mnMuted':''}" title="${esc(tip)}"><i class="mnPin ${linked?'linked':''}" style="--pin:${tint}" title="${esc(tip)}" data-to="${n.id}" data-port="${esc(k)}" ${disabled&&!linked?'data-disabled="true"':''}></i><span>${esc(name)}</span>${!linked&&Object.hasOwn(d,k)?`<input type="number" step="any" aria-label="${esc(font)} ${k}" data-mat="const:${n.id}:${k}" value="${d[k]}">`:''}</div>`
  }).join('')
  const right=end?'':rows.map(({name,suffix})=>{
   const id=n.id+suffix,tint=({'.r':'#ff0000','.g':'#00ff00','.b':'#0000ff','.a':'var(--sl-AlphaPinColor)'})[suffix]||types.output(id).hex
   return `<div class="mnOutput"><span>${esc(name)}</span><i class="mnPin output ${used.has(id)?'linked':''}" style="--pin:${tint}" data-source="${id}" title="${esc(name||suffix.slice(1).toUpperCase()||'输出')}"></i></div>`
  }).join('')
  return `<div class="mgNode ${n.id===selected?'picked':''} ${n.id===preview?'previewing':''}" data-node="${n.id}" style="left:${n.x}px;top:${n.y}px;--tone:${tone}">
   <div class="ddDesc">${esc(getNative(n,expressionClass(t),'Desc',''))}</div>${caption}
   ${second?`<div class="mnSub">${esc(second)}</div>`:''}
   <div class="mnColumns"><div>${left}${previewSide==='left'?thumb:''}</div><div>${right}${previewSide==='right'?thumb:''}</div></div>${previewSide==='under'?thumb:''}
   ${n.id===preview?'<span class="mgPreviewing">正在预览</span>':''}</div>`
 }
 function draw(){
   const m=current(),reset=last!==m.id
   if(m.parent){watching?.disconnect();preview='';last='';$('#wdGraph').innerHTML=instanceEditor(api,m);return}
   types=pinTypes(m);used=new Set(m.nodes.flatMap(n=>Object.values(n.inputs)))
   if(!m.nodes.some(n=>n.id===selected))selected=m.nodes.find(n=>n.type==='Output').id
   if(reset){last=m.id;selected=m.nodes.find(n=>n.type==='Output').id;preview='';closePalette()}
   const box=$('#wdGraph')
   if(!m.nodes.some(n=>n.id===preview))preview=''
   const count=m.nodes.reduce((a,b)=>a+Object.keys(b.inputs).length,0)
   box.innerHTML=`<div id="mgCanvas"><div id="mgNodes"><svg width="0" height="0" class="mnFilters"><defs>${[...new Set(m.nodes.map(n=>titleColor(n,n.id===preview)))].map(tintFilter).join('')}</defs></svg><svg id="mgLinks"></svg>${m.nodes.map(n=>nodeHTML(n,m)).join('')}</div><div class="mgWater">材质</div><div id="mgZoom"></div></div>
    <div id="mgLibrary"></div><button data-act="mgPalette" id="mgSide">调色板</button>
    ${stats?`<section class="mgStats"><div class="dockTitle"><b>${icon('table-2',14)}统计数据</b><span class="grow"></span>${cmd('mgStats','x','关闭统计')}</div><div class="scroll">表达式　${m.nodes.length}<br>连接　${count}<br>纹理采样　${m.nodes.filter(n=>n.type==='TextureSample').length}<br>着色模型　${m.shading==='lit'?'Default Lit':'Unlit'}<br>混合模式　${m.blend}</div></section>`:''}`
   const surface=$('#mgCanvas'),local=e=>[(e.clientX-surface.getBoundingClientRect().x-pan.x)/pan.z,(e.clientY-surface.getBoundingClientRect().y-pan.y)/pan.z]
   surface.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-swarmfx-texture')){e.preventDefault();e.dataTransfer.dropEffect='copy'}}
   surface.ondrop=e=>{
    const key=e.dataTransfer.getData('application/x-swarmfx-texture')
    if(!key)return
    e.preventDefault();e.stopPropagation()
    api.desk.dropTexture(key,local(e).map(v=>Math.round(v/16)*16))
   }
   if(reset||autoFit)fit();else transform()
   watching?.disconnect();watching?.observe(surface)
   for(const el of $$('.mgNode'))watching?.observe(el)
   surface.onpointerover=e=>{
    const pin=e.target.closest('.mnPin');if(!pin)return
    for(const path of $$('#mgLinks path'))path.classList.toggle('dimWire',pin.dataset.source?path.dataset.from!==pin.dataset.source:path.dataset.end!==pin.dataset.to+':'+pin.dataset.port)
   }
   surface.onpointerout=e=>{if(e.target.closest('.mnPin'))for(const path of $$('#mgLinks .dimWire'))path.classList.remove('dimWire')}
   connections();palette()
   surface.onwheel=e=>{e.preventDefault();autoFit=false;const [x,y]=local(e),z=wheelZoom(pan.z,Math.sign(-e.deltaY),e.ctrlKey);pan.x+=x*(pan.z-z);pan.y+=y*(pan.z-z);pan.z=z;transform()}
   surface.oncontextmenu=e=>{
    e.preventDefault()
    if(e.target.dataset.port){link(e.target.dataset.to,e.target.dataset.port,null);return}
    if(context){context=false;return}
    const n=m.nodes.find(v=>v.id===e.target.closest('[data-node]')?.dataset.node)
    if(n)nodeMenu(n,e);else spawnAt(e,local)
   }
   surface.onpointermove=e=>{hovered=e.target.closest('[data-node]')?.dataset.node||''}
   surface.onpointerleave=()=>{hovered=''}
   surface.onpointerdown=e=>{
    if(e.target.closest('input,button'))return
    if(e.target.dataset.disabled){toast(e.target.title);return}
    e.preventDefault()
    if(popup)closePalette()
    const pin=e.target.dataset,el=e.target.closest('[data-node]'),item=m.nodes.find(v=>v.id===el?.dataset.node)
    if(e.button===2){
     context=false;const {x,y}=pan
     drag(ev=>{if(Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)>4){autoFit=false;context=true;pan.x=x+ev.clientX-e.clientX;pan.y=y+ev.clientY-e.clientY;transform()}})
     return
    }
    if(!item&&e.button===0&&held){where=local(e);add(held);return}
    if(pin.source||pin.port){
      if(e.altKey&&pin.source){act(m=>{for(const n of m.nodes)for(const [k,v] of Object.entries(n.inputs))if(v===pin.source)delete n.inputs[k]},'断开输出连接');return}
      if(e.altKey&&pin.port){link(pin.to,pin.port,null);return}
      if(pin.port&&source){const prev=source;source='';link(pin.to,pin.port,prev);return}
      const [x,y]=local(e)
      let moved=false
      drag(ev=>{moved=true;const [a,b]=local(ev);connections(`<path class="live" d="${pin.source?wire(x,y,a,b):wire(a,b,x,y)}"/>`)},ev=>{
        connections()
        const p=document.elementFromPoint(ev.clientX,ev.clientY)?.dataset
        if(p?.disabled){toast('该输入在当前材质设置下不启用');return}
        if(pin.source&&p?.port)link(p.to,p.port,pin.source)
        else if(pin.port&&p?.source)link(pin.to,pin.port,p.source)
        else if(moved&&document.elementFromPoint(ev.clientX,ev.clientY)?.closest('#mgCanvas'))spawnAt(ev,local,{to:pin.to,port:pin.port,source:pin.source})
        else if(!moved&&pin.source){source=pin.source;toast('选择目标输入引脚');return}
        source=''
      })
    }else if(item&&e.button===0){
      source='';selected=item.id;tab='details'
      for(const other of $$('.mgNode'))other.classList.toggle('picked',other===el)
      $('#wdInspector').innerHTML=details();api.details.refresh()
      drag(ev=>{
       autoFit=false
       const snap=v=>ev.altKey?Math.round(v):Math.round(v/16)*16
       dragged={...item,x:snap(item.x+(ev.clientX-e.clientX)/pan.z),y:snap(item.y+(ev.clientY-e.clientY)/pan.z)}
       el.style.left=dragged.x+'px';el.style.top=dragged.y+'px';connections()
      },()=>{if(dragged){const a=dragged;dragged=null;act(m=>Object.assign(m.nodes.find(n=>n.id===selected),{x:a.x,y:a.y}),'移动表达式')}})
    }else{source='';selected=m.nodes.find(n=>n.type==='Output').id;$('#wdInspector').innerHTML=details();api.details.refresh();for(const o of $$('.mgNode'))o.classList.remove('picked');const {x,y}=pan;drag(v=>{autoFit=false;pan.x=x+v.clientX-e.clientX;pan.y=y+v.clientY-e.clientY;transform()})}
   }
 }
 document.addEventListener('change',ev=>{
  const t=ev.target,k=t.dataset.mat
  if(!k)return
  const value=t.type==='number'||t.type==='range'?+t.value:t.type==='checkbox'?t.checked:t.value
  try{act(m=>{
   if(k.startsWith('const:')){
    const [,id,p]=k.split(':'),n=m.nodes.find(n=>n.id===id)
    if(({Power:'Exp',Fresnel:'Exponent',Add:'B',Multiply:'B',Divide:'B',Subtract:'B',Panner:'SpeedX'})[n.type]===p)n.value=value
    else (n.constants??={})[p]=value
   }
   else if(k==='fn'){const n=m.nodes.find(n=>n.id===selected);n.fn=value;for(const p of Object.keys(n.inputs))if(!nodePorts(n).includes(p))delete n.inputs[p]}
   else if(k.startsWith('node:'))m.nodes.find(n=>n.id===k.slice(5)).value=value
   else if(k==='nodeName')m.nodes.find(n=>n.id===selected).name=value
   else m[k]=value
  },'材质属性')}catch(e){toast(e.message);sync()}
 })
 function handle(op,k,x,anchor){
  switch(op){
   case 'mgExpand':{const n=current().nodes.find(n=>n.id===k);if(n){expanded.set(current().id+'|'+k,!previewOpen(n));sync()}break}
   case 'mgAdd':add(k);break
   case 'mgDelete':remove();break
   case 'mgSelect':selected=k;tab='details';sync();break
   case 'mgTab':tab=k;sync();break
   case 'mgPalette':if(open)closePalette();else{open=true;palette()}break
   case 'mgMenu':closePalette();open=true;palette();$('#mgLibrary input').focus();break
   case 'mgFit':fit();break
   case 'mgStats':stats=!stats;sync();fit();break
   case 'mgDup':duplicate(node());break
   case 'mgPreview':previewNode(selected);break
   case 'mgBreak':act(m=>{for(const n of m.nodes)for(const [p,v] of Object.entries(n.inputs))if(n.id===selected||base(v)===selected)delete n.inputs[p]},'断开所有链接');break
   case 'mgConvert':act(m=>{
     const n=m.nodes.find(n=>n.id===selected),type=convert[n.type]
     if(!type)return
     if(type==='Color'){delete n.constants;for(const dest of m.nodes)for(const [p,v] of Object.entries(dest.inputs))if(v===n.id+'.a')delete dest.inputs[p]}
     if(n.name===n.type)n.name=type
     delete n.ue
     n.type=type
   },'转换材质参数');break
   case 'mgAssign':{
     const id=api.desk.info().selected,a=st.p.production.levels.find(l=>l.id===st.p.production.level).actors.find(a=>a.id===id)
     if(!a||!['floor','plane','cube','sphere','cone','cylinder','ring','model','rig','fx'].includes(a.kind))throw Error('在关卡中选中网格体或 Niagara 实例')
     apply([{op:'actor',id,values:{material:current().id}}],'分配材质');toast('已应用到 '+a.name);break
   }
   case 'mgApply':checkMaterial(current());api.run('save');break
   default:return false
  }
  return true
 }
 function keyboard(e){
  if(current().parent)return false
  const ctrl=e.ctrlKey||e.metaKey,k=e.key.toUpperCase()
  if(k==='ESCAPE'&&open){closePalette();return true}
  if(ctrl){
   if(k==='D')duplicate(node())
   else if(k==='C')clip=clone(node())
   else if(k==='V')duplicate(clip)
   else return false
   return true
  }
  if(e.code==='Space'){if(e.shiftKey)previewNode(hovered||selected);else sync();return true}
  const key=(e.shiftKey?'Shift+':'')+k
  if(Object.hasOwn(materialShortcuts,key)&&!e.altKey){held=materialShortcuts[key];return true}
  return false
 }
 window.addEventListener('keyup',()=>{held=''})
 window.addEventListener('blur',()=>{held=''})
 function reset(){
  last=preview=source='';selected='out';tab='details';dragged=null
  expanded.clear();closePalette();autoFit=true
 }
 return {toolbar,details,draw,handle,add,current,renderGraph,keyboard,reset,inspect:()=>({selected,preview,zoom:pan.z})}
}
