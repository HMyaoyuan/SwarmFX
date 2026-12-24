import test from 'node:test'
import assert from 'node:assert/strict'
import {Studio,catalog} from '../src/actions.js'
import {preset} from '../src/model.js'
import {layeredExample} from '../src/layer-example.js'
import {layerTarget,describeStack,stackReview,withoutLayer} from '../src/layer-review.js'
import {curlNoise} from '../src/curl-field.js'
import {evaluateScene} from '../src/pipeline.js'
import {particleProgram,cpuParticle} from '../src/modules.js'
import {renderOptions,videoOptions} from '../src/render-options.js'
import {decodeProject,encodeProject} from '../src/project-file.js'

function one(p,frame=108,life=2.15,age=.32){
 const e=evaluateScene(p,frame/p.sequence.fps,1/p.sequence.fps,{}).project.emitters[0]
 return cpuParticle(particleProgram(p,p.emitters[0]),e,27,age,life,[.18,.28,.54],[0,0,0],[1,1,1,1],[1,1],1,life*age)
}
test('seeded curl is continuous and has near-zero numerical divergence',()=>{
 const q=[.13,-.27,.39],step=1/256
 for(const seed of [0,17,41]){
  const a=curlNoise(...q,seed)
  assert.deepEqual(a,curlNoise(...q,seed))
  assert.notDeepEqual(a,curlNoise(...q,seed+1))
  const d=q.reduce((n,x,i)=>n+(curlNoise(...q.with(i,x+step),seed)[i]-curlNoise(...q.with(i,x-step),seed)[i])/(2*step),0)
  assert.ok(Math.abs(d)<.01,String(d))
  assert.ok(Math.hypot(...curlNoise(q[0]+.0001,q[1],q[2],seed).map((x,i)=>x-a[i]))<.01)
 }
})
test('layer recipes are repeatable, ordered and atomic and survive project reload',()=>{
 const st=new Studio(preset('basic'))
 st.apply(catalog().layers.example)
 assert.equal(st.p.emitters.length,1)
 assert.equal(st.e.scripts[0].script,st.e.scripts[1].script)
 const saved=encodeProject(st.p)
 assert.throws(()=>st.apply([{op:'layer',id:'em1',instance:'bad',type:'drag'},{op:'layer',id:'em1',instance:'grain',type:'color'}]),/conflict/)
 assert.equal(encodeProject(st.p),saved)
 st.apply([{op:'module',key:'noise',instance:'third',index:1,inputs:{NoiseFrequency:2.1}}])
 assert.equal(st.e.scripts[1].id,'third')
 assert.deepEqual(st.e.scripts[1].inputs.NoiseFrequency,[2.1])
 st.history();assert.equal(encodeProject(st.p),saved)
 st.history(true);assert.equal(st.e.scripts.length,5)
 assert.deepEqual(describeStack(decodeProject(saved).project).hosts[0].layers.map(l=>l.type),['curl','curl','life','glow'])
})
test('one frame is editable without damaging neighboring keys, tangents or shared controls',()=>{
 const st=new Studio(layeredExample())
 const k={op:'layerKey',id:'em1',instance:'light',input:'Intensity',frame:108}
 const points=()=>st.e.curves.di_light_Intensity.points
 const prior=structuredClone(points())
 assert.deepEqual([106,107,108,109,110].map(f=>one(st.p,f).glow),[1,1.52,3.7,2.26,1.65])
 assert.ok(one(st.p,112).size[0]>one(st.p,108).size[0])
 st.apply([{...k,value:2.88}])
 assert.equal(one(st.p).glow,2.88)
 assert.deepEqual(points().filter(a=>a[0]!==1.8),prior.filter(a=>a[0]!==1.8))
 assert.throws(()=>st.apply([{...k,frame:107.5,value:5}]),/frame/)
 assert.throws(()=>st.apply([{...k,instance:'tint',input:'Brightness',value:5}]),/shared/)
 assert.throws(()=>st.apply([{...k,instance:'grain',input:'Envelope',value:.4}]),/frame/)
 st.apply([{op:'layer',instance:'light',curves:{Intensity:{frames:[[0,1],[108,2,.2,-.1],[240,0]]}}}])
 st.apply([{...k,value:1.9}])
 assert.deepEqual(points()[1].slice(0,4),[1.8,1.9,12,-6])
 st.apply([{...k,remove:true}])
 assert.equal(points().length,2)
})
test('private keys fork on copy, shared energy edits propagate, lifetimes retain weight',()=>{
 const st=new Studio(layeredExample())
 const short=one(st.p,108,1.7),long=one(st.p,108,2.8)
 assert.ok(long.size[0]>short.size[0]&&long.glow>short.glow&&long.color[0]>short.color[0])
 st.apply([{op:'instance',instance:'clone',copyFrom:'light',enabled:false}])
 const copy=layerTarget(st.p,'em1/clone').instance
 assert.equal(copy.bindings.Emissive.channel,'User.Energy.Curve')
 assert.notEqual(copy.bindings.Intensity.channel,'di_light_Intensity')
 st.apply([{op:'layerKey',instance:'clone',input:'Intensity',frame:108,value:8}])
 assert.equal(one(st.p).glow,3.7)
 assert.equal(st.e.curves[copy.bindings.Intensity.channel].points.find(p=>p[0]===1.8)[1],8)
 assert.deepEqual(stackReview(st.p).sharedCurveUsers['User.Energy.Curve'],['em1/body.Scale','em1/tint.Brightness','em1/light.Emissive','em1/clone.Emissive'])
 st.apply([{op:'curveKey',key:'User.Energy.Curve',time:.32,value:.35}])
 const dimmed=one(st.p,108,1.7)
 assert.ok(dimmed.size[0]<short.size[0]&&dimmed.color[0]<short.color[0])
})
test('A/B respects unrelated layers, zero envelope, original state and real frame bounds',()=>{
 const p=layeredExample(),saved=encodeProject(p),b=withoutLayer(p,'em1/grain')
 assert.deepEqual(one(p,105,2,.07),one(b,105,2,.07))
 const a1=one(p,108,2,.63),b1=one(b,108,2,.63)
 assert.notDeepEqual(a1.pos,b1.pos)
 assert.deepEqual(a1.color,b1.color)
 assert.notDeepEqual(one(p,112,2,.63).pos,a1.pos)
 assert.throws(()=>withoutLayer(b,'em1/grain'),/disabled/)
 assert.throws(()=>withoutLayer(p,'em1/nope'),/Unknown/)
 assert.equal(encodeProject(p),saved)
 assert.deepEqual(renderOptions(p,{around:0}).times,[0,1/60,2/60])
 assert.deepEqual(renderOptions(p,{around:240}).times,[238/60,239/60,4])
 assert.throws(()=>renderOptions(p,{around:20,times:[0]}),/around/)
 assert.throws(()=>videoOptions(p,{compare:'em1/roll',range:[0,2]}),/PNG/)
 const h=describeStack(p,{emitter:'em1',instance:'light'}).hosts[0]
 assert.equal(h.curves.find(c=>c.channel==='di_light_Intensity').points.length,15)
 assert.ok(h.layers[0].writes.includes('Particles.Glowing'))
})
test('reviews flag matching source and field settings without blocking a distinct emitter',()=>{
 const st=new Studio(preset('basic'))
 st.apply([{op:'layer',instance:'a',type:'curl'},{op:'layer',instance:'b',type:'curl'},{op:'duplicate',id:'em1'}])
 const r=stackReview(st.p)
 assert.equal(r.similarSources.groups[0].length,2)
 assert.equal(r.matchingCurlFields.pairs.length,2)
 st.apply([{op:'set',values:{kind:'mesh'}},{op:'layer',instance:'b',inputs:{NoiseFrequency:6}}])
 const revised=stackReview(st.p)
 assert.equal(revised.similarSources,undefined)
 assert.deepEqual(revised.matchingCurlFields.pairs,[['em1/a','em1/b']])
})
test('Niagara inspector exposes the fields, frame controls and a non-destructive audition',async()=>{
 globalThis.LUCIDE={}
 globalThis.document={querySelector(){return {addEventListener(){},classList:{toggle(){}},dataset:{}}},querySelectorAll(){return []}}
 try{
  const {workbench}=await import('../src/workbench.js')
  const st=new Studio(layeredExample()),ui={time:1.8,fold:{},inspection:'emitter'}
  const api={st,ui,slate:{limits:()=>''},apply:x=>st.apply(x),seek:t=>ui.time=t,renderRight(){},renderLeft(){},view:{draw(){}}}
  const wb=workbench(api),html=wb.inspect(),saved=st.rev
  for(const item of ['id="layerFrame"','data-layer-value="Intensity"','insKey:grain:NoiseStrength','insCompare:em1:roll','insCopy:grain','data-layer-meta="note"'])assert.ok(html.includes(item),item)
  assert.ok(html.indexOf('script-grain')<html.indexOf('data-group="solve"'))
  ui.inspection='system';ui.fold.value_Energy=false
  const links=wb.inspect()
  for(const id of ['body','tint','light'])assert.ok(links.includes('pick:em1:script-'+id))
  ui.inspection='emitter'
  wb.handle('insCompare','em1','grain');assert.equal(ui.bypass,'em1/grain')
  wb.handle('insRestore');assert.equal(ui.bypass,null);assert.equal(st.rev,saved)
  wb.handle('insPrev','light','Intensity');assert.equal(ui.time,107/60)
  wb.handle('insNext','light','Intensity');assert.equal(ui.time,108/60)
  wb.handle('insKey','grain','NoiseStrength')
  assert.deepEqual(st.e.curves.di_grain_NoiseStrength.points,[[1.8,2.45]])
 }finally{delete globalThis.LUCIDE;delete globalThis.document}
})
