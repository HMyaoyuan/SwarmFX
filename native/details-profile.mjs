// Read UHT declarations and editor strings locally. Never substitute an entire
// header, object graph or engine package for a field in the browser catalog.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
const root=process.env.UE59_ENGINE||'E:/UEWork/UnrealEngine-5.9.0-release/Engine'
const installed=process.env.UE58_ENGINE||'D:/Program Files/Epic Games/UE_5.8/Engine'
const work=process.env.FLUX_AUDIT_PROJECT||(process.env.FLUX_PROJECT||'E:/UEWork/FluxNiagara58')+'Audit'
const read=p=>fs.readFileSync(p,'utf8').replaceAll('\r','')
const base='Source/Runtime/Engine/',classes=base+'Classes/',materials=base+'Public/Materials/'
const paths={}
for(const key of ['ActorComponent','SceneComponent','LightComponentBase','LightComponent','LocalLightComponent','PointLightComponent','SpotLightComponent','DirectionalLightComponent','SkyLightComponent','RectLightComponent','ExponentialHeightFogComponent','PrimitiveComponent','MeshComponent','SkinnedMeshComponent','SkeletalMeshComponent','StaticMeshComponent'])paths[key]=classes+'Components/'+key+'.h'
for(const key of ['SkeletalMesh','SkinnedAsset','PostProcessVolume'])paths[key]=classes+'Engine/'+key+'.h'
for(const key of ['AnimationAsset','AnimSequenceBase','AnimSequence'])paths[key]=classes+'Animation/'+key+'.h'
for(const k of ['Light','PointLight','SpotLight','DirectionalLight','RectLight','SkyLight','StaticMeshActor','ExponentialHeightFog','Brush','StreamableRenderAsset'])paths[k]=classes+'Engine/'+k+'.h'
paths.Info=classes+'GameFramework/Info.h'
paths.Actor=classes+'GameFramework/Actor.h'
paths.Volume=classes+'GameFramework/Volume.h'
paths.CameraActor=classes+'Camera/CameraActor.h'
paths.CineCameraActor='Source/Runtime/CinematicCamera/Public/CineCameraActor.h'
paths.NiagaraActor='Plugins/FX/Niagara/Source/Niagara/Public/NiagaraActor.h'
paths.SkeletalMeshActor=classes+'Animation/SkeletalMeshActor.h'
paths.FXSystemComponent=base+'Public/FXSystemComponent.h'
paths.PostProcessSettings=classes+'Engine/Scene.h'
paths.CameraComponent=classes+'Camera/CameraComponent.h'
paths.CineCameraComponent='Source/Runtime/CinematicCamera/Public/CineCameraComponent.h'
paths.NiagaraComponent='Plugins/FX/Niagara/Source/Niagara/Public/NiagaraComponent.h'
for(const key of ['MaterialInterface','Material','MaterialExpression'])paths[key]=materials+key+'.h'
const wp=JSON.parse(read('src/workspace-profile.json'))
for(const key of new Set([...Object.keys(wp.expressions),'Constant','VectorParameter','ScalarParameter','TextureSample','TextureSampleParameter','Parameter','TextureBase','ComponentMask','Noise','Sine','Cosine','Time','Clamp','Min','Max','SmoothStep','WorldPosition','VertexNormalWS','RerouteBase','ExternalCodeBase','ParticleColor','DotProduct','CrossProduct','Length','Distance','AppendVector','Frac','Floor','Abs','Saturate']))paths['MaterialExpression'+key]=materials+'MaterialExpression'+key+'.h'
// FTextLocalizationResource::LoadFromArchive, optimized version 3, FTextKey with hash.
function localization(domain){
 const f=path.join(installed,'Content/Localization',domain,'zh-Hans',domain+'.locres')
 const dict=new Map()
 if(!fs.existsSync(f))return dict
 const buf=fs.readFileSync(f);if(buf[16]!==3)return dict
 let p=Number(buf.readBigInt64LE(17))
 const int=()=>{const v=buf.readInt32LE(p);p+=4;return v}
 const str=()=>{const n=int();if(!n)return '';const i=p;p+=n<0?-n*2:n;return buf.toString(n<0?'utf16le':'utf8',i,p-(n<0?2:1))}
 const entries=Array.from({length:int()},()=>{const s=str();int();return s})
 p=29;const namespaces=int()
 for(let j=0;j<namespaces;j++){
  int();str();const count=int()
  for(let i=0;i<count;i++){int();const id=str();int();const text=entries[int()];if(text)dict.set(id,text)}
 }
 return dict
}
const names=localization('PropertyNames'),categories=localization('Category')
const meta=(s,k)=>new RegExp('(?:^|[,(\\s])'+k+'\\s*=\\s*(?:"([^"]+)"|([\\w|.:!+-]+))','i').exec(s)?.slice(1).find(Boolean)
const close=(s,i,l,r)=>{
 let n=0,quote=false
 for(;i<s.length;i++){
  if(s[i]==='"'&&s[i-1]!=='\\')quote=!quote
  if(!quote){if(s[i]===l)n++;else if(s[i]===r&&!--n)return i}
 }
 return -1
}
const result={}
for(const [owner,rel] of Object.entries(paths)){
 const f=path.join(root,rel);if(!fs.existsSync(f))continue
 const orig=read(f)
 const src=orig.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g,s=>s.replace(/[^\n]/g,' '))
 const match=new RegExp('(?:class|struct)\\s+(?:\\w+_API\\s+)?[UFA]'+owner+'\\s*(?::\\s*public\\s+[UFA](\\w+)[^;{]*)?\\{').exec(src)
 if(!match)continue
 const begin=match.index+match[0].length-1,end=close(src,begin,'{','}')
 const i=src.lastIndexOf('UCLASS(',begin),cls=i>=0?src.slice(i,match.index):''
 const kw=k=>(cls.match(new RegExp(k+'\\s*=\\s*\\(([^)]*)\\)','i'))?.[1]||'').split(/[\s,"]+/).filter(Boolean)
 const fields=[]
 for(const m of src.slice(begin,end<0?undefined:end).matchAll(/\bUPROPERTY\s*\(/g)){
  const at=begin+m.index,p=at+m[0].length-1,q=close(src,p,'(',')')
  if(q<0)continue
  const args=src.slice(p+1,q)
  if(!/\b(EditAnywhere|EditDefaultsOnly|EditInstanceOnly|Interp)\b/i.test(args))continue
  const declaration=src.slice(q+1,src.indexOf(';',q)).trim().replace(/\s+/g,' ').replace(/UE_DEPRECATED\([^)]*\)\s*/g,'')
  const prop=/^(.+?)[\s*]+(\w+)\s*(?:(:\s*1\b)|(?:\[[^\]]+\]))?\s*(?:=.*|\{.*\})?$/.exec(declaration)
  if(!prop)continue
  const [,type,key,bit]=prop
  if(/_DEPRECATED$/.test(key)||fields.some(x=>x.key===key))continue
  const group=meta(args,'Category')||owner
  const field={key,type:bit?'bool':type,group,line:src.slice(0,at).split('\n').length}
  const label=names.get(owner+':'+key)||meta(args,'DisplayName')
  if(label)field.label=label.trim()
  const cat=categories.get(group)
  if(cat)field.category=cat.trim()
  for(const k of ['ClampMin','ClampMax','UIMin','UIMax','Units','EditCondition','DisplayAfter','DisplayPriority']){
   const s=meta(args,k);if(s!=null)field[k]=Number.isFinite(Number(s))?Number(s):s
  }
  for(const k of ['AdvancedDisplay','Interp','EditConditionHides','InlineEditConditionToggle','EditDefaultsOnly','EditInstanceOnly'])if(new RegExp('\\b'+k+'\\b','i').test(args))field[k]=true
  fields.push(field)
 }
 result[owner]={path:rel,parent:match[1],hidden:kw('HideCategories'),priority:kw('PrioritizeCategories'),fields}
}
assert.ok(result.Material.fields.length>80&&result.LightComponent.fields.length>30&&result.AnimSequence.fields.length>12)
const target='src/details-profile.json'
const old=fs.existsSync(target)?JSON.parse(read(target)):{}
const cdo=path.join(work,'details-defaults.json')
const props=fs.existsSync(cdo)?JSON.parse(read(cdo)):old.defaults||{}
delete props.unreadable
for(const [name,item] of Object.entries(result)){
 for(const f of item.fields){
  const prev=old.classes?.[name]?.fields.find(p=>p.key===f.key)
  if(!names.size&&prev?.label)f.label=prev.label
  if(!categories.size&&prev?.category)f.category=prev.category
 }
}
fs.writeFileSync(target,JSON.stringify({classes:result,defaults:props},null,2)+'\n')
console.log('UE properties',Object.keys(result).length,'classes/structs',Object.values(result).reduce((n,c)=>n+c.fields.length,0),'declarations')
if(process.argv.includes('--schema')){
 fs.mkdirSync(work,{recursive:true})
 fs.writeFileSync(path.join(work,'details-schema.json'),JSON.stringify(result))
}
