import test from 'node:test'
import assert from 'node:assert/strict'
import {initialDock,exampleDock,arrange,restoreDock,layoutPixels,dropZone,areas} from '../src/dock-model.js'
import {makeSession,mergeRecord} from '../src/editor-session.js'
import {Studio} from '../src/actions.js'
import widgets from '../src/widget-profile.json' with {type:'json'}
import {materialNode,newMaterial,outputChannels,ports,visiblePorts,portEnabled,checkMaterial} from '../src/authoring.js'
import {defaultPreview,graphTitle,titleColor,pinTypes,wire,wireWidth} from '../src/material-widgets.js'

test('SDockingCross edge caps, normalized diagonals, center and tear-off',()=>{
 assert.equal(dropZone(4,23,600,300),'left')
 assert.equal(dropZone(560,22,600,300),'right')
 assert.equal(dropZone(130,12,600,300),'top')
 assert.equal(dropZone(220,286,600,300),'bottom')
 assert.equal(dropZone(151,300,1500,750),'center')
 assert.equal(dropZone(1,9,12,18),'left')
 assert.equal(dropZone(800,-2,600,300),null)
})
test('stack, split on a child, transfer, close and collapse redundant splitters',()=>{
 const one=arrange(initialDock(),{mode:'material'})
 const two=arrange(one,{mode:'animation',target:'p1',side:'center'})
 assert.deepEqual(two.root.b.tabs,['material','animation'])
 const three=arrange(two,{mode:'material',source:'p1',target:'p1',side:'bottom',ratio:.6})
 assert.equal(three.root.b.a.active,'animation')
 const four=arrange(three,{mode:'material',source:'p2',target:'p1',side:'center'})
 assert.deepEqual(four.root.b.tabs,['animation','material'])
 assert.equal(four.root.b.active,'material')
 assert.deepEqual(one.root.b.tabs,['material'])
 const five=arrange(four,{mode:'material',source:'p1',side:'close'})
 assert.equal(five.root.b.active,'animation')
 assert.deepEqual(arrange(five,{mode:'animation',source:'p1',side:'center'}).root,{id:'home'})
})
test('three-pane starter layout retains the level, sequencer, material and details on reload',()=>{
 const m=exampleDock(),{rects,bars}=layoutPixels(m,1280,720)
 assert.deepEqual(restoreDock(JSON.stringify(m)),m)
 assert.deepEqual(areas(m).map(x=>x.active||x.id),['home','sequencer','details'])
 assert.deepEqual(m.root.b.tabs,['material','details'])
 assert.equal(bars.length,2);assert.ok(rects.home.w>750&&rects.p1.w>460)
 assert.equal(rects.p1.h,720);assert.equal(rects.home.w,rects.p2.w)
 assert.deepEqual(arrange(m,{source:'p1',mode:'details',side:'close'}).root.b.active,'material')
})
test('saved floating views stay inside a small desktop and invalid layouts do not load',()=>{
 const split=arrange(initialDock(),{mode:'viewport',side:'left',ratio:.7})
 const m=arrange(split,{mode:'details',side:'float',rect:[.9,.95,.8,.6]})
 assert.deepEqual(restoreDock(JSON.stringify(m)),m)
 const {rects,bars}=layoutPixels(m,1050,735)
 assert.equal(rects.p1.w+rects.home.w+bars[0].w,1050)
 assert.equal(rects.p2.x+rects.p2.w,1050)
 assert.equal(rects.p2.y+rects.p2.h,735)
 assert.deepEqual(Object.keys(layoutPixels(m,90,60,'p2').rects),['p2'])
 assert.equal(areas(m).length,3)
 for(const bad of ['{}','[',JSON.stringify(m).replaceAll('details','<script>'),JSON.stringify(m).replaceAll('p1','home')])assert.deepEqual(restoreDock(bad),initialDock())
})
test('multi-view history includes old edits, undo and redo from peers and revision conflict recovery',()=>{
 const hub=makeSession()
 function make(){
  const st=new Studio()
  let rev=0,actor='amber',material='rim',sequence=null
  const client={snapshot:()=>({p:st.p,past:st.past,future:st.future,log:st.log}),actor:()=>actor,material:()=>material,
   closed:()=>false,select:id=>actor=id,edit:id=>material=id,timeline:()=>sequence,transport:(time,playing)=>sequence={time,playing},
   restore:(s,r)=>{Object.assign(st,structuredClone(s));rev=r},receive:(d,r)=>{mergeRecord(st,structuredClone(d));rev=r}}
  const h=hub.connect(client)
  st.onRecord=op=>{const ok=h.publish({op,base:rev,record:st.log[0],p:st.p,checkpoint:(op==='undo'?st.future:st.past).at(-1)});assert.ok(ok);rev++}
  return {h,st,client}
 }
 const a=make(),original=a.st.p.name
 a.st.apply([{op:'system',values:{name:'Session'}}])
 const b=make(),c=make()
 assert.notEqual(a.st.p,b.st.p);assert.equal(b.st.p.name,'Session')
 b.st.history();assert.equal(a.st.p.name,original);assert.equal(c.st.p.name,original)
 c.st.history(true);assert.equal(a.st.p.name,'Session')
 b.h.pick('sun');c.h.edit('blue');assert.equal(a.client.actor(),'sun');assert.equal(a.client.material(),'blue')
 a.h.transport(3,false);assert.deepEqual(a.h.timeline(),{time:3,playing:false})
 assert.equal(a.h.publish({base:1}),false)
 assert.deepEqual(a.st.p,b.st.p);assert.deepEqual(b.st.past,c.st.past)
 a.st.p=new Studio().p;a.st.record('新建默认工程','open')
 assert.deepEqual(c.h.initial(),{actor:'fx',material:'rim',emitter:'em1'})
 assert.equal(c.st.past.length+c.st.future.length,0)
 assert.equal(c.st.p.name,a.st.p.name)
 b.h.leave();assert.equal(a.h.status().editors,2)
})
test('Slate metadata keeps category colors, spinbox dimensions, fonts and brush slices distinct',()=>{
 const {rows,graph}=widgets
 assert.deepEqual(rows.offsets,[0,4,6,10,16]);assert.equal(rows.height,26)
 assert.deepEqual([rows.boxSize,rows.checkSize,graph.titleFont,graph.pinFont,graph.preview],[18,16,10,9,106])
 assert.deepEqual(graph.brushes.Body.margin,[16/64,25/64,16/64,16/64])
 assert.deepEqual(graph.brushes.Connected.size,[15,11])
 assert.equal(Object.keys(graph.brushes).length,9)
 assert.equal(graph.colors.GridLineColor.hex,'#2b2b2b')
})
test('captions, masks, combined outputs and node previews match the expression declaration',()=>{
 const m=newMaterial(),get=id=>m.nodes.find(n=>n.id===id)
 assert.deepEqual(graphTitle(get('metal'),m),['0.65'])
 assert.deepEqual(graphTitle(get('rough'),m),["'表面粗糙度'",'Param (0.28)'])
 assert.ok(defaultPreview(get('base')));assert.ok(!defaultPreview(get('rough')))
 assert.equal(titleColor(get('metal')),widgets.graph.colors.FloatPinTypeColor.hex)
 assert.equal(titleColor(get('base')),widgets.graph.colors.VectorPinTypeColor.hex)
 assert.equal(titleColor(get('out')),widgets.graph.colors.ResultNodeTitleColor.hex)
 assert.deepEqual(outputChannels(get('tint')).map(c=>c.name),['RGB','R','G','B','A','RGBA'])
 assert.equal(outputChannels(materialNode('Constant4Vector','v',0,0)).at(-1).suffix,'.rgb')
 get('out').inputs.base='tint.rgba';checkMaterial(m)
 get('out').inputs.base='metal.rgba';assert.throws(()=>checkMaterial(m),/端口/)
})
test('material root pin order, domain-dependent visibility, blend and shading state',()=>{
 const m=newMaterial()
 assert.equal(Object.keys(ports).length,30)
 assert.deepEqual(visiblePorts(m).slice(0,11),['base','metal','specular','rough','anisotropy','emission','opacity','mask','normal','tangent','offset'])
 assert.ok(!portEnabled(m,'mask'));m.blend='masked';assert.ok(portEnabled(m,'mask'))
 m.shading='clearcoat';assert.ok(portEnabled(m,'custom1'))
 m.ue={Material:{MaterialDomain:'MD_UI',NumCustomizedUVs:2}}
 assert.deepEqual(visiblePorts(m),['emission','opacity','mask','offset','uv0','uv1'])
 m.ue.Material.bUseMaterialAttributes=true;assert.deepEqual(visiblePorts(m),['attributes'])
})
test('forward and reverse spline tangents and shader wire widths use graph settings',()=>{
 const m=newMaterial(),types=pinTypes(m)
 assert.equal(wire(0,0,120,60),'M 0 0 C 60 0 60 60 120 60')
 assert.equal(wire(400,0,0,0),'M 400 0 C 533.3333333333334 0 -133.33333333333334 0 0 0')
 assert.equal(wireWidth(types.output('rough')),1.5*1.75)
 assert.equal(types.output('tint.a'),types.output('rough'))
 assert.notEqual(types.output('tint.rgba'),types.output('rough'))
})
