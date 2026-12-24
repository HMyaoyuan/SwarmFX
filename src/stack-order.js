// A stage has a single insertion order. Legacy projects only store the two
// value pools. Their previous order is the default until the first mixed edit.
export const phases=['systemSpawn','systemUpdate','emitterSpawn','emitterUpdate','particleSpawn','particleUpdate']
export const rowId=a=>'script-'+a.id
export const isInstance=k=>typeof k==='string'&&k.startsWith('script-')
export const builtinStage=k=>k==='spawn'?'emitterUpdate':k==='shape'||k==='motion'?'particleSpawn':k==='render'?'render':'particleUpdate'
export const phaseOf=(p,a)=>a.stage||p.library.find(m=>m.id===a.script)?.stage
const fail=message=>{throw Error(message)}
export const hostById=(p,id)=>id==='system'?p:p.emitters.find(e=>e.id===id)||fail('找不到发射器 '+id)
const builtinRows=(o,phase)=>(o.modules||[]).filter(k=>builtinStage(k)===phase)
const scriptRows=(p,o,phase)=>(o.scripts||[]).filter(a=>phaseOf(p,a)===phase).map(rowId)
function defaultRows(p,o,phase){
 const keys=[...builtinRows(o,phase),...scriptRows(p,o,phase)]
 if(phase==='particleUpdate'&&o!==p)keys.push('solve')
 return keys
}
export function stackRows(p,o,phase){
 const keys=defaultRows(p,o,phase),saved=o.stackOrder?.[phase]
 if(!saved)return keys
 // Keep legacy module.index / instance.index edits working, and tolerate
 // removals or newly attached modules without losing the other insertion slots.
 if(!Array.isArray(saved)||saved.length>96||saved.some(k=>typeof k!=='string')||new Set(saved).size!==saved.length)fail('无效的阶段顺序 '+phase)
 const out=saved.filter(k=>keys.includes(k))
 for(const kind of [false,true]){
  const list=keys.filter(k=>k!=='solve'&&isInstance(k)===kind)
  const slots=list.filter(k=>out.includes(k))
  let index=0
  for(let i=0;i<out.length;i++)if(out[i]!=='solve'&&isInstance(out[i])===kind)out[i]=slots[index++]
  for(const [i,k] of list.entries())if(!out.includes(k)){
   const following=list.slice(i+1).find(v=>out.includes(v))
   const before=following||(kind?null:out.find(isInstance))||(out.at(-1)==='solve'?'solve':null)
   const pos=following?out.indexOf(following):i>0?out.indexOf(list[i-1])+1:before?out.indexOf(before):out.length
   out.splice(pos,0,k)
  }
 }
 if(keys.includes('solve')&&!out.includes('solve'))out.push('solve')
 return out
}
export function restoreOrder(p,o,raw){
 if(raw===undefined)return
 if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(k=>!phases.includes(k)||k.startsWith('system')!==(o===p)))fail('无效的模块顺序')
 o.stackOrder=raw
 const normal={}
 for(const phase of phases)if(Object.hasOwn(raw,phase)){
  const rows=stackRows(p,o,phase)
  if(rows.join('|')!==defaultRows(p,o,phase).join('|'))normal[phase]=rows
 }
 if(Object.keys(normal).length)o.stackOrder=normal
 else delete o.stackOrder
}
function writeOrder(p,o,phase,rows){
 // Keep the value pools in projection order for old tools and numeric indices.
 const byId=new Map(o.scripts.map(a=>[rowId(a),a]))
 const scripts=rows.filter(isInstance).map(k=>byId.get(k)),builtins=rows.filter(k=>!isInstance(k)&&k!=='solve')
 let i=0,j=0
 o.scripts=o.scripts.map(a=>phaseOf(p,a)===phase?scripts[i++]:a)
 if(o!==p)o.modules=o.modules.map(k=>builtinStage(k)===phase?builtins[j++]:k)
 if(i!==scripts.length||j!==builtins.length||o.scripts.some(a=>!a))fail('模块列表已经改变，请重新拖动')
 o.stackOrder={...o.stackOrder,[phase]:rows}
 restoreOrder(p,o,o.stackOrder)
}
export function planMove(p,a){
 const src=hostById(p,a.id),dst=hostById(p,a.to??a.id)
 const key=a.instance!==undefined?'script-'+a.instance:a.key
 const ins=isInstance(key)?src.scripts.find(s=>rowId(s)===key):null
 if(!ins&&key!=='solve'&&!src.modules?.includes(key))fail('找不到源模块 '+key)
 if(src.receiver||dst.receiver||key==='render'||(src===p)!==(dst===p)||src===p&&!ins)fail('目标不是可编辑的脚本阶段')
 const sourcePhase=ins?phaseOf(p,ins):builtinStage(key)
 const anchor=a.before??a.after
 if(a.before!==undefined&&a.after!==undefined)fail('请选择上方或下方其中一个落点')
 const targetPhase=a.stage??(anchor!==undefined?phases.find(s=>stackRows(p,dst,s).includes(anchor)):sourcePhase)
 const def=ins&&p.library.find(d=>d.id===ins.script)
 if(!targetPhase||targetPhase!==sourcePhase&&(!ins||![def.stage,...def.usages||[]].includes(targetPhase)))fail('该模块不支持目标阶段')
 if(!ins&&(src!==dst||a.copy)){
  if(key==='solve'||dst.modules.includes(key))fail('目标已有同名内置模块，未覆盖原有设置')
 }
 const source=stackRows(p,src,sourcePhase),target=stackRows(p,dst,targetPhase)
 const i=source.indexOf(key),j=anchor===undefined?target.length:target.indexOf(anchor)
 if(i<0||j<0)fail('找不到模块落点')
 const same=src===dst&&sourcePhase===targetPhase
 let index=j+Number(a.after!==undefined)
 if(same&&!a.copy&&i<index)index--
 const unchanged=same&&!a.copy&&index===i
 return {src,dst,key,ins,def,sourcePhase,targetPhase,source,target,index,i,same,unchanged}
}
export function moveRow(p,a,transfer){
 const plan=planMove(p,a)
 const {src,dst,key,sourcePhase,targetPhase,source,target,index,i,same,unchanged}=plan
 if(unchanged)return
 const moved=transfer(plan,a)
 if(!a.copy){
  if(same)target.splice(i,1)
  else{
   source.splice(i,1)
   writeOrder(p,src,sourcePhase,source)
  }
 }
 target.splice(index,0,moved||key)
 writeOrder(p,dst,targetPhase,target)
}
export function stackSteps(p,o){
 return Object.fromEntries(phases.filter(k=>k.startsWith('system')===(p===o)).map(k=>[k,stackRows(p,o,k)]))
}
export const stackCatalog={
 read:'Use stack --emitter em1. Each order array is the actual stage sequence. script-INSTANCE identifies an instance. Other tokens identify built-ins. Muted rows retain their position.',
 move:'stackMove takes id, instance or key, and BEFORE or AFTER a row token (lowercase before or after). Optional to selects another compatible emitter. Omit both anchors to append to a stage. Use copy:true and as for a new instance ID. The operation preserves private curves and named User links.',
 examples:[{op:'stackMove',id:'em1',instance:'grain',before:'vortex'},{op:'stackMove',id:'em1',key:'color',after:'script-grain'}]
}
