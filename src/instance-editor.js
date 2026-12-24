import {parametersOf} from './instances.js'
import {getNative,expressionClass} from './detail-model.js'
import {esc,cmd,options,icon} from './ui.js'
export function instanceEditor(api,m){
 const world=api.st.p.production,list=world.materials,base=list.find(x=>x.id===m.parent)
 const chain=[]
 for(let t=m;t;t=list.find(x=>x.id===t.parent))chain.unshift(t)
 const groups=new Map()
 for(const n of parametersOf(m)){
  const g=getNative(n,expressionClass(n.type),'Group','None')
  const key=g!=='None'&&g?g:({Parameter:'Scalar Parameter Values',VectorParameter:'Vector Parameter Values',TextureSample:'Texture Parameter Values'})[n.type]
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(n)
 }
 const field=(n)=>{
  const on=Object.hasOwn(m.overrides,n.id),v=esc(n.value),label=esc(n.name)
  const attrs=`data-mi-value="${n.id}" aria-label="${label}" ${on?'':'disabled'}`
  const input=n.type==='TextureSample'?`<select ${attrs}>${options({'':'无',...Object.fromEntries(world.assets.filter(x=>x.kind==='texture').map(x=>[x.id,x.name]))},n.value)}</select>`:`<input type="${n.type==='Parameter'?'number':'color'}" step="any" value="${v}" ${attrs}>`
  return `<div class="miParam ddRow" data-mi-search="${label}"><label><input type="checkbox" data-mi-toggle="${n.id}" aria-label="覆盖 ${label}" ${on?'checked':''}>${label}</label><div class="ddValue">${input}</div>${on?cmd('miReset:'+n.id,'rotate-ccw','恢复父材质值'):''}</div>`
 }
 const priority=n=>getNative(n,expressionClass(n.type),'SortPriority',32)
 const parent=`<div class="miInfo"><label>名称<input data-mi-field="name" maxlength="128" value="${esc(m.name)}"></label><label>父材质<select data-mi-field="parent">${options(Object.fromEntries(list.filter(x=>x!==m).map(x=>[x.id,x.name])),base.id)}</select></label>${cmd('wdMat:'+base.id,'external-link','打开父材质','打开父材质')}</div>`
 const editor=`<div class="dockTitle"><b>${icon('pen-line',14)}细节</b></div><div class="miPanel scroll"><label class="searchline">${icon('search',14)}<input type="search" placeholder="搜索" aria-label="搜索实例参数" id="miSearch"></label>${[...groups].map(([g,nodes])=>`<details class="wdGroup" open><summary>${icon('chevron-down',13)}${esc(g)}</summary>${nodes.sort((a,b)=>priority(a)-priority(b)).map(field).join('')}</details>`).join('')||'<div class="wdNote">父材质没有可覆盖的参数。</div>'}<details class="wdGroup" open><summary>${icon('chevron-down',13)}常规</summary>${parent}</details></div>`
 const details=`<div class="dockTitle"><b>父级层次结构</b></div><div class="miTree scroll">${chain.map((x,i)=>`<div style="padding-left:${i*14}px">${cmd('wdMat:'+x.id,'disc',x.name,esc(x.name),x===m?'sel':'')}</div>`).join('')}</div>`
 return {editor,details}
}
export function bindInstance(root,api,current){
 root.addEventListener('change',e=>{
  const el=e.target,{miField,miValue,miToggle}=el.dataset
  if(!miField&&!miValue&&!miToggle)return
  const m=current(),node=miToggle||miValue
  const action=miField?{op:'materialInstance',id:m.id,[miField]:el.value}:{op:'materialOverride',id:m.id,node,reset:!!miToggle&&!el.checked,value:miToggle?m.nodes.find(x=>x.id===node).value:el.type==='number'?el.valueAsNumber:el.value}
  try{api.apply([action],'编辑材质实例')}catch(err){api.toast(err.message);api.desk.sync()}
 })
 root.addEventListener('input',e=>{
  if(e.target.id==='miSearch')for(const el of root.querySelectorAll('[data-mi-search]'))el.hidden=!el.dataset.miSearch.toLowerCase().includes(e.target.value.toLowerCase())
 })
}
