import test from 'node:test'
import assert from 'node:assert/strict'
import {Studio} from '../src/actions.js'
import {validate} from '../src/model.js'
import {evaluateScene} from '../src/pipeline.js'
import {camera} from '../src/gpu.js'
import {normalizeModules} from '../native/modules.mjs'

const frame=(s,zoom=1)=>evaluateScene(s.p,1,1/60,{...camera(),zoom}).project.emitters[0]
test('UE 5.8 quality controls use virtual camera distance and scalar spawn multipliers',()=>{
 const s=new Studio()
 const initial=frame(s)
 s.apply([{op:'scalability',values:{enabled:true,maxDistance:5,minQuality:.6,spawnScale:.5}}])
 assert.equal(frame(s)._culled,true)
 assert.equal(frame(s)._visible,false)
 assert.equal(frame(s)._vars['Emitter.NumParticles'][0],0)
 const e=frame(s,2)
 assert.equal(e._visible,true)
 assert.equal(e._vars['Engine.Owner.LODDistance'][0],4)
 assert.equal(e.rate,initial.rate*.5)
 assert.equal(e._vars['Emitter.SpawnRate'][0],e.rate)
 s.apply([{op:'system',values:{quality:.25}}])
 assert.equal(frame(s,2)._culled,true)
 s.history(false)
 assert.equal(frame(s,2)._culled,false)
 assert.deepEqual(validate(JSON.parse(JSON.stringify(s.p))).emitters[0].scalability,s.e.scalability)
})
test('scalability rejects inverted distance, unsupported fields, malformed numbers atomically',()=>{
 const s=new Studio(),old=s.read()
 for(const values of [{minDistance:20,maxDistance:3},{spawnScale:Infinity},{minQuality:2},{enabled:1},{unknown:3}]){
   assert.throws(()=>s.apply([{op:'set',values:{life:3}},{op:'scalability',values}]))
   assert.deepEqual(s.read(),old)
 }
})
const path='/Niagara/Modules/Update/Forces/V2/PointAttractionForce'
const index=[{kind:'模块',path,key:'PointAttractionForce',versions:[{version:'1.0',deprecated:false,inputs:{'Module.Attraction Strength':'NiagaraFloat','Module.Attractor Position':'Vector3f','Module.Falloff':'NiagaraBool'}},{version:'0.9',deprecated:true}]}]
const req={path,stage:'particleUpdate',id:'a',version:'1.0',inputs:{'Attraction Strength':35,'Attractor Position':[0,1,2],Falloff:true}}
const check=items=>normalizeModules(index,items,{emitters:[{id:'a'}]})
test('native module conversion resolves version and typed inputs from the installed catalog',()=>{
 const spec=check([req])[0]
 assert.equal(spec.path,'Update/Forces/V2/PointAttractionForce')
 assert.deepEqual(spec.version,[1,0])
 assert.deepEqual(spec.inputs.map(i=>i.type),['NiagaraFloat','Vector3f','NiagaraBool'])
})
test('native bridge fails closed on unlisted paths, arbitrary commands and invalid parameter types',()=>{
 for(const patch of [{path:'/Engine/Test'},{id:'b'},{stage:'__proto__'},{stage:'emitterUpdate'},{version:'0.9'},{inputs:{Bad:true}},{inputs:{Falloff:'run'}},{inputs:{'Attraction Strength':NaN}},{inputs:{'Attractor Position':[0,1]}}])assert.throws(()=>check([{...req,...patch}]))
 assert.throws(()=>check([req,req]))
 assert.throws(()=>check(Array(65).fill(req)))
})

