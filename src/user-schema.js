import profile from './editor-profile.json' with {type:'json'}
// Field order, primitive widths and constructor defaults come from the UE headers.
export const enumTypes=profile.userEnums
export const records={...profile.structFields,matrix:Array.from({length:4},(_,i)=>['Row'+i,4,false,0])}
const labels={chaos:'Chaos销毁事件',id:'Niagara ID',meshID:'Niagara Shared Data ID Static Mesh',collision:'Niagara碰撞事件有效载荷',randInfo:'Niagara随机信息',spawnInfo:'生成信息',matrix:'矩阵',triCoord:'网格体三角坐标'}
export const general=['chaos','int','id','meshID','collision','randInfo','quat','vec3','vec2','vec4','position','bool','float','spawnInfo','matrix','color','triCoord']
export const scalarKinds={float:['浮点',1],int:['int32',1],bool:['布尔',1],vec2:['Vector 2D',2],vec3:['Vector',3],vec4:['Vector 4',4],position:['位置',3],color:['线性颜色',4],quat:['Quat',4]}
export const arrayTypes=profile.arrays
export const curveTypes=profile.curveInterfaces
export function sharedCurveKey(key,types){
 if(typeof key!=='string'||!key.startsWith('User.'))return false
 const [,name,field,...tail]=key.split('.')
 return !tail.length&&Object.hasOwn(types||{},name)&&Object.hasOwn(curveTypes,types[name])&&curveTypes[types[name]].fields.includes(field)
}
export const userChannels=(name,type)=>curveTypes[type].fields.map(k=>'User.'+name+'.'+k)
export function getChannel(p,e,key){
 if(sharedCurveKey(key,p.userTypes)){
   const [,name,field]=key.split('.')
   return p.user[name][field]
 }
 const curves=key?.startsWith?.('si_')?p.systemCurves:e.curves
 return curves&&Object.hasOwn(curves,key)?curves[key]:undefined
}
export const channelList=(p,e)=>[...Object.keys(e.curves),...Object.keys(p.systemCurves||{}),...Object.entries(p.userTypes).flatMap(([k,t])=>curveTypes[t]?userChannels(k,t):[])]
export const curveLabels={Curve:'Float',Vector2DCurve:'Vector2D',VectorCurve:'Vector',Vector4Curve:'Vector4',ColorCurve:'Color'}
const elements={ArrayFloat:'float',ArrayFloat2:'vec2',ArrayFloat3:'vec3',ArrayFloat4:'vec4',ArrayColor:'color',ArrayPosition:'position',ArrayQuat:'quat',ArrayMatrix:'matrix',ArrayNiagaraID:'id',ArrayUInt8:'int',ArrayInt32:'int',ArrayBool:'bool'}
export const objectTypes={Object:['Object','*'],MaterialInterface:['材质接口','material'],Texture:['纹理','texture'],StaticMesh:['静态网格体','model']}
export const userKinds={...scalarKinds,...Object.fromEntries(Object.entries(curveTypes).map(([k,d])=>[k,[d.title,0]])),...Object.fromEntries(Object.entries(arrayTypes).map(([k,n])=>[k,[n,0]])),...Object.fromEntries(Object.entries(objectTypes).map(([k,[n]])=>[k,[n,0]])),...Object.fromEntries(Object.entries(records).map(([key,fields])=>[key,[labels[key],fields.reduce((n,f)=>n+f[1],0)]])),...Object.fromEntries(Object.keys(enumTypes).map(k=>[k,[k,1]]))}
export const names={float:'Float',int:'Int',bool:'Bool',vec2:'Vector2D',vec3:'Vector',vec4:'Vector4',position:'Position',color:'Color',quat:'Quat',id:'NiagaraID',randInfo:'NiagaraRandInfo',spawnInfo:'SpawnInfo',matrix:'Matrix',triCoord:'MeshTriCoordinate',collision:'NiagaraCollisionEventPayload',chaos:'ChaosDestructionEvent',meshID:'NiagaraSharedDataIDStaticMesh'}
export function elementType(type){return elements[type]}
export function elementWidth(type){return userKinds[elements[type]]?.[1]}
export function objectChoices(type,production){
 const desired=objectTypes[type][1]
 const list=[...production.materials.map(m=>({id:m.id,name:m.name,kind:'material'})),...production.assets].filter(a=>desired==='*'||desired===a.kind)
 return {'':'无',...Object.fromEntries(list.map(a=>[a.id,a.name]))}
}
export function defaultUser(type){
 if(Object.hasOwn(curveTypes,type))return Object.fromEntries(curveTypes[type].fields.map(k=>[k,{type:'linear',points:[],wrap:'clamp',reverse:false,source:'age',cycles:1}]))
 if(arrayTypes[type])return []
 if(objectTypes[type])return ''
 if(type==='quat')return [0,0,0,1]
 if(type==='color')return [1,1,1,1]
 if(type==='matrix')return Array.from({length:16},(_,i)=>+(i%5===0))
 if(records[type])return records[type].flatMap(([,n,,v])=>Array(n).fill(v))
 const size=userKinds[type][1]
 return size===1?0:Array(size).fill(0)
}
export function userFields(type,v){
 if(!Object.hasOwn(records,type))return []
 let offset=0
 return records[type].map(([name,n,integer])=>{
   const index=offset;offset+=n
   return {name,index,n,integer,value:v.slice(index,index+n)}
 })
}
export function validateUser(type,v,production){
 if(Object.hasOwn(curveTypes,type)){
   if(!v||!curveTypes[type].fields.every(field=>Array.isArray(v[field]?.points)))throw Error('曲线通道与接口不匹配 '+type)
   return
 }
 if(Object.hasOwn(objectTypes,type)){
   if(typeof v!=='string'||!Object.hasOwn(objectChoices(type,production),v))throw Error('资源不存在或与参数类型不匹配')
   return
 }
 if(Object.hasOwn(arrayTypes,type)){
   const width=elementWidth(type)
   if(!Array.isArray(v)||v.length%width||v.length>4096*width)throw Error('数组元素尺寸或数量无效')
   for(let i=0;i<v.length;i+=width)validateUser(elements[type],v.slice(i,i+width))
   if(type==='ArrayUInt8'&&v.some(x=>x<0||x>255))throw Error('UInt8 需要 0 到 255 的整数')
   return
 }
 const a=Array.isArray(v)?v:[v]
 if(!Object.hasOwn(userKinds,type)||a.length!==userKinds[type][1])throw Error('用户参数类型与值不匹配 '+type)
 if(!a.every(x=>Number.isFinite(x)&&Math.abs(x)<1e8))throw Error('用户参数数值无效')
 if(Object.hasOwn(enumTypes,type)&&!Object.hasOwn(enumTypes[type],a[0]))throw Error('枚举选项不可用 '+type)
 if(type==='bool'&&![0,1].includes(a[0]))throw Error('布尔值须为 0 或 1')
 if(type==='int'&&!Number.isInteger(a[0])||userFields(type,a).some(f=>f.integer&&!f.value.every(Number.isInteger)))throw Error('int32 需要整数')
}
export function expandUser(types,user){
 const fields={}
 for(const [name,value] of Object.entries(user)){
   if(Object.hasOwn(arrayTypes,types?.[name])||Object.hasOwn(objectTypes,types?.[name])||Object.hasOwn(curveTypes,types?.[name]))continue
   const spec=userFields(types?.[name],value)
   if(spec.length){for(const f of spec)fields[name+'.'+f.name]=f.value}
   else fields[name]=value
 }
 return fields
}
// Non-exposed Niagara variables belong to the parameter map, separate from User.
export const namespaces={System:'system',Emitter:'emitter',Particles:'particle'}
export function expandedParameters(p){
 const vars={}
 for(const [path,desc] of Object.entries(p.parameters||{})){
   if(!desc||!Object.hasOwn(userKinds,desc.type))throw Error('属性类型无效 '+path)
   const fields=userFields(desc.type,desc.value)
   if(fields.length)for(const field of fields)vars[path+'.'+field.name]=field.value
   else vars[path]=[desc.value].flat()
 }
 return vars
}
export function ownsParameter(p,path,scope){
 const [ns,k]=path.split('.')
 return namespaces[ns]===scope&&Object.hasOwn(p.parameters||{},ns+'.'+k)
}
export function resolveReferences(level,p){
 if(!level.actors.some(a=>a.materialParam||a.assetParam))return level
 return {...level,actors:level.actors.map(a=>({...a,material:a.materialParam&&p.user[a.materialParam]||a.material,asset:a.assetParam&&p.user[a.assetParam]||a.asset}))}
}
