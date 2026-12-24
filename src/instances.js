// MaterialInstanceEditor and MaterialEditorInstanceDetailCustomization use
// inherited parameter groups, a per-value override flag and a parent chain.
const parameterTypes=new Set(['Parameter','VectorParameter','TextureSample'])
export const parametersOf=m=>m.nodes.filter(n=>parameterTypes.has(n.type))
export function resolveInstances(materials,check){
 const all=new Map(materials.map(m=>[m.id,m])),seen=new Set(),pending=new Set()
 function resolve(m){
  if(seen.has(m))return m
  if(pending.has(m))throw Error('材质实例不能循环继承')
  pending.add(m)
  if(m.parent!==undefined){
   const src=all.get(m.parent)
   if(!src)throw Error('找不到父材质')
   resolve(src)
   const {id,name,parent,overrides={}}=m
   if(!overrides||Array.isArray(overrides)||typeof overrides!=='object')throw Error('参数覆盖格式错误')
   const nodes=structuredClone(src.nodes),params=new Map(parametersOf({nodes}).map(n=>[n.id,n]))
   for(const [key,v] of Object.entries(overrides)){
    const n=params.get(key)
    if(!n)throw Error('请先重置实例 '+name+' 上的覆盖参数 '+key)
    n.value=v
   }
   for(const k of Object.keys(m))delete m[k]
   Object.assign(m,structuredClone({...src,nodes:[]}),{id,name,parent,overrides,nodes})
  }
  check(m);seen.add(m);pending.delete(m)
  return m
 }
 materials.forEach(resolve)
}
export function instanceAction(w,a){
 const m=w.materials.find(x=>x.id===a.id)
 if(a.op==='materialInstance'){
  if(!m){
   if(!a.parent)throw Error('请指定父材质')
   w.materials.push({id:a.id,name:a.name,parent:a.parent,overrides:a.overrides||{}})
  }else{
   if(!m.parent)throw Error('不能直接覆盖父材质')
   if(a.parent!==undefined)m.parent=a.parent
   if(a.name!==undefined)m.name=a.name
   if(a.overrides!==undefined)m.overrides=structuredClone(a.overrides)
  }
  return true
 }
 if(a.op==='materialOverride'||(m?.parent&&a.op==='materialValue')){
  if(!m?.parent||typeof a.node!=='string'||['constructor','__proto__','prototype'].includes(a.node))throw Error('材质实例或参数无效')
  if(a.reset)delete m.overrides[a.node]
  else if(a.value==null)throw Error('缺少覆盖值')
  else m.overrides[a.node]=a.value
  return true
 }
 if(a.op==='setDetails'&&w.materials.some(x=>x.id===a.material&&x.parent))throw Error('请使用 materialOverride 编辑材质实例')
 return false
}
