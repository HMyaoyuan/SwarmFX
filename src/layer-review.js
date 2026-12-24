import {phaseOf,stackSteps} from './stack-order.js'
import {compileModule} from './modules.js'
import {layerType} from './particle-layers.js'
import {getChannel} from './user-schema.js'

export function layerTarget(p,target){
 if(typeof target!=='string'||target.split('/').length!==2)throw Error('Select one layer with EMITTER/INSTANCE, e.g. em1/grain')
 const [host,id]=target.split('/')
 const e=host==='system'?p:p.emitters.find(x=>x.id===host)
 const instance=e?.scripts.find(x=>x.id===id)
 if(!instance)throw Error('Unknown module instance '+target+'. Inspect the stack first.')
 const def=p.library.find(m=>m.id===instance.script)
 return {e,instance,def,title:instance.label||def.name}
}
// Only the instance being auditioned changes. Keep the saved project, undo
// history, external file revision and other hosts of the same script untouched.
export function withoutLayer(p,target){
 const {e,instance}=layerTarget(p,target)
 if(!instance.enabled)throw Error('Layer '+target+' is already disabled')
 const copy={...e,scripts:e.scripts.map(s=>s===instance?{...s,enabled:false}:s)}
 return e===p?copy:{...p,emitters:p.emitters.map(o=>o===e?copy:o)}
}

// Resolve nested Curve inputs, including scales and random range endpoints.
// Use the same list for links in the editor and the CLI's impact report.
export function layerCurveUsers(p){
 const users=new Map(),seen=new Set()
 for(const e of [p,...p.emitters])for(const a of e.scripts){
  const host=e===p?'system':e.id
  const visit=(b,pin)=>{
   if(!b||typeof b!=='object')return
   for(const channel of [b.channel,b.loCurve,b.hiCurve,...(Array.isArray(b.channels)?b.channels:[])]){
    if(typeof channel!=='string'||!channel.startsWith('User.'))continue
    const key=channel+'|'+host+'/'+a.id+'.'+pin
    if(seen.has(key))continue
    seen.add(key)
    if(!users.has(channel))users.set(channel,[])
    users.get(channel).push({host,instance:a.id,pin,label:a.label||p.library.find(d=>d.id===a.script).name,enabled:a.enabled&&e.enabled!==false})
   }
   for(const v of Object.values(b))visit(v,pin)
  }
  for(const [k,b] of Object.entries(a.bindings||{}))visit(b,k)
 }
 return users
}

export function afterSolve(p,e){
 if(!e.stackOrder?.particleUpdate||!e.solve)return []
 const order=e.stackOrder.particleUpdate,late=order.slice(order.indexOf('solve')+1)
 const forceTargets=['Particles.Acceleration','Particles.Velocity','Particles.Mass','Particles.Drag']
 return e.scripts.filter(a=>a.enabled&&late.includes('script-'+a.id)&&
  compileModule(p.library.find(m=>m.id===a.script),p).lines.some(l=>forceTargets.includes(l.target))).map(a=>a.id)
}

// Report concrete overlap, never an emitter quota or an aesthetic score.
// Different event sources, spawn windows, local spaces and renderers are
// legitimate reasons to keep separate emitters. A match merits a review only.
export function stackReview(p,actions=[]){
 const groups=new Map(),overlap=[],sameField=[],noSolver=[],late=[],unlabelled=[],frames=new Set(),audition=new Set()
 for(const e of p.emitters){
  if(!e.enabled||e.receiver)continue
  for(const id of afterSolve(p,e))late.push(e.id+'/'+id)
  const signature=JSON.stringify([e.start,e.end,e.prewarm,e.timing,e.burst>0,e.rate>0,e.shape,e.radius,e.width,e.x,e.y,e.z,e.kind,e.material,e.model,e.spriteAsset,e.blend,e.bindings?.x,e.bindings?.y,e.bindings?.z,p.sequence.tracks.filter(t=>t.target===e.id&&['x','y','z','rate'].includes(t.key)).map(({key,keys})=>[key,keys])])
  if(!groups.has(signature))groups.set(signature,[])
  groups.get(signature).push(e.id)
  const fields=new Map()
  for(const a of e.scripts){
   if(!a.enabled)continue
   const target=e.id+'/'+a.id,def=p.library.find(d=>d.id===a.script),type=layerType(def)
   if(type&&!a.label)unlabelled.push(target)
   if(!e.solve&&['curl','acceleration','drag','velocity'].includes(type))noSolver.push(target)
   if(type==='curl'){
    const params=compileModule(def,p).params
    const field=JSON.stringify(['NoiseFrequency','Seed','FieldVelocity','FieldOffset'].map(k=>a.bindings?.[k]||a.links?.[k]||a.inputs[k]||params[k]))
    if(fields.has(field))sameField.push([fields.get(field),target])
    else fields.set(field,target)
   }
   for(const edit of actions){
    if(edit.instance===a.id&&(!edit.id||edit.id===e.id))audition.add(target)
    if(edit.op==='layerKey'&&Number.isInteger(edit.frame))frames.add(edit.frame)
   }
  }
 }
 for(const list of groups.values())if(list.length>1)overlap.push(list)
 const linked=Object.fromEntries([...layerCurveUsers(p)].filter(([,v])=>v.length>1).map(([k,v])=>[k,v.map(u=>u.host+'/'+u.instance+'.'+u.pin)]))
 const review={}
 if(overlap.length)review.similarSources={groups:overlap,check:'Same timing, shape, origin and renderer settings. Check distinct roles before adding emitters. Try named layers for motion or shading on the same particles.'}
 if(sameField.length)review.matchingCurlFields={pairs:sameField,check:'These sample the same field. Compare each contribution before keeping both.'}
 if(noSolver.length)review.solverDisabled=noSolver
 if(late.length)review.afterSolve={layers:late,check:'A force or velocity write follows Solve Forces and Velocity. Move the instance before solve for it to affect the current position.'}
 if(unlabelled.length)review.needsLabel=unlabelled
 if(Object.keys(linked).length)review.sharedCurveUsers=linked
 if(audition.size)review.compare=[...audition]
 if(frames.size)review.around=[...frames]
 return review
}

export function describeStack(p,{emitter,instance}={}){
 if(instance&&!emitter)throw Error('Choose an emitter when inspecting an instance')
 if(instance)layerTarget(p,emitter+'/'+instance)
 const hosts=emitter==='system'?[p]:p.emitters.filter(e=>emitter===undefined||e.id===emitter)
 if(!hosts.length)throw Error('Unknown emitter. Use read --summary for ids.')
 const report={fps:p.sequence.fps,duration:p.duration,hosts:[],...(!instance?{review:stackReview(p)}:{})}
 for(const e of hosts){
  const id=e===p?'system':e.id,links=new Map(),curves=new Map()
  const chain=e.scripts.filter(a=>!instance||a.id===instance).map(a=>{
   const def=p.library.find(d=>d.id===a.script),program=compileModule(def,p)
   const inputs=instance?{...program.params,...a.inputs}:a.inputs
   const visit=(b,pin)=>{
    if(!b||typeof b!=='object')return
    if(b.mode==='parameter'){
     if(!links.has(b.path))links.set(b.path,[])
     links.get(b.path).push(pin)
    }
    if(b.mode==='curve')for(const name of b.channels||[b.channel]){
     const c=getChannel(p,e,name)
     if(!c)continue
     if(!curves.has(name))curves.set(name,{channel:name,type:c.type,keys:c.points.length,uses:[],...(instance?{points:c.points}:{})})
     curves.get(name).uses.push({pin,index:b.index?.path??'dynamic'})
    }
    for(const child of Object.values(b))visit(child,pin)
   }
   for(const [k,b] of Object.entries(a.bindings||{}))visit(b,a.id+'.'+k)
   for(const [k,path] of Object.entries(a.links||{}))visit({mode:'parameter',path},a.id+'.'+k)
   const writes=[...new Set(program.lines.map(l=>l.target).filter(k=>!k.startsWith('Local.')))]
   return {instance:a.id,type:layerType(def),module:def.name,stage:phaseOf(p,a),enabled:a.enabled,label:a.label,note:a.note,inputs,links:a.links,bindings:a.bindings,writes,...(instance?{source:def.source,reads:program.refs}:{})}
  })
  const item={id,name:e.name,order:stackSteps(p,e),layers:chain,curves:[...curves.values()],connections:Object.fromEntries(links)}
  if(e!==p)Object.assign(item,{enabled:e.enabled,source:{shape:e.shape,origin:[e.x,e.y,e.z],renderer:e.kind,rate:e.rate,burst:e.burst,interval:[e.start,e.end]},life:e.life,lifeRandom:e.timing.lifeRandom,solver:e.solve,modules:e.modules.map(k=>e.muted.includes(k)?'-'+k:k),tracks:p.sequence.tracks.filter(t=>t.target===id).map(t=>({key:t.key,keys:t.keys.length}))})
  report.hosts.push(item)
 }
 return report
}
