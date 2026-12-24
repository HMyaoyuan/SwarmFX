import test from 'node:test'
import assert from 'node:assert/strict'
import {Studio,catalog} from '../src/actions.js'
import {layeredExample} from '../src/layer-example.js'
import {preset} from '../src/model.js'
import {moveRow,stackRows,stackSteps} from '../src/stack-order.js'
import {dropAction,installStackDrag} from '../src/stack-drag.js'
import {describeStack,stackReview,withoutLayer} from '../src/layer-review.js'
import {decodeProject,encodeProject} from '../src/project-file.js'
import {evaluateScene} from '../src/pipeline.js'

const order=(st,phase='particleUpdate',e=st.e)=>stackRows(st.p,e,phase)
const move=(patch)=>({op:'stackMove',id:'em1',...patch})
test('the same ordered stack drives CLI inspection, save, bypass, undo and redo',()=>{
 const st=new Studio(layeredExample()),old=encodeProject(st.p)
 assert.equal(st.e.stackOrder,undefined)
 st.apply(catalog().stack.examples)
 const expected=['script-grain','color','vortex','size','script-roll','script-mass','script-body','script-tint','script-light','solve']
 assert.deepEqual(order(st),expected)
 const bytes=encodeProject(st.p),p=decodeProject(bytes).project
 assert.deepEqual(stackSteps(p,p.emitters[0]).particleUpdate,expected)
 assert.deepEqual(describeStack(p).hosts[0].order.particleUpdate,expected)
 assert.deepEqual(describeStack(withoutLayer(p,'em1/grain')).hosts[0].order.particleUpdate,expected)
 st.history();assert.equal(encodeProject(st.p),old)
 st.history(true);assert.equal(encodeProject(st.p),bytes)
 st.apply([{op:'module',key:'color',enabled:false},{op:'instance',instance:'grain',enabled:false}])
 assert.deepEqual(order(st),expected)
 st.apply([{op:'instance',instance:'grain',remove:true},{op:'module',key:'color',remove:true}])
 assert.deepEqual(order(st),expected.slice(2))
})
test('all same-stage insertion gaps preserve every other row in relative order',()=>{
 const p=layeredExample(true),keys=stackRows(p,p.emitters[0],'particleUpdate')
 for(const key of keys)for(const anchor of keys)for(const edge of ['before','after']){
  const draft=structuredClone(p),expected=keys.slice()
  if(key!==anchor){
   expected.splice(expected.indexOf(key),1)
   expected.splice(expected.indexOf(anchor)+Number(edge==='after'),0,key)
  }
  moveRow(draft,move({key,[edge]:anchor}),()=>key)
  assert.deepEqual(stackRows(draft,draft.emitters[0],'particleUpdate'),expected,[key,edge,anchor].join(' '))
 }
})
test('header, upper/lower half, adjacent no-ops, stage usage and protected target checks',()=>{
 const st=new Studio(layeredExample()),src={id:'em1',key:'script-grain'},dst={to:'em1',stage:'particleUpdate'}
 st.apply([dropAction(st.p,src,dst)])
 assert.equal(order(st)[0],src.key)
 assert.equal(dropAction(st.p,src,dst),null)
 assert.equal(dropAction(st.p,src,{...dst,row:'vortex',below:false}),null)
 st.apply([dropAction(st.p,src,{...dst,row:'size',below:true})])
 assert.deepEqual(order(st).slice(0,4),['vortex','size','script-grain','color'])
 st.apply([dropAction(st.p,src,{...dst,row:'vortex',below:false})])
 assert.equal(order(st)[0],src.key)
 const rev=st.rev
 assert.throws(()=>st.apply([move({key:'color',after:'script-roll'}),move({instance:'grain',before:'shape'})]),/阶段/)
 assert.equal(st.rev,rev)
 assert.throws(()=>st.apply([move({instance:'grain',after:'absent'})]),/阶段|落点/)
 assert.throws(()=>st.apply([move({key:'solve',before:'color',copy:true})]),/内置/)
 assert.throws(()=>st.apply([move({key:'render',after:'size'})]),/阶段/)
})
test('module usages allow an explicit compatible phase switch without moving every instance',()=>{
 const st=new Studio(preset('basic'))
 st.apply([
  {op:'defineModule',module:{id:'write',name:'Offset',source:'Particles.Position.x += 1',stage:'particleUpdate',usages:['particleSpawn']}},
  {op:'instance',script:'write',instance:'one'},{op:'instance',script:'write',instance:'two'},
  move({instance:'one',after:'shape'})
 ])
 assert.deepEqual(order(st,'particleSpawn'),['shape','script-one','motion'])
 assert.ok(order(st).includes('script-two'))
 assert.equal(st.p.library[0].stage,'particleUpdate')
 const prog=evaluateScene(st.p,1,1/60,{}).project.emitters[0]._program
 assert.deepEqual(prog.scripts.map(a=>a.stage),['particleSpawn','particleUpdate'])
 st.apply([move({instance:'one',before:'script-two'})])
 assert.deepEqual(order(st,'particleSpawn'),['shape','motion'])
 assert.equal(st.e.scripts[0].stage,undefined)
})
test('copy and cross-emitter move preserve authored inputs, private keys and shared references',()=>{
 const st=new Studio(layeredExample())
 st.apply([{op:'add',id:'other'},move({instance:'light',to:'other',copy:true,as:'flash',before:'color'}),move({instance:'grain',to:'other',after:'script-flash'})])
 const [src,dst]=st.p.emitters,flash=dst.scripts.find(a=>a.id==='flash')
 assert.ok(src.scripts.some(a=>a.id==='light'))
 assert.ok(!src.scripts.some(a=>a.id==='grain'))
 assert.equal(flash.bindings.Emissive.channel,'User.Energy.Curve')
 assert.notEqual(flash.bindings.Intensity.channel,'di_light_Intensity')
 assert.deepEqual(src.curves.di_light_Intensity,dst.curves[flash.bindings.Intensity.channel])
 assert.equal(dst.scripts.find(a=>a.id==='grain').label,'小场 · 撕开边缘')
 assert.deepEqual(order(st).slice(3,6),['script-flash','script-grain','color'])
 st.apply([{op:'layerKey',id:'other',instance:'flash',input:'Intensity',frame:108,value:1.4}])
 assert.equal(st.p.emitters[0].curves.di_light_Intensity.points.find(p=>p[0]===1.8)[1],3.7)
 assert.throws(()=>st.apply([move({key:'size',to:'other',before:'color'})]),/未覆盖/)
 st.apply([{op:'module',id:'other',key:'size',remove:true},move({key:'size',to:'other',copy:true,after:'script-grain'})])
 assert.equal(st.e.size,src.size)
 assert.deepEqual(st.e.curves.size,src.curves.size)
})
test('emitter scripts observe Spawn Rate at its slot and solver dependencies are reported',()=>{
 const st=new Studio(layeredExample())
 st.apply([
  {op:'defineModule',module:{id:'setRate',stage:'emitterUpdate',name:'rate',source:'Emitter.SpawnRate = 4'}},
  {op:'defineModule',module:{id:'readRate',stage:'emitterUpdate',name:'read',source:'Emitter.Radius = Emitter.SpawnInterval'}},
  {op:'instance',script:'setRate',instance:'setRate'},{op:'instance',script:'readRate',instance:'readRate'},
  move({key:'spawn',before:'script-readRate'})
 ])
 assert.equal(evaluateScene(st.p,.5,1/60,{}).project.emitters[0].radius,.25)
 st.apply([move({key:'spawn',after:'script-readRate'}),move({instance:'roll',after:'solve'})])
 assert.ok(evaluateScene(st.p,.5,1/60,{}).project.emitters[0].radius<.01)
 assert.deepEqual(stackReview(st.p).afterSolve.layers,['em1/roll'])
 st.apply([move({instance:'roll',before:'solve'})])
 assert.equal(stackReview(st.p).afterSolve,undefined)
})
test('overview, details and arrow buttons agree on the same interleaved sequence',async()=>{
 const dom=new Map()
 globalThis.LUCIDE={}
 globalThis.document={querySelector(s){
  if(!dom.has(s))dom.set(s,{addEventListener(){},classList:{toggle(){}},dataset:{},style:{setProperty(){}},clientWidth:260,clientHeight:80,querySelector(){return {}},querySelectorAll(){return []}})
  return dom.get(s)
 },querySelectorAll(){return []}}
 try{
  const {workbench}=await import('../src/workbench.js')
  const st=new Studio(layeredExample()),ui={time:1.8,fold:{},inspection:'emitter',leftTab:'user'}
  const wb=workbench({st,ui,slate:{limits:()=>'',leftTabs:()=>''},apply:x=>st.apply(x)})
  wb.handle('insUp','roll')
  assert.deepEqual(order(st).slice(0,4),['vortex','size','script-roll','color'])
  wb.handle('rowDown','size')
  assert.deepEqual(order(st).slice(0,4),['vortex','script-roll','size','color'])
  st.apply([move({instance:'grain',after:'solve'})])
  wb.left()
  const board=dom.get('#board').innerHTML,details=wb.inspect()
  const same=[...order(st,'emitterUpdate'),...order(st,'particleSpawn'),...order(st)]
  assert.deepEqual([...board.matchAll(/data-row="([^"]+)"/g)].map(m=>m[1]),same)
  assert.deepEqual([...details.matchAll(/data-group="([^"]+)"/g)].map(m=>m[1]).filter(k=>same.includes(k)),same)
  assert.ok(details.includes('fixSolve:em1:grain')&&board.includes('fixSolve:em1:grain'))
  wb.handle('fixSolve','em1','grain')
  assert.ok(!wb.inspect().includes('fixSolve:em1:grain'))
 }finally{delete globalThis.LUCIDE;delete globalThis.document}
})
test('drag dispatch chooses the real half of a row and cleans up the insertion line',()=>{
 const listeners={},st=new Studio(layeredExample()),classes=new Set()
 const root={addEventListener:(k,fn)=>listeners[k]=fn,contains:()=>true}
 globalThis.document=root
 try{
  const node=row=>({dataset:{row,phase:'particleUpdate',card:'em1'},closest(s){return s==='[data-path]'?null:this},getBoundingClientRect:()=>({top:100,height:20}),classList:{toggle(k,on){if(on)classes.add(k);else classes.delete(k)},remove(...keys){for(const k of keys)classes.delete(k)}}})
  const target=node('vortex'),transfer={setData(){}},ev={target,dataTransfer:transfer,preventDefault(){},clientY:102}
  let selected
  installStackDrag(root,{st,apply:a=>st.apply(a),toast:assert.fail},(id,k)=>selected=[id,k])
  listeners.dragstart({...ev,target:node('script-grain')})
  listeners.dragover(ev);assert.ok(classes.has('dropBefore'))
  ev.clientY=115;listeners.dragover(ev);assert.ok(classes.has('dropAfter')&&!classes.has('dropBefore'))
  listeners.drop(ev);assert.equal(classes.size,0)
  assert.deepEqual(order(st).slice(0,3),['vortex','script-grain','size'])
  assert.deepEqual(selected,['em1','script-grain'])
  listeners.dragstart({...ev,target:node('script-roll')});listeners.drop({...ev,ctrlKey:true})
  assert.equal(st.e.scripts.length,7)
  assert.notEqual(selected[1],'script-roll')
 }finally{delete globalThis.document}
})
