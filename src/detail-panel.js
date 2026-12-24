import widgets from './widget-profile.json' with {type:'json'}
import {asHSV,fromHSV} from './grade-math.js'
import {gradeVector,gradeWidget,swatch} from './grade-controls.js'
import {cmd,esc,icon,options} from './ui.js'
import {animatable} from './authoring.js'
import {fieldsFor,readable} from './detail-model.js'
import {canEdit,visibleField,valuesFor,choiceName,previewable,nativePatch} from './detail-rules.js'

const offsetFor=depth=>widgets.rows.offsets[3-Math.abs(3-depth%6)]
function spinFill(f,n){
 const lo=f.UIMin??f.ClampMin,hi=f.UIMax??f.ClampMax
 return Number.isFinite(lo)&&Number.isFinite(hi)&&hi>lo?Math.min(100,Math.max(0,100*(n-lo)/(hi-lo))):0
}
const num=v=>+v.toFixed(6)
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const unitFor=(f,v)=>f.Units||({Temperature:'K',Intensity:({CANDELAS:'cd',LUMENS:'lm',EV:'EV100',NITS:'cd/m²'})[v.IntensityUnits]||(f.scope==='DirectionalLightComponent'?'lux':''),InnerConeAngle:'°',OuterConeAngle:'°',CurrentFocalLength:'mm','Filmback.SensorWidth':'mm','Filmback.SensorHeight':'mm'})[f.key]||''
const tag=(k,n,ic,cls='')=>`<button type="button" class="ddBtn ${cls}" data-dd-btn="${esc(k)}" aria-label="${esc(n)}" title="${esc(n)}">${icon(ic,13)}</button>`
const normalize=v=>v.toLowerCase().replace(/[\s_-]/g,'')
const isAsset=s=>s==='AnimSequence'||s==='SkeletalMesh'||s.startsWith('Material')
const initialOpen=new Set(['Light','Mobility','Material','MaterialExpression','Animation','RootMotion','Current Camera Settings','ExponentialHeightFogComponent','PostProcessVolumeSettings','Lens|Bloom','Lens|Exposure','Rendering','Performance','Mesh'])
export function detailPanel(api,commit,preview){
 const root=document.getElementById('desk'),groups=new Map(),advanced=new Set(),contexts=new Map(),queries=new Map(),modified=new Set()
 const wheels=new Set()
 let width=42,display='RGB'
 const context=el=>contexts.get(el.closest('[data-dd-scope]')?.dataset.ddScope)
 function input(f,v,enabled,aria=f.label){
  const value=v[f.key],attr=`data-dd="${esc(f.key)}" aria-label="${esc(aria)}" ${enabled?'':'disabled'}`
  const number=(n,i)=>`<input type="number" style="--filled:${spinFill(f,n)}%" ${attr} ${i==null?'':`data-dd-part="${i}" aria-description="${'XYZW'[i]}"`} step="${/^u?int/.test(f.type)?1:'any'}" value="${num(n)}" ${f.prop?`data-dd-prop="${f.prop}"`:''} ${f.ClampMin!=null?`min="${f.ClampMin}"`:''} ${f.ClampMax!=null?`max="${f.ClampMax}"`:''}>`
  if(f.kind==='number')return number(value)+`<small>${esc(unitFor(f,v))}</small>`
  if(f.kind==='boolean')return `<input type="checkbox" ${attr} ${value?'checked':''}>`
  if(f.kind==='color')return `<input type="color" ${attr} value="${esc(value)}">`
  if(f.kind==='enum'){
   if(f.key==='Mobility')return `<div class="ddSegments">${['STATIC','STATIONARY','MOVABLE'].filter(x=>f.choices.includes(x)).map(k=>`<button type="button" ${attr} data-dd-choice="${k}" aria-pressed="${value===k}" aria-description="${choiceName(k)}">${choiceName(k)}</button>`).join('')}</div>`
   return `<select ${attr}>${options(Object.fromEntries(f.choices.map(k=>[k,esc(choiceName(k))])),value)}</select>`
  }
  if(gradeVector(f))return `<button type="button" class="ddSample" data-dd-btn="picker" title="编辑${esc(f.label)}" aria-label="编辑${esc(f.category+' '+f.label)}" aria-expanded="${wheels.has(f.key)}" style="background:${swatch(value,f.UIMin)}">${icon('chevron-right',12)}</button>`
  if(f.kind==='vector')return `<div class="ddVec">${value.map((n,i)=>number(n,i)).join('')}</div>`
  return `<input type="text" ${attr} value="${esc(value)}" placeholder="${f.kind==='asset'?'无 · /Game/…':''}">`
 }
 function render(obj,scope,target,{search=true,omit=[],level=false}={}){
  const fields=fieldsFor(scope),v=valuesFor(obj,scope),ctx={obj,scope,target,fields,v,level}
  if(!fields.length)return ''
  contexts.set(scope,ctx)
  const byGroup=new Map(),query=queries.get(scope)||''
  for(const f of fields){
   if(!visibleField(f,v)||omit.includes(f.key))continue
   const g=f.group
   if(!byGroup.has(g))byGroup.set(g,[])
   byGroup.get(g).push(f)
  }
  function row(f){
   const enabled=canEdit(f,v),implemented=previewable(f,v),changed=!same(f.initial,v[f.key])
   const inline=f.EditCondition&&fields.find(p=>p.key===f.EditCondition&&p.InlineEditConditionToggle)
   const grade=gradeVector(f)
   const keyable=level&&f.prop&&f.kind==='number'&&Object.hasOwn(animatable,f.prop)&&Object.hasOwn(obj,f.prop)
   const hint=[f.label+'  ·  '+readable(f.key),f.owner+'.'+f.key+'  ('+f.type+')',f.source+'#L'+f.line,'默认值 '+(f.kind==='number'?num(f.initial):String(f.initial)||'无'),f.EditCondition?'编辑条件 '+f.EditCondition:'',implemented?'':'仅保存和导出，当前网页预览不执行此属性'].filter(Boolean).join('\n')
   const words=normalize([f.label,f.key,f.owner,f.category,f.group,readable(f.key),f.enum||''].join(' '))
   return `<div class="ddRow ${enabled?'':'ddOff'}" data-dd-key="${esc(f.key)}" style="--shade:${offsetFor(f.group.split('|').length-1)}" data-advanced="${!!f.AdvancedDisplay}" data-changed="${changed}" data-words="${esc(words)}">
   <div class="ddName" title="${esc(hint)}">${inline?input(inline,v,true,'覆盖'+f.label):''}<span>${esc(f.label)}</span></div><i class="ddDivider"></i>
   <div class="ddValue" title="${esc(hint)}">${input(f,v,enabled)}</div>
   <div class="ddEnd">${changed?tag('reset','将'+f.label+'重置为默认值','rotate-ccw','ddReset'):''}${keyable?cmd('wdKey:'+f.prop,'diamond-plus','为'+f.label+'添加关键帧','','ddBtn',enabled?'':'disabled'):''}</div>${grade&&wheels.has(f.key)?gradeWidget(f,v[f.key],enabled,display):''}</div>`
  }
  const category=([g,list],i)=>{
   const id=scope+'|'+g,adv=list.some(f=>f.AdvancedDisplay),show=advanced.has(id)||list.every(f=>f.AdvancedDisplay)
   const open=groups.get(id)??(i===0||initialOpen.has(g)||scope.startsWith('MaterialExpression'))
   const label=list[0].category
   return `<details class="wdGroup ddGroup" data-dd-group="${esc(id)}" data-show="${show}" ${open?'open':''}><summary>${icon('chevron-right',12)}${esc(label)}</summary>${list.map(row).join('')}${adv&&!list.every(f=>f.AdvancedDisplay)?tag('advanced','切换高级属性 · '+label,'chevron-down','ddMore'):''}</details>`
  }
  const items=[...byGroup]
  if(level&&byGroup.has('Mobility'))items.unshift(...items.splice(items.findIndex(([k])=>k==='Mobility'),1))
  return `<div class="ddWrap" data-dd-scope="${esc(scope)}" style="--ddWidth:${width}%">
  ${search?`<div class="ddBar"><label class="searchline">${icon('search',13)}<input type="search" data-dd-filter placeholder="搜索" value="${esc(query)}" aria-label="搜索${isAsset(scope)?'资产':''}细节"></label>${tools(scope)}</div>`:''}
  ${items.map(category).join('')}<div class="ddNone" hidden>没有匹配的属性</div></div>`
 }
 function tools(scope=''){
  return tag('modified','只显示已修改的属性','list-filter',modified.has(scope)?'ddOn':'')+tag('fold','展开或折叠所有类别','chevrons-down')+tag('export','导出已修改的 UE 属性','file-down')
 }
 function filter(box,query){
  const scope=box.dataset.ddScope,q=normalize(query??queries.get(scope)??''),changed=modified.has(scope)||!!box.closest('#wdProps')&&modified.has('')
  let count=0
  box.dataset.searching=!!q||changed
  for(const g of box.querySelectorAll('.ddGroup')){
   const id=g.dataset.ddGroup
   let found=false
   for(const row of g.querySelectorAll('.ddRow')){
    row.hidden=!!(changed&&row.dataset.changed!=='true'||q&&!row.dataset.words.includes(q))
    if(!row.hidden){found=true;count++}
   }
   g.hidden=!found
   if(q||changed){
    if(!groups.has(id))groups.set(id,g.open)
    if(found)g.open=true
   }else if(groups.has(id))g.open=groups.get(id)
  }
  box.querySelector('.ddNone').hidden=!!count
 }
 function refresh(){
  for(const box of root.querySelectorAll('.ddWrap'))filter(box,box.closest('#wdProps')?root.querySelector('#wdPropFilter')?.value:undefined)
 }
 function submit(el,value,reset=false){
  const ctx=context(el),key=el.dataset.dd||el.closest('.ddRow').dataset.ddKey,f=ctx.fields.find(p=>p.key===key)
  const scroll=el.closest('.scroll'),top=scroll?.scrollTop
  try{
   if(el.dataset.ddPart!=null){const arr=ctx.v[key].slice();arr[+el.dataset.ddPart]=value;value=arr}
   if(!reset&&same(value,ctx.v[key]))return
   commit(ctx,f,value,reset)
  }catch(e){api.toast(e.message);api.desk.sync()}
  const next=root.querySelector('[data-dd-scope="'+ctx.scope+'"]')?.closest('.scroll')
  if(next&&top!=null)next.scrollTop=top
 }
 function vectorContext(el){
  const ctx=context(el),row=el.closest('.ddRow'),key=row.dataset.ddKey,f=ctx.fields.find(p=>p.key===key)
  return {ctx,row,key,f,lo:f.UIMin??0,value:ctx.v[key]}
 }
 function commitVector(el,value){
  const {ctx,f}=vectorContext(el),top=el.closest('.scroll')?.scrollTop
  if(same(value,ctx.v[f.key]))return
  try{commit(ctx,f,value,false)}catch(e){api.toast(e.message);api.desk.sync()}
  const next=root.querySelector('#wdProps');if(next&&top!=null)next.scrollTop=top
 }
 function vectorInput(el){
  const {value,lo}=vectorContext(el),hsv=el.dataset.ddModeName==='HSV'
  const part=+el.dataset.ddVector,v=hsv?asHSV(value,lo):value.slice()
  v[part]=el.valueAsNumber
  if(hsv&&part===1)v[part]=Math.min(1,Math.max(0,v[part]))
  return hsv?fromHSV(v,lo):v
 }
 root.addEventListener('change',e=>{
  if(e.target.matches('[data-dd-vector]')){
   if(e.target.value===''){api.desk.sync();return}
   commitVector(e.target,vectorInput(e.target));return
  }
  const el=e.target
  if(!el.matches('[data-dd]'))return
  if(el.type==='number'&&(!el.value||!el.checkValidity())){const old=context(el).v[el.dataset.dd];el.value=el.dataset.ddPart==null?old:old[el.dataset.ddPart];api.toast('数值超出属性范围');return}
  submit(el,el.type==='number'?el.valueAsNumber:el.type==='checkbox'?el.checked:el.value)
 })
 root.addEventListener('input',e=>{
  if(e.target.matches('input[type=number][data-dd]')){
   const field=context(e.target)?.fields.find(f=>f.key===e.target.dataset.dd)
   if(field)e.target.style.setProperty('--filled',spinFill(field,e.target.valueAsNumber)+'%')
  }
  if(e.target.matches('[data-dd-vector]')&&e.target.value!==''){
   const {row,lo}=vectorContext(e.target)
   row.querySelector('.ddSample').style.background=swatch(vectorInput(e.target),lo)
   for(const other of e.target.parentElement.querySelectorAll('input'))if(other!==e.target)other.value=num(e.target.valueAsNumber)
  }
  if(!e.target.matches('[data-dd-filter]'))return
  const box=e.target.closest('.ddWrap')
  queries.set(box.dataset.ddScope,e.target.value);filter(box,e.target.value)
 })
 root.addEventListener('toggle',e=>{
  if(!e.target.matches('.ddGroup')||!e.target.isConnected||e.target.closest('.ddWrap').dataset.searching==='true')return
  groups.set(e.target.dataset.ddGroup,e.target.open)
 },true)
 root.addEventListener('click',e=>{
  const el=e.target.closest('[data-dd-btn],[data-dd-choice],[data-dd-mode]')
  if(!el)return
  if(el.dataset.ddMode||el.dataset.ddBtn==='picker'){
   const {ctx,row,f,key,value}=vectorContext(el)
   if(el.dataset.ddMode)display=el.dataset.ddMode
   else if(wheels.has(key))wheels.delete(key);else wheels.add(key)
   row.querySelector('.ddGrade')?.remove()
   row.querySelector('.ddSample').ariaExpanded=String(wheels.has(key))
   if(wheels.has(key))row.insertAdjacentHTML('beforeend',gradeWidget(f,value,canEdit(f,ctx.v),display))
   return
  }
  if(el.dataset.ddChoice){submit(el,el.dataset.ddChoice);return}
  const box=el.closest('.ddWrap'),scope=box?.dataset.ddScope||'',g=el.closest('.ddGroup')
  const boxes=box?[box]:Array.from(root.querySelectorAll('#wdProps .ddWrap'))
  switch(el.dataset.ddBtn){
   case 'reset':submit(el,null,true);break
   case 'advanced':{
    const key=g.dataset.ddGroup
    if(advanced.has(key))advanced.delete(key);else advanced.add(key)
    g.dataset.show=advanced.has(key);break
   }
   case 'fold':{
    const all=Array.from((box||root.querySelector('#wdProps')).querySelectorAll('.wdGroup:not([hidden])')).filter(g=>!g.dataset.ddGroup?.endsWith('|Mobility'))
    const open=!all.some(d=>d.open)
    for(const d of all)d.open=open
    break
   }
   case 'modified':{
    if(modified.has(scope))modified.delete(scope);else modified.add(scope)
    el.classList.toggle('ddOn',modified.has(scope));refresh();if(!scope)root.querySelector('#wdPropFilter')?.dispatchEvent(new Event('input'));break
   }
   case 'export':{
    const patches=boxes.map(b=>{const c=context(b);return nativePatch(c.obj,c.scope)})
    if(patches.length)api.download(patches[0].scope+'.ue-details.json',patches.length===1?patches[0]:patches)
   }
  }
 })
 root.addEventListener('pointerdown',e=>{
  const el=e.target
  if(e.button!==0)return
  const wheel=el.closest('[data-dd-wheel]')
  if(wheel){
   e.preventDefault()
   const {ctx,row,f,value,lo}=vectorContext(wheel)
   if(!canEdit(f,ctx.v))return
   const r=wheel.getBoundingClientRect(),v=asHSV(value,lo)
   let color
   const move=ev=>{
    const x=2*(ev.clientX-r.left)/r.width-1,y=1-2*(ev.clientY-r.top)/r.height
    v[0]=(Math.atan2(y,x)*180/Math.PI+360)%360;v[1]=Math.min(1,Math.hypot(x,y))
    const radius=Math.max(1,Math.hypot(x,y))
    wheel.style.setProperty('--px',50+50*x/radius+'%');wheel.style.setProperty('--py',50-50*y/radius+'%')
    color=fromHSV(v,lo)
    row.querySelector('.ddSample').style.background=swatch(color,lo)
    for(const c of row.querySelectorAll('[data-dd-vector]'))c.value=num((c.dataset.ddModeName==='HSV'?v:color)[+c.dataset.ddVector])
   }
   move(e);api.drag(move,()=>commitVector(wheel,color));return
  }
  if(el.matches('.ddDivider')){
   e.preventDefault()
   const r=el.parentElement.getBoundingClientRect()
   api.drag(ev=>{width=Math.min(68,Math.max(24,100*(ev.clientX-r.left)/r.width));for(const box of root.querySelectorAll('.ddWrap'))box.style.setProperty('--ddWidth',width+'%')})
   return
  }
  if(!el.matches('input[data-dd][type=number]:enabled')||el===document.activeElement)return
  const f=context(el).fields.find(p=>p.key===el.dataset.dd),start=el.valueAsNumber
  const lo=f.ClampMin??-1e9,hi=f.ClampMax??1e9
  let moved=false,live=false
  api.drag(ev=>{
   const dx=ev.clientX-e.clientX
   if(!moved&&Math.abs(dx)<4)return
   moved=true
   const step=Math.max(Math.abs(start)*.005,((f.UIMax-f.UIMin)||1)/300)*(ev.shiftKey?.1:ev.ctrlKey?10:1)
   const value=Math.min(hi,Math.max(lo,start+dx*step))
   el.value=/^u?int/.test(f.type)?Math.round(value):num(value)
   el.style.setProperty('--filled',spinFill(f,el.valueAsNumber)+'%')
   if(el.dataset.ddPart==null&&el.checkValidity()&&preview(context(el),f,el.valueAsNumber))live=true
  },()=>{
   if(live){
    const top=el.closest('.scroll')?.scrollTop
    api.endPreview('调整'+f.label)
    const next=root.querySelector('#wdProps')
    if(next&&top!=null)next.scrollTop=top
   }else if(moved&&el.isConnected)submit(el,el.valueAsNumber)
  })
 })
 return {render,refresh,tools,filter,onlyModified:()=>modified.has('')}
}
