import {cmd,esc,icon} from './ui.js'
import {folders,masters,variants,textures,materialId,materialByKey,textureByKey} from './vfx-catalog.js'
import {bytesFor} from './vfx-media.js'
import {libraryPreview} from './vfx-materials.js'

const sections={masters:'母材质',variants:'材质实例',...folders}
const library=[...masters,...variants,...textures]
const sectionOf=m=>m.folder||(m.parent?'variants':'masters')
const previews=new Map()
async function loadImage(el){
 try{
  const key=el.dataset.png
  if(!previews.has(key)){
   const bytes=await bytesFor(key)
   if(!previews.has(key))previews.set(key,URL.createObjectURL(new Blob([bytes],{type:'image/png'})))
  }
  if(el.isConnected)el.src=previews.get(key)
 }catch(e){el.alt='加载失败，切换分组重试';el.title=e.message}
}
export function searchVfx(section,query){
 const terms=query.trim().toLowerCase().split(/\s+/)
 return library.filter(m=>{
  if(!query.trim())return sectionOf(m)===section
  const label=[m.title,m.name,m.parent,m.description,m.tags,m.source,sections[sectionOf(m)]].join(' ').toLowerCase()
  return terms.every(t=>label.includes(t))
 })
}
export function shelfState(section='masters',node){
 return {section,node,query:'',key:'',scroll:0,sideScroll:0}
}
export function renderVfx(panel,state,env){
 const {menu,mode,actor,emitter,graph,render,run}=env
 const choices=m=>{
  const op='vfxUse:'+m.key+':'
  if(!m.folder)return [[op+'open','external-link','打开并编辑'],...(actor?[[op+'assign','check','应用到 '+actor.name]]:[]),[op+'material','folder-plus','添加到工程']]
  const rows=[[op+'texture','folder-plus','添加到工程'],[op+'sprite','atom','用于 '+emitter.name]]
  if(mode==='niagara')rows.reverse()
  if(mode==='material'){
   if(!graph.parent)rows.unshift([op+'sample','plus','创建纹理采样'])
   const target=graph.nodes.find(n=>n.id===state.node&&n.type==='TextureSample')
   if(target)rows.unshift([op+'replace','replace','替换 '+target.name])
  }
  return rows
 }
 const nav=Object.entries(sections).map(([k,label])=>`<button data-section="${k}">${icon(k==='masters'?'disc':k==='variants'?'git-fork':'folder',14)}${label}<small>${library.filter(m=>sectionOf(m)===k).length}</small></button>`).join('')
 panel.oncontextmenu=null
 panel.innerHTML=`<div class="wdBar fxToolbar">${cmd('vfxBack','arrow-left','返回工程内容','工程内容')}<i class="sep"></i>${icon('library',15)}<b>特效资源</b><span class="fxCount"></span><label class="searchline">${icon('search',14)}<input type="search" placeholder="搜索全部资源" aria-label="搜索全部特效资源" value="${esc(state.query)}"></label><div class="grow"></div><div class="fxActions"></div>${cmd('wdDrawer:none','x','关闭内容侧滑菜单')}</div>
 <div class="fxBrowser"><div class="fxNav scroll">${nav}</div><div class="wdAssets scroll fxGrid"></div></div>`
 const grid=panel.querySelector('.fxGrid'),side=panel.querySelector('.fxNav'),search=panel.querySelector('input')
 let results,observer
 function select(key){
  state.key=key
  const m=materialByKey.get(key)||textureByKey.get(key)
  for(const el of grid.querySelectorAll('[data-vfx]'))el.setAttribute('aria-pressed',String(el.dataset.vfx===key))
  const actions=panel.querySelector('.fxActions')
  actions.innerHTML=m?choices(m).map(([op,ic,title],i)=>cmd(op,ic,title,esc(title),i?'':'blue')).join(''):''
 }
 function draw(){
  observer?.disconnect()
  results=searchVfx(state.section,state.query)
  for(const b of side.children)b.classList.toggle('selected',!state.query&&b.dataset.section===state.section)
  panel.querySelector('.fxCount').textContent=results.length+' 项'
  grid.innerHTML=results.map(m=>{
   const info=m.folder?m.size+'² · '+m.channel+' · '+m.source:m.parent?'实例 · '+m.parent:'母材质 · '+m.key
   const title=[m.name,m.title,info,m.description||m.tags].join('\n')
   const media=m.folder?`<img draggable="false" data-png="${m.key}" alt="${m.title}">`:`<canvas data-thumb="mat" data-key="${materialId(m.key)}" width="192" height="192" aria-label="${m.title}"></canvas>`
   return `<button type="button" class="wdTile" data-vfx="${m.key}" draggable="${!!m.folder}" title="${esc(title)}"><span style="--tint:${m.folder?'#cb6666':'#70bd45'}">${media}</span><b>${esc(m.title)}</b><small>${esc(m.folder?m.size+'² · '+m.channel:m.name)}</small></button>`
  }).join('')||'<div class="wdNote">没有匹配的特效资源</div>'
  select(results.find(m=>m.key===state.key)?.key||results[0]?.key||'')
  grid.scrollTop=state.scroll
  if(grid.querySelector('canvas'))render(grid,libraryPreview())
  observer=new IntersectionObserver(entries=>{
   if(!grid.isConnected){observer.disconnect();return}
   for(const e of entries)if(e.isIntersecting){observer.unobserve(e.target);loadImage(e.target)}
  },{root:grid,rootMargin:'150px'})
  for(const el of grid.querySelectorAll('img'))observer.observe(el)
 }
 side.scrollTop=state.sideScroll
 side.onscroll=()=>{state.sideScroll=side.scrollTop}
 grid.onscroll=()=>{state.scroll=grid.scrollTop}
 side.onclick=e=>{
  const button=e.target.closest('[data-section]')
  if(!button)return
  state.section=button.dataset.section;state.query=search.value='';state.scroll=0;draw()
 }
 search.oninput=()=>{state.query=search.value;state.scroll=0;draw()}
 grid.onclick=e=>{const el=e.target.closest('[data-vfx]');if(el)select(el.dataset.vfx)}
 grid.ondblclick=e=>{
  const el=e.target.closest('[data-vfx]')
  if(el)run(choices(results.find(m=>m.key===el.dataset.vfx))[0][0],el)
 }
 grid.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();grid.ondblclick(e)}}
 grid.oncontextmenu=e=>{
  const el=e.target.closest('[data-vfx]')
  if(!el)return
  e.preventDefault();select(el.dataset.vfx)
  const m=results.find(m=>m.key===state.key)
  menu([m.name,...choices(m),'-',m.folder?['vfxUse:'+m.key+':download','download','下载原始 PNG']:['vfxUse:'+m.key+':instance','plus','创建材质实例']],{getBoundingClientRect:()=>({left:e.clientX,top:e.clientY,bottom:e.clientY})})
 }
 grid.ondragstart=e=>{
  const key=e.target.closest('[data-vfx]')?.dataset.vfx
  if(!textureByKey.has(key))return
  e.dataTransfer.effectAllowed='copy'
  e.dataTransfer.setData('application/x-swarmfx-texture',key)
 }
 draw()
 return ()=>observer?.disconnect()
}
