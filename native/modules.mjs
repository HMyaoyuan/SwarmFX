// Modules come only from the local audit. No script body, object path supplied as an
// input, or command line is ever passed through to the editor.
const scope={
  particleSpawn:['Spawn/','Math/','Ribbons/','Light/','Mesh/','Masks/'],
  particleUpdate:['Update/','Math/','Constraints/','Ribbons/','Light/','Mesh/','Masks/','Collision/'],
  emitterUpdate:['Emitter/']
}
const dims={Vector2f:2,Vector3f:3,Vector4f:4,LinearColor:4}
const scalar=x=>typeof x==='number'&&Number.isFinite(x)&&Math.abs(x)<=1000000
export function normalizeModules(rows,items,project){
 if(!Array.isArray(items)||items.length>64)throw Error('每次最多添加 64 个原生模块实例')
 const used=new Set()
 return items.map(a=>{
  if(!a||!project.emitters.some(e=>e.id===a.id))throw Error('找不到指定的发射器 ID')
  const entry=rows.find(row=>row.kind==='模块'&&row.path===a.path)
  const path=entry?.path.slice('/Niagara/Modules/'.length)
  if(!entry?.path.startsWith('/Niagara/Modules/')||!Object.hasOwn(scope,a.stage)||!scope[a.stage].some(p=>path.startsWith(p)))throw Error('本机索引没有此模块，或执行阶段不匹配')
  if(!/^[A-Za-z0-9_ /-]+$/.test(path))throw Error('不可用的模块路径')
  const version=entry.versions.find(v=>!v.deprecated&&v.version===a.version)
  if(!version||!/^\d+\.\d+$/.test(version.version))throw Error('必须指定索引中未弃用的版本号')
  const ident=[a.id,a.stage,entry.key].join('/')
  if(used.has(ident))throw Error('同一发射器阶段重复指定了 '+entry.key)
  used.add(ident)
  const inputs=[]
  for(const [name,value] of Object.entries(a.inputs||{})){
    if(!Object.hasOwn(version.inputs,'Module.'+name))throw Error('未知模块输入 '+name)
    const type=version.inputs['Module.'+name],n=dims[type]
    const valid=type==='NiagaraFloat'?scalar(value):['NiagaraInt32','NiagaraInt'].includes(type)?Number.isInteger(value)&&scalar(value):type==='NiagaraBool'?typeof value==='boolean':
      n&&Array.isArray(value)&&value.length===n&&value.every(scalar)
    if(!valid)throw Error('不支持的输入类型或数值越界 '+name+' '+type)
    inputs.push({name,type,value})
  }
  return {id:a.id,path,stage:a.stage,version:a.version.split('.').map(Number),inputs}
 })
}
