import {expressionClass} from './detail-model.js'
import {materialNode,activeLevel,primitives,checkMaterial} from './authoring.js'
import {resolveInstances} from './instances.js'
import {textureByKey,textureAsset,materialByKey,materialId,masters,variants} from './vfx-catalog.js'
import {bytesFor,isLibraryTexture,spriteFor} from './vfx-media.js'

// A preset expands into the very same editable expressions as a hand-built graph.
function makeMaster(m,asset){
 const nodes=[]
 function add(type,inputs={},value,id='n'+nodes.length,name){
  nodes.push(materialNode(type,id,0,0,inputs,value,name))
  return id
 }
 const scalar=v=>add('Scalar',{},v)
 const param=(id,v,name)=>add(typeof v==='string'?'VectorParameter':'Parameter',{},v,id,name)
 const mul=(A,B)=>add('Multiply',{A,B}),sum=(A,B)=>add('Add',{A,B}),sub=(A,B)=>add('Subtract',{A,B})
 const smooth=(Value,Min,Max)=>add('SmoothStep',{Min,Max,Value})
 const mix=(A,B,Alpha)=>add('Lerp',{A,B,Alpha})
 const tex=(key,id,UV,label)=>add('TextureSample',UV?{UV}:{},asset(key),id,label)
 const main=UV=>tex(m.cover,'mainTex',UV,'主贴图')
 const pan=(u,v,scale=1,id='')=>{
  const X=param('speedU'+id,u,'U 速度 '+id),Y=param('speedV'+id,v,'V 速度 '+id)
  const UV=mul(add('TextureCoordinate',{},1),param('tiling'+id,scale,'平铺 '+id))
  return add('Panner',{UV,Speed:add('AppendVector',{X,Y})})
 }
 const tint=param('tint',({Sprite:'#ffffff',Fire:'#ff4506',Smoke:'#b7c2d1',Dissolve:'#394567',Beam:'#3086ff'})[m.key]||'#32bdff','主颜色')
 let color=tint,mask,refraction,gain=2,blend='additive'
 switch(m.key){
  case 'Master':case 'MasterAlpha':{
   const alpha=m.key==='MasterAlpha'
   blend=alpha?'translucent':'additive';gain=alpha?1:2.5
   const one=scalar(1),zero=scalar(0)
   const flow=tex('Flow','flowTex',pan(.07,-.09,1.45,'Flow'),'流场 RG')
   const offset=mul(sub(flow,scalar(.5)),param('strength',alpha ? .055 : .1,'UV 扭曲强度'))
   const source=main(sum(pan(0,0),offset))
   const shape=mix(source+'.a',source+'.r',param('red',0,'主图通道 · 0 为 A，1 为 R'))
   const maskTex=tex('SoftDisc','maskTex',pan(0,0,1,'Mask'),'遮罩 A')
   const coverage=mix(one,maskTex+'.a',param('maskAmount',.2,'遮罩权重'))
   const noise=tex('Clouds','noiseTex',pan(.05,.14,1.5,'Noise'),'溶解噪声 R')
   const diff=sub(noise+'.r',param('cut',.18,'溶解阈值'))
   const edge=mul(param('edge',alpha?'#ddd8ce':'#c1fbff','边缘颜色'),param('edgeGain',1.7,'边缘发光强度'))
   color=mix(edge,tint,smooth(diff,zero,param('width',.065,'亮边宽度')))
   mask=mul(mul(shape,coverage),smooth(diff,zero,param('softness',.05,'溶解软度')))
   break
  }
  case 'Flipbook':{
   const div=(A,B)=>add('Divide',{A,B}),floor=Input=>add('Floor',{Input}),fract=Input=>add('Frac',{Input})
   const one=scalar(1),columns=add('Max',{A:one,B:floor(param('columns',4,'列数'))}),rows=add('Max',{A:one,B:floor(param('rows',4,'行数'))})
   const frame=floor(sum(mul(add('Time',{},1),param('fps',12,'每秒帧数')),param('startFrame',0,'起始帧')))
   const col=fract(div(frame,columns)),row=fract(div(floor(div(frame,columns)),rows))
   const scale=add('AppendVector',{X:div(one,columns),Y:div(one,rows)})
   const offset=add('AppendVector',{X:col,Y:sub(sub(one,div(one,rows)),row)})
   const uv=sum(mul(add('TextureCoordinate',{},1),scale),offset)
   mask=main(uv)+'.a';gain=3;break
  }
  case 'Sprite':mask=main()+'.a';break
  case 'Smoke':{
   const clouds=tex('Clouds','noiseTex',pan(.045,-.09,1.35),'烟雾噪声')+'.r'
   mask=mul(main()+'.a',mix(scalar(1),clouds,param('density',.72,'噪声权重')))
   blend='translucent';gain=1;break
  }
  case 'Fire':{
   const n=tex('Turbulence','noiseTex',pan(.06,-.52,1.4),'湍流')+'.r'
   const n2=tex('Clouds','detailTex',pan(-.12,-.28,2.2,'2'),'细节噪声')+'.r'
   const flame=main()+'.a',heat=mul(flame,sum(n,n2))
   mask=mul(flame,smooth(heat,param('cut',.02,'侵蚀阈值'),scalar(.52)))
   color=mix(tint,param('hot','#ffdc53','内焰颜色'),smooth(heat,scalar(.55),scalar(1.3)));gain=3;break
  }
  case 'Dissolve':{
   const n=main(pan(0,0))+'.r',cut=param('cut',.48,'溶解阈值'),width=param('width',.06,'亮边宽度')
   const delta=sub(n,cut)
   const edge=mul(param('edge','#ff800e','边缘颜色'),param('gain',4,'边缘发光强度'))
   color=mix(edge,tint,smooth(delta,scalar(0),width))
   mask=smooth(delta,scalar(0),param('softness',.016,'边缘软度'));blend='translucent';gain=null;break
  }
  case 'Distortion':{
   const flow=tex('Flow','flowTex',pan(.09,-.14,1.6),'流场 RG')
   const offset=mul(sub(flow,scalar(.5)),param('strength',.14,'扭曲强度'))
   refraction=offset
   mask=main(sum(add('TextureCoordinate',{},1),offset))+'.a';break
  }
  case 'Shield':case 'Fresnel':{
   const rim=add('Fresnel',{Exponent:param('power',2.6,'边缘指数')})
   mask=m.key==='Shield'?sum(rim,mul(main(pan(.04,.06,2))+'.r',param('cells',.68,'纹理强度'))):rim
   gain=3;break
  }
  case 'Trail':{
   const n=tex('Streaks','noiseTex',pan(-.9,.03,1.4),'拉丝噪声')+'.r'
   mask=mul(main()+'.a',mix(scalar(1),n,param('detail',.78,'流纹权重')))
   gain=3;break
  }
  case 'Beam':{
   const beam=main()+'.a',n=tex('Clouds','noiseTex',pan(-1,0,3),'脉冲噪声')+'.r'
   const pulse=add('Sine',{Input:mul(add('Time',{},1),param('frequency',2,'脉冲频率'))})
   mask=mul(beam,sum(sum(scalar(.75),mul(n,scalar(.4))),mul(pulse,param('pulse',.17,'脉冲幅度'))))
   color=mix(tint,param('hot','#fff9f1','光束中心'),smooth(beam,scalar(.68),scalar(1)));gain=4;break
  }
  case 'Ring':{
   const radius=param('radius',.66,'半径'),width=param('width',.045,'线宽'),soft=param('softness',.055,'边缘软度')
   const n=mul(sub(main(pan(.07,.13,1.4))+'.r',scalar(.5)),param('strength',.08,'扰动强度'))
   const dist=add('OneMinus',{Input:add('RadialGradient',{},1)})
   const d=add('Abs',{Input:sub(sum(dist,n),radius)})
   mask=add('OneMinus',{Input:smooth(d,width,sum(width,soft))});break
  }
  default:throw Error('未知母材质')
 }
 const rgb=mul(color,add('ParticleColor'))
 const emission=gain===null?rgb:mul(rgb,param('gain',gain,'自发光强度'))
 const opacity=mul(mul(mask,param('opacity',1,'不透明度')),add('ParticleAlpha'))
 add('Output',{emission,opacity,...(refraction?{refraction}:{})},1,'out')
 // Place shared inputs only once at the longest upstream distance.
 const groupNames={Flow:'流场 / UV',Mask:'遮罩 / UV',Noise:'溶解 / UV','2':'细节 / UV'}
 const limits={gain:[0,10],edgeGain:[0,10],opacity:[0,1],cut:[0,1],width:[0,.3],softness:[0,.3],radius:[0,1],strength:[0,.6],detail:[0,1],maskAmount:[0,1],red:[0,1],power:[.1,10],fps:[0,60],density:[0,1],pulse:[0,1]}
 for(const [i,n] of nodes.entries())if(['Parameter','VectorParameter'].includes(n.type)){
  const uv=/^(speedU|speedV|tiling)(.*)$/.exec(n.id),suffix=uv?.[2]
  const uvGroup=({Fire:'湍流',Smoke:'烟雾噪声',Distortion:'流场',Trail:'流纹',Beam:'脉冲噪声'})[m.key]||'主贴图'
  const Group=uv?groupNames[suffix]||uvGroup+' / UV':['cut','edge','edgeGain','width','softness'].includes(n.id)?'边缘与溶解':['columns','rows','fps','startFrame'].includes(n.id)?'序列帧':'外观'
  if(uv)n.name=({speedU:'U 速度',speedV:'V 速度',tiling:'平铺'})[uv[1]]+(suffix?' · '+groupNames[suffix].split(' ')[0]:'')
  const range=limits[n.id]||(uv?(uv[1]==='tiling'?[.01,8]:[-2,2]):null)
  n.ue={[expressionClass(n.type)]:{Group,SortPriority:i,...(range?{SliderMin:range[0],SliderMax:range[1]}:{})}}
 }
 const byId=new Map(nodes.map(n=>[n.id,n])),depth=new Map([['out',0]]),columns=[]
 for(const n of [...nodes].reverse()){
  const d=depth.get(n.id)
  ;(columns[d]??=[]).push(n)
  for(const link of Object.values(n.inputs)){
   const src=byId.get(link.split('.')[0])
   depth.set(src.id,Math.max(depth.get(src.id)??0,d+1))
  }
 }
 columns.forEach((col,i)=>col.reverse().forEach((n,j)=>{n.x=-i*336;n.y=Math.round((j-(col.length-1)*.5)*280)-120}))
 const settings=refraction?{ue:{Material:{RefractionMethod:'RM_2D_OFFSET',RefractionCoverageMode:'RCM_COVERAGE_ACCOUNTED_FOR'}}}:{}
 return {id:materialId(m.key),name:m.name,library:m.key,shading:'unlit',blend,doubleSided:true,nodes,...settings}
}
function installTexture(w,key){
 const t=textureByKey.get(key)
 if(!t)throw Error('未知特效贴图 '+key)
 const found=w.assets.find(a=>a.library===key&&isLibraryTexture(a))
 if(found)return found.id
 const asset=textureAsset(t)
 if(w.assets.some(a=>a.id===asset.id))throw Error('已有同 ID 资源，未覆盖 '+asset.id)
 w.assets.push(asset)
 return asset.id
}
function installMaterial(w,key){
 const spec=materialByKey.get(key)
 if(!spec)throw Error('未知特效材质 '+key)
 const id=materialId(key),found=w.materials.find(m=>m.id===id)
 if(found){
  if(found.library!==(spec.parent||key)||found.parent!==(spec.parent?materialId(spec.parent):undefined))throw Error('已有同 ID 材质，未覆盖 '+id)
  return found
 }
 const texture=k=>installTexture(w,k)
 let m
 if(spec.parent){
  const parent=installMaterial(w,spec.parent),overrides={...spec.values}
  if(parent.nodes.some(n=>n.id==='mainTex'&&n.type==='TextureSample')&&materialByKey.get(spec.parent).cover!==spec.cover)overrides.mainTex=texture(spec.cover)
  m={id,name:spec.name,parent:parent.id,overrides,library:parent.library,nodes:structuredClone(parent.nodes)}
 }else m=makeMaster(spec,texture)
 w.materials.push(m)
 return m
}
let preview
export function libraryPreview(){
 if(!preview){
  const production={materials:[],assets:[]}
  for(const m of [...masters,...variants])installMaterial(production,m.key)
  resolveInstances(production.materials,checkMaterial)
  preview={production}
 }
 return preview
}
export async function prepareVfx(actions){
 const keys=new Set(),w={materials:[],assets:[]}
 for(const a of actions)if(a.op==='vfx'){
  if(materialByKey.has(a.key))installMaterial(w,a.key)
  else keys.add(a.key)
 }
 for(const asset of w.assets)keys.add(asset.library)
 await Promise.all([...keys].map(bytesFor))
}
export function vfxAction(p,a,selected){
 const w=p.production,t=textureByKey.get(a.key)
 if(a.target==='material'){
  const m=installMaterial(w,a.key)
  if(a.actor!==undefined){
   const actor=activeLevel(w).actors.find(o=>o.id===a.actor)
   if(!actor||![...primitives,'model','rig','fx'].includes(actor.kind))throw Error('请选择能使用材质的对象')
   actor.material=m.id
  }
  return
 }
 const id=installTexture(w,a.key)
 if(a.target==='texture')return
 if(a.target==='sprite'){
  const e=p.emitters.find(e=>e.id===(a.emitter??selected))
  if(!e)throw Error('找不到发射器')
  Object.assign(e,{kind:'sprite',material:'texture',texture:spriteFor(a.key),blend:t.blend,spriteAsset:id})
  if(!e.modules.includes('render'))e.modules.push('render')
  e.muted=e.muted.filter(k=>k!=='render')
 }else if(a.target==='sample'){
  const m=w.materials.find(m=>m.id===a.material)
  if(!m)throw Error('请先选择材质')
  if(a.node!==undefined){
   const n=m.nodes?.find(n=>n.id===a.node&&n.type==='TextureSample')
   if(!n)throw Error('请选择纹理采样参数')
   if(m.parent)m.overrides[n.id]=id
   else n.value=id
  }else{
   if(m.parent)throw Error('实例只允许替换父材质已有的贴图参数')
   let i=m.nodes.length
   while(m.nodes.some(n=>n.id==='sample'+i))i++
   m.nodes.push(materialNode('TextureSample','sample'+i,a.x??-550,a.y??Math.max(...m.nodes.map(n=>n.y))+320,{},id,t.name))
  }
 }else throw Error('无效的特效资源目标')
}
