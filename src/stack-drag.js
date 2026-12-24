import {isInstance,planMove,stackRows,hostById} from './stack-order.js'
import {uid} from './model.js'

export function dropAction(p,source,target){
 const {id,key}=source,{to,stage,row,below,copy}=target
 const a={op:'stackMove',id,key,to,stage,copy}
 if(row)a[below?'after':'before']=row
 else{
  const first=stackRows(p,hostById(p,to),stage)[0]
  if(first)a.before=first
 }
 return planMove(p,a).unchanged?null:a
}

export function installStackDrag(root,{st,apply,toast},select){
 let source,marked,hint
 const clear=()=>{
  marked?.classList.remove('dropBefore','dropAfter')
  marked=null;hint?.remove();hint=null
 }
 const reset=()=>{clear();source=null}
 document.addEventListener('dragstart',ev=>{
  reset()
  const param=ev.target.closest('[data-path]'),row=ev.target.closest('[data-row]')
  if(param){ev.dataTransfer.setData('text/plain',param.dataset.path);return}
  if(!row||!root.contains(row))return
  source={id:row.closest('[data-card]').dataset.card,key:row.dataset.row,rev:st.rev}
  ev.dataTransfer.effectAllowed='copyMove'
  ev.dataTransfer.setData('text/plain',source.key)
 })
 document.addEventListener('dragend',reset)
 const target=ev=>{
  const node=ev.target.closest('[data-row],[data-stack-head]')
  if(!node||!source)return
  if(source.rev!==st.rev)throw Error('工程已改变，请重新拖动')
  const box=node.getBoundingClientRect(),row=node.dataset.row
  const below=!row||ev.clientY>=box.top+box.height/2
  const args={stage:node.closest('[data-phase]').dataset.phase,to:node.closest('[data-card]').dataset.card,row,below,copy:!!(ev.ctrlKey||ev.metaKey)}
  const action=dropAction(st.p,source,args)
  if(action)return {node,below,action}
 }
 root.addEventListener('dragover',ev=>{
  if(!source)return
  ev.preventDefault()
  try{
   const dest=target(ev)
   if(!dest){clear();ev.dataTransfer.dropEffect='none';return}
   if(marked!==dest.node||hint)clear()
   marked=dest.node
   marked.classList.toggle('dropBefore',!dest.below)
   marked.classList.toggle('dropAfter',dest.below)
   ev.dataTransfer.dropEffect=dest.action.copy?'copy':'move'
  }catch(err){
   ev.dataTransfer.dropEffect='none'
   if(marked)clear()
   if(!hint){hint=document.createElement('div');hint.className='stackDropHint';document.body.append(hint)}
   hint.textContent=err.message
   hint.style.left=Math.max(0,Math.min(innerWidth-hint.offsetWidth-8,ev.clientX+12))+'px'
   hint.style.top=Math.max(0,Math.min(innerHeight-hint.offsetHeight-8,ev.clientY+14))+'px'
  }
 })
 root.addEventListener('dragleave',ev=>{if(!root.contains(ev.relatedTarget)||marked&&!marked.contains(ev.relatedTarget))clear()})
 root.addEventListener('drop',ev=>{
  if(!source)return
  ev.preventDefault()
  try{
   const dest=target(ev)
   if(!dest)return
   const a=dest.action
   if(isInstance(a.key)&&(a.copy||a.to!==a.id&&hostById(st.p,a.to).scripts.some(v=>v.id===a.key.slice(7))))a.as=uid()
   apply([a],a.copy?'复制模块':'移动模块')
   select(a.to,a.as?'script-'+a.as:a.key)
  }catch(err){toast(err.message)}
  finally{reset()}
 })
}
