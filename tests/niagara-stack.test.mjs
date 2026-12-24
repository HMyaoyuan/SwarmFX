import test from 'node:test'
import assert from 'node:assert/strict'
import {Studio} from '../src/actions.js'
import {validate,preset,bake,sampleTable} from '../src/model.js'
import {camera} from '../src/gpu.js'
import {curveAt} from '../src/math.js'
import {curveTemplates} from '../src/curve-presets.js'
import {fitZoom,zoomAt,wheelZoom} from '../src/graph-zoom.js'
import {sampleCurve,curveTable} from '../src/module-input.js'
import {scoreAction} from '../src/niagara-search.js'
import {allocateChannel,snapshotInput,pasteInput} from '../src/links.js'
import {timeGrid,valueGrid,snapInput,snapOutput,bounds,adjacentKey,adjacentAxis,curveSettings,nextPoint,flipPoints,toggleWeights} from '../src/rich-curve.js'
import {inputChild,replaceChild,counts} from '../src/links.js'
import {typeMap,cpuParticle,compileModule} from '../src/modules.js'
import {curveTypes,userChannels,arrayTypes,defaultUser,elementType,general,enumTypes,objectTypes,resolveReferences} from '../src/user-schema.js'
import {evaluateScene,invalidatePrograms} from '../src/pipeline.js'

test('stack menu ranking promotes exact native types, alternate names and compact dynamic input names',()=>{
 const best=(q,list)=>list.map(([n,k,a])=>[n,scoreAction(q,n,k,['新建'],a)]).filter(([,v])=>v!=null).sort((a,b)=>b[1]-a[1])[0][0]
 assert.equal(best('Vector',[['EFieldVectorType'],['Vector Array'],['Vector 2D'],['Vector']]),'Vector')
 assert.equal(best('float',[['Float Array'],['浮点','Float','Float']]),'浮点')
 assert.equal(best('float from curve',[['Random Range Float'],['Float from Curve']]),'Float from Curve')
 assert.equal(scoreAction('floatfromcurve','Float from Curve'),0)
 assert.equal(scoreAction('random range','Multiply Float'),null)
})
test('curve input copy snapshots nested channels while retaining user links across emitters',()=>{
 const curves={di_rate_lo:{points:[[0,0],[1,1]]},di_rate_hi:{points:[[0,2],[1,3]]}}
 const clip=snapshotInput({n:1,v:1,b:{mode:'random',loInput:{mode:'curve',channel:'di_rate_lo',scale:{mode:'parameter',path:'User.Strength'}},hiCurve:'di_rate_hi'}},curves)
 curves.di_rate_lo.points[0][1]=99
 const out=pasteInput(clip,'rate',curves)
 assert.deepEqual(out.actions.map(a=>a.key),['di_rate','di_rate_1'])
 assert.equal(out.b.loInput.scale.path,'User.Strength')
 assert.equal(out.actions.find(a=>a.key===out.b.loInput.channel).value.points[0][1],0)
 assert.notEqual(out.b.hiCurve,'di_rate_hi')
 assert.equal(allocateChannel('rate|lo',curves),'di_rate_lo_1')
 const copy=pasteInput(clip,'rate',{})
 copy.actions[0].value.points[0][1]=123
 assert.equal(clip.data.di_rate_hi.points[0][1],2)
})
test('curve selector respects tree scope, empty channels, reverse navigation and wrap-around',()=>{
 const counts=[3,0,2,1]
 assert.deepEqual(adjacentKey(counts,2,[],-1),[2,0])
 assert.equal(adjacentKey(counts,1,[],1),null)
 assert.deepEqual(adjacentKey(counts,0,[1,2],1),[2,0])
 assert.deepEqual(adjacentKey(counts,0,[0,1],-1),[3,0])
 assert.deepEqual(adjacentKey(counts,2,[1],1,[0,2]),[0,0])
 assert.deepEqual(adjacentKey(counts,2,[0],-1,[2]),[2,1])
 assert.equal(adjacentAxis(4,[],1),0)
 assert.equal(adjacentAxis(4,[0,2],-1),3)
 assert.equal(adjacentAxis(4,[1,3],1),0)
})
test('native frame-rate grid and snap to both minor and major output grid lines',()=>{
 assert.equal(curveSettings.inputRate,10)
 assert.deepEqual([curveSettings.snapTime,curveSettings.snapValue],[false,false])
 assert.equal(snapInput(.513),.5)
 assert.equal(snapInput(-.36),-.4)
 const y=valueGrid(-.05,1.05)
 near(y.delta,.2)
 near(snapOutput(.636,y),.65)
 near(snapOutput(.593,y),.6)
 near(timeGrid(-.05,1.05,280).delta,.5)
 near(timeGrid(-.05,1.05,1600).delta,.1)
 near(timeGrid(-50,50,240).delta,60)
})
const make=()=>new Studio(preset('basic'))
const project=(s,time)=>evaluateScene(s.p,time,1/60,camera()).project
const at=(s,t=1)=>project(s,t).emitters[0]
const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)
const data=(path,fn,index)=>({mode:'array',path:'User.'+path,fn,index})
const param=path=>({mode:'parameter',path})
const rate=value=>({op:'bind',key:'rate',value})
const curve=(channel,index,scale)=>({mode:'curve',channel,index,scale})
const defaultIndex=param('Emitter.NormalizedLoopAge')

test('Module bindings in system, emitter and particle stages use the declaring scope and reset independently',()=>{
 const s=make(),defs=[['systemUpdate','System.Scale'],['emitterUpdate','Emitter.SpawnRate'],['particleUpdate','Particles.Glowing']]
 const index=param('System.NormalizedLoopAge'),channel='si_size'
 s.apply([{op:'curve',key:channel,value:{type:'linear',points:[[-1,.5],[2,2]]}},{op:'user',name:'系数',value:2},
   ...defs.flatMap(([stage,target],i)=>[
     {op:'defineModule',module:{id:'pin'+i,stage,name:stage,source:'input float Gain = 1\n'+target+' = Module.Gain'}},
     {op:'instance',id:i?s.e.id:'system',script:'pin'+i,instance:'inst'+i,bindings:{Gain:i?{mode:'function',fn:'Multiply Float',args:{A:param('System.Scale'),B:param('User.系数')}}:curve(channel,index,1)}}])])
 const e=at(s,2)
 near(e._vars['System.Scale'][0],1.125)
 near(e.rate,2.25)
 assert.equal(curveTable(s.p.systemCurves[channel]).samples.length,128)
 near(sampleCurve(s.p.systemCurves[channel],-2),.5)
 near(sampleCurve(s.p.systemCurves[channel],4),2)
 s.apply([{op:'user',name:'系数',rename:'乘数'}])
 assert.equal(s.e.scripts[0].bindings.Gain.args.B.path,'User.乘数')
 assert.throws(()=>s.apply([{op:'instance',id:'system',instance:'inst0',bindings:{Gain:param('Particles.Age')}}]))
 s.apply([{op:'instance',instance:'inst1',links:{Gain:'User.乘数'}}])
 assert.equal(s.e.scripts[0].bindings,undefined)
 assert.equal(at(s,2).rate,2)
 s.apply([{op:'instance',instance:'inst1',reset:'Gain'}])
 assert.equal(at(s,2).rate,1)
 assert.ok(s.e.scripts[1].bindings.Gain)
})

test('in-place drag refreshes packed Module samples and one definition edit clears incompatible overrides',()=>{
 const s=make(),def={id:'gain',name:'Gain',stage:'particleUpdate',source:'// input vec2 Gain = 1, 1\ninput float Gain = 1\nParticles.Glowing = Module.Gain'}
 s.apply([{op:'curve',key:'di_gain',value:{type:'linear',points:[[0,0],[1,1]]}},{op:'defineModule',module:def},{op:'instance',instance:'a',script:'gain',bindings:{Gain:curve('di_gain',.5,1)}}])
 for(const value of [1,.7,.2]){
   s.e.curves.di_gain.points=[[0,0],[1,value]]
   invalidatePrograms(s.p)
   const e=at(s),prog=e._program
   const slots=prog.values(e)
   near(slots.at(-3),value)
   near(cpuParticle(prog,e,0,.5,2,[0,0,0],[0,0,0],[1,1,1,1],[1,1],0,1).glow,value/2)
 }
 s.apply([{op:'defineModule',module:{...def,source:'input vec2 Gain = 1, 2\nParticles.Glowing = Module.Gain.x'}}])
 assert.equal(s.e.scripts[0].bindings,undefined)
})

test('SNodePanel default fit, fixed levels and control-wheel limit break',()=>{
 assert.equal(fitZoom(954,545,1177,502),.75)
 assert.equal(zoomAt(.75).label,'-2')
 assert.equal(wheelZoom(.875,2,true),1)
 assert.equal(wheelZoom(1,1,false),1)
 assert.equal(wheelZoom(1,1,true),1.25)
 assert.equal(wheelZoom(1.25,1,false),1.375)
 assert.equal(wheelZoom(1.25,-30,false),.1)
})
test('shared curve data interfaces drive different emitters, rename links and preserve user ownership',()=>{
 const s=make()
 assert.deepEqual(Object.values(curveTypes).map(c=>c.fields.length),[1,2,3,4,4])
 const first=s.e.id
 for(const [type,ni] of Object.entries(curveTypes)){
   s.apply([{op:'user',name:type,type}])
   assert.deepEqual(Object.keys(s.p.user[type]),ni.fields)
   for(const field of ni.fields)assert.deepEqual(s.p.user[type][field].points,[])
 }
 s.apply([{op:'curvePreset',key:'User.Curve.Curve',name:'LinearRampUp'},rate(curve('User.Curve.Curve',.5,200)),{op:'add',id:'sibling'},
   rate(curve('User.Curve.Curve',.5,500)),{op:'curveKey',key:'User.Curve.Curve',time:.5,value:.75,mode:'auto'},
   {op:'user',name:'Curve',rename:'公共强度'}])
 let live=project(s,1)
 assert.deepEqual(live.emitters.map(e=>e.rate),[150,375])
 assert.equal(counts(s.p,null)['User.公共强度'].reads.length,2)
 assert.throws(()=>s.apply([{op:'user',name:'公共强度',remove:true}]))
 assert.throws(()=>s.apply([{op:'curve',key:'User.公共强度.RedCurve',value:{points:[]}}]))
 assert.throws(()=>s.apply([{op:'curve',key:'User.公共强度.Curve',value:{points:[[1,2],[1,3]]}}]))
 const channels=userChannels('VectorCurve','VectorCurve')
 s.apply([...channels.map((key,i)=>({op:'curveKey',key,time:0,value:i+.25})),{op:'bind',id:first,key:'initialVelocity',value:{mode:'curve',channels,index:.75}},{op:'user',name:'VectorCurve',rename:'速度'}])
 live=project(s,1)
 assert.deepEqual(live.emitters[0].initial.initialVelocity,[.25,1.25,2.25])
 assert.equal(s.p.emitters[0].bindings.initialVelocity.channels[1],'User.速度.YCurve')
 assert.equal(validate(JSON.parse(JSON.stringify(s.p))).user.公共强度.Curve.points[1][1],.75)
 const clip=snapshotInput({b:s.e.bindings.rate,n:1,v:1},s.e.curves)
 assert.deepEqual(pasteInput(clip,'size',{}).actions,[])
})
test('typed engine-independent parameter map preserves namespaces, stage visibility and shared Module references',()=>{
 const s=make()
 const script=(id,stage,source)=>({op:'defineModule',module:{id,name:id,stage,source}})
 const inst=(script,opts)=>({op:'instance',script,instance:'ins'+script,...opts})
 s.apply([
   {op:'attribute',type:'float',path:'System.强度',value:1.25},
   {op:'attribute',type:'vec3',path:'Emitter.方向',value:[0,0,1]},
   {op:'attribute',type:'float',path:'Particles.强度',value:.5},
   {op:'attribute',type:'spawnInfo',path:'Particles.生成'},
   script('sys','systemUpdate','System.强度 *= 2'),inst('sys',{id:'system'}),
   script('em','emitterUpdate','Emitter.方向.x = System.强度'),inst('em'),
   script('sp','particleSpawn','Particles.强度 += Emitter.方向.x\nParticles.生成.Count = 2'),inst('sp'),
   script('up','particleUpdate','input float Gain = 1\nParticles.Glowing = Particles.生成.Count * Module.Gain'),inst('up',{links:{Gain:'Particles.强度'}}),
   {op:'attribute',path:'Particles.强度',rename:'倍率'},
   {op:'attribute',path:'Emitter.方向',rename:'方向一'}
 ])
 assert.equal(s.p.user.倍率,undefined)
 assert.equal(s.p.parameters['System.强度'].value,1.25)
 const e=at(s)
 assert.equal(e._vars['Emitter.方向一'][0],2.5)
 assert.equal(s.e.scripts.at(-1).links.Gain,'Particles.倍率')
 assert.ok(counts(s.p,null)['Particles.生成'].writes.length)
 const probe=()=>cpuParticle(e._program,e,1,.25,2,[0,0,0],[0,0,0],[1,1,1,1],[1,1],0,.5).glow
 assert.equal(probe(),6);assert.equal(probe(),6)
 assert.throws(()=>compileModule({stage:'systemUpdate',source:'Particles.倍率 = 3'},s.p))
 assert.throws(()=>compileModule({stage:'particleUpdate',source:'Emitter.方向一.x = 8'},s.p))
 for(const path of ['Engine.Clock','Particles.Age','Emitter.方向一.x','System.age','User.One'])assert.throws(()=>s.apply([{op:'attribute',path,type:'float'}]))
 assert.throws(()=>s.apply([{op:'attribute',path:'Particles.倍率',remove:true}]))
 assert.equal(validate(JSON.parse(JSON.stringify(s.p))).parameters['Particles.倍率'].value,.5)
 s.apply([{op:'attribute',path:'Particles.倍率',rename:'粒子强度'}])
 assert.equal(s.e.scripts.at(-1).links.Gain,'Particles.粒子强度')
 assert.ok(s.history());assert.equal(s.e.scripts.at(-1).links.Gain,'Particles.倍率')
})

test('5.9 curve editor profile, native bounds, empty/single/interior/final key placement',()=>{
 assert.deepEqual(curveSettings.templates,Object.keys(curveTemplates))
 assert.deepEqual(curveSettings.heights,[150,130])
 assert.deepEqual(Object.values(curveSettings.modes),['smart','auto','user','break','linear','step','flatten'])
 assert.deepEqual(bounds([]),[-.05,1.05,-.05,1.05])
 assert.deepEqual(bounds([[3,-4]]),[2.45,3.55,-4.55,-3.45])
 assert.deepEqual(nextPoint([]),[0,0,null,null,'auto'])
 assert.deepEqual(nextPoint([[2,3]]),[3,3,null,null,'auto'])
 assert.deepEqual(nextPoint([[0,1],[1,3],[3,9]],[0,1]).slice(0,2),[2,6])
 assert.deepEqual(nextPoint([[0,1],[1,3],[3,9]]).slice(0,2),[5,15])
 const s=make()
 s.apply([{op:'curve',key:'di_empty',value:{points:[]}},rate(curve('di_empty',0,1))])
 assert.equal(at(s).rate,0)
 s.apply([{op:'curveKey',key:'di_empty',time:-1,value:10},{op:'curveKey',key:'di_empty',time:2,value:40}])
 near(at(s).rate,20)
 s.apply([{op:'curveKey',key:'di_empty',time:-1,remove:true}])
 near(at(s).rate,40)
})
test('weighted tangents and both curve mirrors preserve the intended value samples',()=>{
 const points=[[0,0,0,1,'break'],[1,2,0,0,'user']],c={points,type:'smooth'}
 const expected=curveAt(c,.37)
 toggleWeights(points,0);toggleWeights(points,1)
 near(curveAt(c,.37),expected)
 points[0][6]=.05
 assert.ok(Math.abs(curveAt(c,.37)-expected)>.001)
 for(let i=0;i<=100;i++){
   const t=i/100
   near(curveAt({points:flipPoints(points,0)},t),curveAt(c,1-t))
   near(curveAt({points:flipPoints(points,1)},t),2-curveAt(c,t))
 }
 const s=make();s.apply([{op:'curve',key:'di_weighted',value:c}])
 assert.deepEqual(s.e.curves.di_weighted.points,points)
})
test('array interfaces, all general types and visible enum ordinals survive save and reload',()=>{
 const s=make(),entries=[...general,...Object.keys(enumTypes),...Object.keys(arrayTypes),...Object.keys(objectTypes)]
 assert.equal(general.length,17);assert.equal(Object.keys(enumTypes).length,11);assert.equal(Object.keys(arrayTypes).length,12)
 s.apply(entries.map(type=>({op:'user',name:'Test'+type,type,value:defaultUser(type)})))
 for(const type of Object.keys(arrayTypes))s.apply([{op:'user',name:'Test'+type,value:[defaultUser(elementType(type))].flat()}])
 for(const [type,options] of Object.entries(enumTypes))for(const i of Object.keys(options))s.apply([{op:'user',name:'Test'+type,value:+i}])
 assert.deepEqual(validate(JSON.parse(JSON.stringify(s.p))),s.p)
 assert.equal(at(s)._vars['User.TestspawnInfo.IntervalDt'][0],1)
 assert.equal(at(s)._vars['User.Testid.Index'][0],-1)
 assert.equal(typeMap(s.p)['User.Testcollision.CollisionPos'],3)
 assert.throws(()=>s.apply([{op:'user',name:'TestENiagaraExecutionState',value:4}]))
 assert.throws(()=>s.apply([{op:'user',name:'TestArrayUInt8',value:[256]}]))
 assert.throws(()=>s.apply([{op:'user',name:'TestArrayFloat3',value:[1,2]}]))
})
test('nested function / range / CurveIndex and Scale Curve share scoped links and rename atomically',()=>{
 const s=make(),root={mode:'random',lo:0,hi:1,loInput:curve('di_lower',defaultIndex,param('User.强度')),hiInput:curve('di_upper',defaultIndex,200)}
 const tree={mode:'function',fn:'Multiply Float',args:{A:root,B:2}}
 s.apply([{op:'user',name:'强度',value:100},{op:'curve',key:'di_lower',value:{type:'linear',points:[[0,1],[1,0]]}},{op:'curve',key:'di_upper',value:{type:'linear',points:[[0,.5],[1,0]]}},rate(tree)])
 near(at(s,2).rate,150)
 const next=replaceChild(s.e.bindings.rate,['A','lo','scale'],param('User.强度'))
 assert.equal(inputChild(inputChild(next.args.A,'lo'),'scale').path,'User.强度')
 assert.equal(counts(s.p,null)['User.强度'].reads.length,1)
 s.apply([{op:'user',name:'强度',rename:'明显度'}])
 assert.equal(s.e.bindings.rate.args.A.loInput.scale.path,'User.明显度')
 near(at(s,4).rate,100)
 const snapshot=s.read()
 assert.throws(()=>s.apply([rate(replaceChild(next,['A','lo','index'],param('Particles.Age')))]))
 assert.deepEqual(s.read(),snapshot)
 s.history();near(at(s,4).rate,100);s.history(true)
 assert.deepEqual(s.p,snapshot.p)
})
test('Get, LastIndex, Length, empty defaults, out-of-range clamping, rename and removal',()=>{
 const s=make()
 s.apply([{op:'user',name:'Rates',type:'ArrayFloat',value:[]},rate(data('Rates','Get',8))]);assert.equal(at(s).rate,0)
 s.apply([{op:'user',name:'Rates',value:[120.5,500,800]}]);assert.equal(at(s).rate,800)
 for(const [fn,i,out] of [['Get',-1,120.5],['Get',1,500],['Length',0,3],['LastIndex',0,2]]){
   s.apply([rate(data('Rates',fn,i))]);assert.equal(at(s).rate,out)
 }
 s.apply([{op:'user',name:'Rates',rename:'速率表'}])
 assert.equal(counts(s.p,null)['User.速率表'].reads.length,1)
 assert.throws(()=>s.apply([{op:'user',name:'速率表',remove:true}]))
 s.apply([{op:'user',name:'Vel',type:'ArrayFloat3',value:[1,2,3,4,5,6]},{op:'bind',key:'initialVelocity',value:data('Vel','Get',1)}])
 assert.deepEqual(at(s).initial.initialVelocity,[4,5,6])
})
test('object references resolve on the level, follow renames and reject incompatible types',()=>{
 const s=make()
 s.apply([{op:'user',name:'Surface',type:'MaterialInterface',value:'rim'},{op:'actor',id:'fx',values:{materialParam:'Surface'}}])
 const fx=()=>resolveReferences(s.p.production.levels[0],s.p).actors.find(a=>a.id==='fx')
 assert.equal(fx().material,'rim')
 s.apply([{op:'user',name:'Surface',rename:'特效材质'},{op:'user',name:'特效材质',value:'surface'}])
 assert.equal(fx().material,'surface');assert.equal(fx().materialParam,'特效材质')
 assert.throws(()=>s.apply([{op:'user',name:'特效材质',remove:true}]))
 assert.throws(()=>s.apply([{op:'user',name:'bad',type:'Texture',value:'rim'}]))
})
test('per-particle seeded range, every frame and per-loop evaluation use different time inputs',()=>{
 const s=make(),value={mode:'random',lo:0,hi:2,everyFrame:false,recalculate:false}
 const assign=v=>s.apply([{op:'bind',key:'glow',value:v}])
 const read=t=>{const p=project(s,t),e=p.emitters[0],lut=bake(e,p,t);return sampleTable(lut,3,e.seed*15901)}
 assign(value);near(read(.5),read(1))
 assign({...value,everyFrame:true});assert.notEqual(read(.5),read(1))
 s.apply([{op:'timing',values:{duration:1}}]);assign({...value,recalculate:true})
 assert.notEqual(read(.5),read(1.5))
})
test('all five curve channel layouts evaluate and update after indexed key edits',()=>{
 const s=make()
 for(const [key,n] of [['rate',1],['initialSize',2],['initialVelocity',3],['initialPosition',3],['initialColor',4]]){
   const channels=Array.from({length:n},(_,i)=>'di_'+key+i)
   s.apply([...channels.map((key,i)=>({op:'curve',key,value:{type:'linear',points:[[0,1],[1,1+i]]}})),{op:'bind',key,value:{mode:'curve',...(n===1?{channel:channels[0]}:{channels}),index:.5,scale:2}}])
   const e=at(s)
   assert.deepEqual(n===1?[e.rate]:e.initial[key],channels.map((_,i)=>i+2))
 }
})
