import test from 'node:test'
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {preset,validate,population,bake} from '../src/model.js'
import {Studio,catalog} from '../src/actions.js'
import {lifeClock,timing,trackValue,evaluateScene,frameAge} from '../src/pipeline.js'
import {compileModule,examples,stages,cpuParticle,particleProgram} from '../src/modules.js'
import {sequenceExample} from '../src/example.js'
import {camera} from '../src/gpu.js'
import {createCPU} from '../src/cpu.js'
const at=(s,t)=>evaluateScene(s.p,t,1/60,camera())
const fx=(id,stage,source=examples[stage],host=stage.startsWith('system')?'system':'em1')=>[
 {op:'defineModule',module:{id,name:id,stage,source}},{op:'instance',instance:'ins'+id,id:host,script:id}]
const close=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' != '+b)
test('migrates v1 projects without changing the first frame; extended JSON is idempotent',()=>{
 const s=new Studio(preset('galaxy'))
 assert.deepEqual(validate(s.p),s.p)
 assert.equal(s.e.timing.duration,s.p.duration)
 assert.equal(population(at(s,0).project.emitters[0],0,1),population(s.e,0,1))
 assert.throws(()=>s.apply([{op:'user',name:'__proto__',value:2}]))
})
test('independent loop delay, finite completion, kill, warmup and repeated startup delay',()=>{
 const c=timing({duration:1,delay:.25,loop:'multiple',loops:2,interval:.5})
 assert.equal(lifeClock(.1,c).active,false)
 assert.equal(lifeClock(1.25,c,.4).keep,true)
 assert.equal(lifeClock(1.65,c,.3).keep,false)
 assert.equal(lifeClock(1.8,c).loop,1)
 close(lifeClock(1.8,c).local,.05)
 assert.equal(lifeClock(3.3,c,.5).state,2)
 assert.equal(lifeClock(3,{...c,response:'kill'},.5).state,3)
 assert.equal(lifeClock(1.8,{...c,firstOnly:false}).active,false)
 close(lifeClock(0,{...c,warmup:.5}).local,.25)
})
test('system, emitter and particle clocks are distinct and system inheritance works',()=>{
 const s=new Studio(preset('basic'))
 s.apply([{op:'timing',values:{duration:1.5,loop:'multiple',loops:5,delay:.25,interval:.25}}])
 let e=at(s,2.5).project.emitters[0]
 close(e._vars['System.Age'][0],2.5);close(e._vars['Emitter.LoopedAge'][0],.5);close(e._vars['Emitter.NormalizedLoopAge'][0],1/3)
 s.apply([{op:'timing',id:'system',values:{duration:1.5}},{op:'timing',values:{mode:'system'}}])
 e=at(s,2.5).project.emitters[0];close(e._clock.local,1);assert.equal(e._clock.loop,1)
 s.apply([{op:'timing',id:'system',values:{loop:'once',response:'kill'}}])
 assert.equal(population(at(s,2.5).project.emitters[0],2.5,1),0)
})
test('six executable stages, user overrides and per-particle spawn to update transfer',()=>{
 const s=new Studio(preset('basic'))
 s.apply([...Object.keys(stages).flatMap(stage=>fx(stage,stage)),...fx('seed','particleSpawn','Particles.Custom0 = vec4(1,2,3,4)'),
 ...fx('temp','particleUpdate','let vec3 Dir = normalize(Particles.Custom0.xyz)\nParticles.Color.rgb = Local.Dir\nParticles.SpriteSize *= Particles.Custom0.w')])
 const e=at(s,.75).project.emitters[0]
 assert.equal(e._program.scripts.length,4);assert.ok(e.rate>800)
 const a=cpuParticle(e._program,e,e.seed*15901,.5,2,[0,0,0],[0,0,0],[1,1,1,1],[1,1],1,1)
 close(a.color[0],1/Math.sqrt(14));close(a.color[2],3/Math.sqrt(14))
 assert.ok(a.size[0]>2.7);assert.ok(e._program.parts.particleUpdate.includes('fxLocal'))
 assert.deepEqual(validate(s.p),s.p)
})
test('typed DSL rejects invalid writes, very large trees and malformed code atomically',()=>{
 const s=new Studio(),orig=s.read()
 for(const source of ['Engine.Time = 3','Particles.Position = vec4(1)','Particles.Position.w = 2','Particles.Position = alert(3)','Particles.Color = window.test','Particles.Size = 1','Particles.Glowing = '+ 'length('.repeat(22)+'Particles.Position'+')'.repeat(22)]){
  assert.throws(()=>s.apply([{op:'user',name:'Gain',value:2},...fx('bad','particleUpdate',source)]));assert.deepEqual(s.read(),orig)
 }
 assert.throws(()=>compileModule({stage:'systemSpawn',source:'System.Scale = Particles.Age'},s.p))
 assert.throws(()=>s.apply([...fx('bad','particleUpdate'),{op:'instance',instance:'insbad',inputs:{Amplitude:[1,2]}}]))
})
test('module instance order, bypass, independent inputs, reset, deletion and undo',()=>{
 const s=new Studio(preset('basic'))
 s.apply([...fx('a','emitterUpdate','input float Value = 25\nEmitter.SpawnRate = Module.Value'),...fx('b','emitterUpdate','Emitter.SpawnRate *= 2')])
 const rate=()=>at(s,1).project.emitters[0].rate
 assert.equal(rate(),50)
 s.apply([{op:'instance',instance:'insa',inputs:{Value:[17]},index:1}]);assert.equal(rate(),17)
 s.apply([{op:'instance',instance:'insa',reset:'Value'}]);assert.equal(rate(),25)
 s.apply([{op:'instance',instance:'insa',enabled:false}]);assert.equal(rate(),s.e.rate*2)
 s.apply([{op:'deleteModule',script:'b'}]);assert.equal(rate(),s.e.rate)
 s.history();assert.equal(rate(),s.e.rate*2)
})
test('sequence evaluates camera, actor, emitter, owner velocity and user parameter without mutating source',()=>{
 const s=new Studio(preset('basic'))
 s.apply([{op:'scene',values:{objects:[{kind:'cube',id:'box'}]}},...['camera','box','em1','owner','user'].map((target,i)=>({op:'track',target,key:['yaw','y','glow','x','Intensity'][i],keys:[[4,4],[0,0]],type:'linear'})),
 {op:'sequence',values:{start:1,end:5,speed:1.5}}])
 const {project:p,cam}=at(s,2.5),e=p.emitters[0]
 close(cam.yaw,2.5);close(p.scene.objects[0].y,2.5);close(e.glow,2.5);close(p.user.Intensity,2.5);close(e._vars['Engine.Owner.Velocity'][0],1)
 close(e._vars['System.Age'][0],2.25);assert.equal(s.p.user.Intensity,1)
 assert.equal(at(s,.6).project.emitters[0]._visible,false);assert.equal(at(s,5).project.emitters[0]._visible,false)
 assert.equal(trackValue({type:'step',keys:[[0,0],[3,5]]},2.5),0)
 s.apply([{op:'system',values:{duration:2}}]);assert.deepEqual(s.p.sequence.tracks[0].keys,[[0,0],[1,4]])
})
test('three sequencer modes handle pause and reverse seeks',()=>{
 const p=validate(preset()),ui={time:3}
 close(frameAge(ui,p,.04),3);ui.time=1;close(frameAge(ui,p,.03),1)
 p.sequence.mode='noSeek';ui.time=.75;close(frameAge(ui,p,.05),0);ui.time=.85;close(frameAge(ui,p,.1),.1)
 p.sequence.mode='tick';close(frameAge(ui,p,.05),.15);close(frameAge(ui,p,.05),.2)
})
test('parameter links bake actual user and emitter values and prevent dangling references',()=>{
 const s=new Studio(preset('basic'))
 s.apply([{op:'user',name:'Light',value:.7},{op:'bind',key:'glow',value:{mode:'parameter',path:'User.Light'}}])
 const p=at(s,.3).project;close(bake(p.emitters[0],p,.3)[3],.7)
 assert.throws(()=>s.apply([{op:'user',name:'Light',remove:true}]))
 assert.throws(()=>s.apply([{op:'bind',key:'glow',value:{mode:'parameter',path:'Particles.Color'}}]))
})
test('CPU fallback exposes real slot data, including module outputs and hidden slots',()=>{
 const s=new Studio(preset('basic')),canvas=createCanvas(256,256),cpu=createCPU(()=>createCanvas(48,48))
 s.apply([{op:'set',values:{burst:10,rate:0,life:2}},...fx('color','particleUpdate','Particles.Position.x = 0.75\nParticles.Color.g = Particles.NormalizedAge')])
 const draw=()=>cpu.draw(canvas.getContext('2d'),s.p,.5,camera(),256,256,1,.01,s.rev)
 draw();let a=cpu.inspect('em1',1).attributes
 close(a['Particles.Position'][0],.75);close(a['Particles.Color'][1],.25);close(a['Particles.Age'],.5)
 s.apply([{op:'timing',values:{probability:0}}]);draw();assert.equal(cpu.inspect('em1',1).attributes['Particles.Alive'],0)
 assert.throws(()=>cpu.inspect('em1',12))
})
test('timeline clips remain in sequence seconds at accelerated simulation speed',()=>{
 const s=new Studio(preset('basic'))
 s.apply([{op:'sequence',values:{start:1,end:7,speed:2}},{op:'set',values:{start:2,end:6}}])
 assert.equal(at(s,1.9).project.emitters[0]._visible,false)
 assert.equal(at(s,5.5).project.emitters[0]._visible,true)
 assert.equal(at(s,6).project.emitters[0]._visible,false)
 close(at(s,2.5).project.emitters[0]._clock.local,1)
})
test('built-in example with nine keyed tracks survives export and reload',()=>{
 const p=sequenceExample()
 assert.equal(p.library.length,4);assert.equal(p.sequence.tracks.length,9)
 assert.deepEqual(validate(JSON.parse(JSON.stringify(p))),p)
 const e=evaluateScene(p,1.85,.016,camera()).project.emitters[0]
 assert.ok(e._vars['User.Pulse'][0]>1);assert.equal(e._program.scripts.length,1)
})
test('automation catalog examples work as one transaction',()=>{
 const s=new Studio();s.apply(catalog().pipeline.examples);assert.equal(s.p.library.length,1);assert.ok(particleProgram(s.p,s.e))
 s.history();assert.equal(s.p.library.length,0)
})
