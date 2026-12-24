import test from 'node:test'
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {validate,preset,assets,emitter,bake,population,animated,channels,groups} from '../src/model.js'
import {hash,curveAt,curve,gradient,graphFn,initialGraph,expression,ops} from '../src/math.js'
import {Studio,catalog,localRequest} from '../src/actions.js'
import {createCPU} from '../src/cpu.js'
import {Flow,interpolate} from '../src/fluid.js'
import {camera,uniform,materialBytes} from '../src/gpu.js'

test('all seven presets round-trip and bake every channel without NaN',()=>{
  for(const k of Object.keys(assets)){
    const p=validate(preset(k))
    assert.deepEqual(validate(JSON.parse(JSON.stringify(p))),p)
    for(const e of p.emitters){
      assert.deepEqual(Object.keys(e.curves).sort(),Object.keys(channels).sort())
      assert.ok(bake(e,p,1).every(Number.isFinite))
      assert.ok(uniform(e,1,600,400,1,camera(),.01,500).every(Number.isFinite))
    }
  }
})
test('Hermite interpolation, independent tangent, wrap, mirror, step and reverse',()=>{
 const a=curve([[0,0,null,0],[1,1,0]])
 assert.equal(curveAt(a,.5),.5)
 assert.equal(curveAt(a,.25),.15625)
 assert.equal(curveAt({...a,wrap:'repeat'},1.25),.15625)
 assert.equal(curveAt({...a,wrap:'mirror'},1.75),.15625)
 assert.equal(curveAt({...a,type:'step'},.75),0)
 assert.equal(curveAt({...a,type:'linear',reverse:true},.25),.75)
 assert.deepEqual(gradient([[0,'#000000'],[1,'#ffffff']],.5),[.5,.5,.5])
})
test('expressions and vector functions are deterministic and isolated',()=>{
 const f=str=>expression(str)({pi:Math.PI,time:1,age:.4})
 assert.equal(f('1+2*3+sin(pi/2)'),8)
 assert.equal(f('dot(vec3(1,2,3),vec3(4,5,6))'),32)
 assert.equal(f('z(cross(vec3(1,0,0),vec3(0,1,0)))'),1)
 assert.equal(f('length(normalize(vec2(3,4)))'),1)
 assert.equal(f('smoothstep(0,1,0.5)'),.5)
 assert.equal(f('2^3^2'),512)
 assert.equal(f('perlin(age,0.1,1)'),f('perlin(age,0.1,1)'))
 assert.throws(()=>f('alert(1)'));assert.throws(()=>f('globalThis.location.href'));assert.throws(()=>f('sin(1,2)'))
 for(const [k,n] of Object.entries(ops))assert.ok(Number.isFinite(f(k+'('+Array(n).fill('.42').join(',')+')')),k)
})
test('graph depends on linked values, rejects dangling ports and cycles',()=>{
 const graph=initialGraph();assert.ok(graphFn(graph)({age:.25})>2)
 graph.nodes[1].args[0]={link:4};assert.throws(()=>graphFn(graph),/循环/)
 graph.nodes[1].args[0]={link:999};assert.throws(()=>graphFn(graph),/找不到/)
})
test('commands are atomic and revision conflicts preserve manual edits',()=>{
 const s=new Studio(),initial=s.read()
 assert.throws(()=>s.apply([{op:'set',values:{life:8}},{op:'set',values:{rate:NaN}}]))
 assert.deepEqual(s.read(),initial)
 s.apply([{op:'set',values:{rate:10}},{op:'curve',key:'alpha',value:curve([[0,1],[1,0]])}])
 assert.equal(s.e.rate,10)
 assert.throws(()=>s.apply([{op:'remove'}],'stale',initial.revision),/重新读取/)
 s.history();assert.deepEqual(s.p,initial.p)
 s.history(true);assert.equal(s.e.rate,10)
})
test('Chinese requests target the second layer and preserve other curves',()=>{
 const s=new Studio(),initial=s.read()
 s.apply(localRequest('保留我刚才调整的曲线，把第二层旋转速度降低一半，增加一点噪声扰动。',s))
 assert.equal(s.p.emitters[1].spin,initial.p.emitters[1].spin*.5)
 assert.ok(s.p.emitters[1].noise>initial.p.emitters[1].noise)
 assert.deepEqual(s.e,initial.p.emitters[0])
 s.apply(localRequest('创建一个蓝色能量球',s));assert.equal(s.p.emitters.length,3)
 s.apply(localRequest('改成青蓝紫渐变，增加一点噪声',s));assert.equal(s.e.palette.length,3)
})
test('dynamic inputs, graph, curves and module muting influence LUT',()=>{
 const s=new Studio()
 s.apply([{op:'bind',key:'radius',value:{mode:'expression',expr:'input*time'}},{op:'bind',key:'size',value:{mode:'graph'}},{op:'module',key:'noise',enabled:false}])
 const a=bake(s.e,s.p,.25),b=bake(s.e,s.p,.75)
 assert.ok(animated(s.e));assert.ok(b[15]>a[15]);assert.equal(a[8],0);assert.ok(a[24*64]>1.8)
 s.apply([{op:'module',key:'noise',remove:true},{op:'module',key:'gravity',index:0}]);assert.equal(s.e.modules[3],'gravity');assert.ok(!s.e.modules.includes('noise'))
})
test('import rejects duplicate ids, out-of-range data, unknown operations and hostile fields',()=>{
 const s=new Studio(),p=s.read().p
 p.emitters.push(p.emitters[0]);assert.throws(()=>validate(p))
 assert.throws(()=>s.apply([{op:'set',values:{data:[1,2]}}]))
 assert.throws(()=>s.apply([{op:'set',values:{material:'texture',texture:'bad'}}]))
 assert.throws(()=>s.apply([{op:'module',key:'toString'}]))
 assert.throws(()=>s.apply([{op:'bind',key:'x',value:{mode:'expression',expr:'window.open(1)'}}]))
 assert.throws(()=>s.apply([{op:'curve',key:'size',value:{points:[[0,1],[0,0]]}}]))
 assert.throws(()=>s.apply([{op:'not-an-action'}]))
 assert.throws(()=>s.apply([{op:'set',values:{constructor:'x'}}]))
})
test('flow advances on fixed steps, transports density, and resets on backwards seek',()=>{
 const flow=new Flow(),e=preset('smoke').emitters[0]
 flow.step(e,0);const first=flow.data.slice();flow.step(e,.1)
 assert.ok(flow.data.every(Number.isFinite));assert.notDeepEqual(flow.data,first)
 assert.ok(interpolate(flow.data,10,4,10,3)>.2)
 flow.step(e,0);assert.deepEqual(flow.data,first)
})
test('function plugins, timeline, custom mesh, texture, add/duplicate/remove and limits',()=>{
 const s=new Studio(preset('basic'))
 s.apply([{op:'install',name:'fade',target:'alpha',expr:'1-age'},{op:'add',id:'t',values:{shape:'data',data:[0,0,0,1,1,1],start:1,end:3,texture:btoa('a'.repeat(96*96*4)),material:'texture'}}])
 assert.equal(s.p.plugins.length,1);assert.equal(materialBytes(s.e).length,36864);assert.equal(population(s.e,0,1),0);assert.ok(population(s.e,1,1)>0);assert.equal(population(s.e,3,1),0)
 s.apply([{op:'set',values:{kind:'mesh',model:'custom',mesh:[0,0,0,1,0,0,0,1,0]}},{op:'duplicate'},{op:'remove'}])
 assert.equal(s.p.emitters.length,2);assert.equal(s.p.emitters[1].model,'custom')
 s.apply([{op:'system',values:{duration:10}}]);assert.equal(s.e.end,10)
})
test('CPU fallback draws all preset families and procedural materials',()=>{
 const cpu=createCPU(()=>createCanvas(48,48)),ctx=createCanvas(384,256).getContext('2d')
 let i=0
 for(const key of Object.keys(assets)){
   const p=validate(preset(key));p.quality=.25
   const result=cpu.draw(ctx,p,1.5,camera(),384,256,1,1/60,++i)
   assert.ok(result.count>0)
   assert.ok(ctx.getImageData(0,0,384,256).data.some((x,j)=>j%4!==3&&x>35),key)
 }
 for(const material of ['ring','diamond','spark','texture']){
   const p=preset('basic');Object.assign(p.emitters[0],{material,texture:btoa('a'.repeat(96*96*4)),uvSpin:2})
   assert.ok(cpu.draw(ctx,p,2,camera(),384,256,1,.01,++i).count>0)
 }
})

