import test from 'node:test'
import assert from 'node:assert/strict'
import profile from '../src/workspace-profile.json' with {type:'json'}
import {Studio} from '../src/actions.js'
import {productionExample} from '../src/example.js'
import {validate} from '../src/model.js'
import {activeLevel,frameLevel,materialNode as node,newMaterial,materialShortcuts,materialDefaults,checkMaterial} from '../src/authoring.js'
import {instantiate} from '../src/content.js'
import {poseAt,identityPose} from '../src/movie.js'
const start=()=>new Studio(productionExample())
const get=s=>activeLevel(s.p.production)
const round=s=>new Studio(validate(JSON.parse(JSON.stringify(s.p))))
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b)
test('checked UE layouts, Persona speeds, Sequencer command bindings and snap grids',()=>{
 assert.deepEqual(profile.layouts.animation.coefficients,[.9,.2,.6,.6,.4,.2,.6,.4])
 assert.deepEqual(profile.layouts.material.coefficients,[.9,.2,.8,.8,.2,.2])
 assert.deepEqual(profile.layouts.mesh.coefficients,[.9,.2,.6,.65,.5,.2,.5,.5])
 assert.equal(profile.layouts.level.id,'LevelEditor_Layout_v1.8')
 assert.deepEqual(profile.speeds,[.1,.25,.5,.75,1,2,5,10])
 assert.deepEqual(profile.snap.move,[1,5,10,50,100,500,1000,5000,10000])
 assert.deepEqual(profile.sequencer.thumbnailSize,[128,72]);assert.equal(profile.sequencer.thumbnailsEnabled,true)
 assert.equal(profile.sequencer.width,250);assert.equal(profile.sequencer.pad,4)
 assert.equal(profile.sequencer.keys.TranslateLeft,'Control+Left')
 assert.equal(profile.sequencer.keys.AddTransformKey,'S')
})
test('21 native material spawn chords create persisted expressions with the correct native defaults',()=>{
 assert.equal(Object.keys(materialShortcuts).length,21)
 const mat=newMaterial()
 for(const [i,type] of Object.values(materialShortcuts).entries())mat.nodes.push(node(type,'test'+i,0,0))
 checkMaterial(mat)
 assert.deepEqual(materialDefaults(node('Divide','d',0,0)),{A:1,B:2})
 assert.deepEqual(materialDefaults(node('Lerp','l',0,0)),{A:0,B:1,Alpha:.5})
 assert.deepEqual(materialDefaults(node('Fresnel','f',0,0)),{Exponent:5,BaseReflectFraction:.04})
 const s=start();s.apply([{op:'materialGraph',material:mat}])
 assert.deepEqual(round(s).p.production.materials[0],mat)
})
test('masked connections reject invalid channels, hidden cycles and invalid function input signatures',()=>{
 const mat=newMaterial()
 mat.nodes.push(node('Reroute','reroute',0,0,{Input:'tint.a'}))
 mat.nodes.at(-2).inputs.opacity='reroute';checkMaterial(mat)
 for(const origin of ['tint.r.more','base.a','gain.a','missing.r','reroute','out','tint.']){
  mat.nodes.at(-1).inputs.Input=origin;assert.throws(()=>checkMaterial(mat))
 }
 mat.nodes.pop();mat.nodes.push({...node('MaterialFunctionCall','reroute',0,0,{X:'tint.r'}),fn:'VectorLength'})
 assert.throws(()=>checkMaterial(mat))
})
test('cut boundaries are inclusive, same-frame cuts replace, camera removal cleans bindings, undo restores',()=>{
 const s=start(),sample=t=>frameLevel(get(s),t).activeCamera
 assert.deepEqual([0,2.999,3,5.499,5.5,7.999].map(sample),['cine','cine','close','close','cine','cine'])
 s.apply([{op:'cameraCut',time:3,id:'cine'}]);assert.equal(sample(3),'cine');assert.equal(get(s).movie.cuts.length,3)
 s.history();s.apply([{op:'actor',id:'close',remove:true}]);assert.equal(sample(4),'cine')
 s.history();assert.equal(sample(4),'close');s.history(true);assert.equal(sample(4),'cine')
})
test('section rate, offset, reverse and exclusive end survive reopen without leaking into source actors',()=>{
 const s=start()
 s.apply([{op:'animationSection',id:'wing',from:0,start:1,end:4,clip:0,rate:2,offset:.2,reverse:true},{op:'markFrame',time:2},{op:'playbackRange',start:1,end:5}])
 const l=get(round(s)),a=t=>frameLevel(l,t).actors.find(a=>a.id==='wing')
 assert.equal(a(.99).sectionTime,undefined);near(a(1).sectionTime,.2);near(a(1.5).sectionTime,1.2)
 assert.equal(a(1).reverseSection,true);assert.equal(a(4).sectionTime,undefined)
 assert.deepEqual(l.movie.range,[1,5]);assert.deepEqual(l.movie.marks,[2,3,5.5]);assert.equal(l.actors.find(a=>a.id==='wing').sectionTime,undefined)
})
test('invalid bindings, time order, nonfinite keys and overlapping sections roll back the full edit',()=>{
 const s=start(),before=s.read()
 for(const invalid of [{op:'animationSection',id:'wing',start:2,end:5},{op:'animationSection',id:'fx',start:1,end:2},{op:'cameraCut',id:'blue',time:0},{op:'playbackRange',start:4,end:3},{op:'boneKey',id:'wing',time:1,bone:'Body',transform:[...identityPose.slice(0,8),NaN]},{op:'markFrame',time:Infinity}]){
  assert.throws(()=>s.apply([{op:'actor',id:'blue',values:{intensity:2}},invalid]))
  assert.deepEqual(s.read(),before)
 }
})
test('bone layer applies once on a real five-bone skin and is reversible at fixed and decreasing times',()=>{
 const s=start(),rig=instantiate(null)
 assert.deepEqual(rig.parents,[-1,0,1,0,3]);assert.equal(rig.clips.length,1)
 const transform=[1,2,3,15,0,0,1.1,1,1]
 s.apply([{op:'boneKey',id:'wing',bone:'Wing_L',time:0,transform},{op:'boneKey',id:'wing',bone:'Wing_L',time:.7,transform:identityPose}])
 const l=get(round(s)),a=t=>frameLevel(l,t).actors.find(a=>a.id==='wing'),b=rig.boneNodes[1]
 const pose=t=>{rig.update(a(t),t);return [...b.position.toArray(),...b.quaternion.toArray(),...b.scale.toArray()]}
 const p=pose(.2)
 for(const t of [.2,.2,.9,.35,.7,.2])pose(t)
 pose(.2).forEach((v,i)=>near(v,p[i]))
 near(poseAt(a(.35).boneTracks[1].keys,.35)[3],7.5)
 rig.update({...a(.2),boneTracks:[]},.2);near(b.scale.x,1);near(b.position.x,-.16)
 s.apply([{op:'actor',id:'wing',remove:true}]);assert.deepEqual(get(s).movie.bones,[]);assert.deepEqual(get(s).movie.clips,[])
})
test('per-key interpolation, tangents and stable channel ordering persist across undo, redo and reload',()=>{
 const s=start(),before=get(s).tracks.map(t=>t.id+t.prop)
 s.apply([{op:'levelTrack',id:'wing',prop:'z',keys:[[0,20,null,null,'step'],[2,100,0,0,'user'],[4,300,0,0,'break']]}])
 const l=get(round(s)),z=t=>frameLevel(l,t).actors.find(a=>a.id==='wing').z
 assert.equal(z(1.99),20);assert.equal(z(2),100);assert.equal(z(3),200)
 assert.deepEqual(before,l.tracks.map(t=>t.id+t.prop));s.history();s.history(true);assert.deepEqual(get(s),l)
})
