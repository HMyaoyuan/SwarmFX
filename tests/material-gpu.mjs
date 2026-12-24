// Real WGSL generation, validation, draw and pixel readback on a Dawn device.
import {create,globals} from 'webgpu'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {operations,renderedPorts,materialNode as n,newMaterial} from '../src/authoring.js'
import {meshMaterial,clock} from '../src/materials.js'
import * as T from 'three/webgpu'
Object.assign(globalThis,globals)
const gpu=create([]),adapter=await gpu.requestAdapter(),device=await adapter.requestDevice()
const errors=[],rows=[]
device.addEventListener('uncapturederror',e=>errors.push(e.error.message))
globalThis.requestAnimationFrame=cb=>setImmediate(cb)
globalThis.self={requestAnimationFrame:()=>0,cancelAnimationFrame(){}}
Object.defineProperty(navigator,'gpu',{value:gpu,configurable:true})
const ctx={configure(){},unconfigure(){}},canvas={getContext:()=>ctx,width:64,height:64,style:{},addEventListener(){},removeEventListener(){}}
const renderer=new T.WebGPURenderer({device,canvas,context:ctx})
const target=new T.RenderTarget(64,64),scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.1,10)
cam.position.z=2
const quad=new T.Mesh(new T.PlaneGeometry(2,2))
quad.geometry.setAttribute('color',new T.Float32BufferAttribute(Array(4).fill([.25,.5,.75]).flat(),3))
scene.add(quad,new T.AmbientLight(0xffffff,1.5))
async function draw(mat){
 device.pushErrorScope('validation')
 const base=meshMaterial(mat,undefined,true)
 quad.material=base
 renderer.setRenderTarget(target)
 await renderer.compileAsync(scene,cam)
 renderer.render(scene,cam)
 const px=await renderer.readRenderTargetPixelsAsync(target,32,32,1,1)
 await device.queue.onSubmittedWorkDone()
 const error=await device.popErrorScope()
 assert.ok(!error,mat.name+' '+error?.message)
 assert.deepEqual(errors,[],mat.name)
 const sample=[...px.slice(0,4)]
 assert.ok(sample.length===4&&sample[3]>0,mat.name+' no fragment '+sample)
 base.dispose()
 return sample
}
const expected={If:.25,Constant2Vector:.25,Constant4Vector:.25,MaterialFunctionCall:.25,Reroute:.25,Scalar:.25,Parameter:.25,Add:1,Subtract:0,Multiply:.1875,Divide:1/3,Power:.25**.75,Lerp:.5,DotProduct:.5625,CrossProduct:0,Distance:Math.sqrt(.75),Min:.25,Max:.75,Clamp:.25,Saturate:.25,OneMinus:.75,Sine:1,Cosine:0,Frac:.25,Floor:0,Abs:.25,Normalize:1/Math.sqrt(3),Length:Math.sqrt(.1875),ComponentMask:.25,AppendVector:.25,ParticleColor:1,ParticleAlpha:1,VertexColor:.25,Time:.125,TextureSample:1,NormalWS:0,CameraVector:0,Output:.25,TextureCoordinate:.5078125,SmoothStep:.15625}
try{
 await renderer.init()
 assert.equal(renderer.backend.isWebGPUBackend,true)
 clock.value=.5
 for(const [type,inputs] of Object.entries(operations)){
   const links=Object.fromEntries((type==='MaterialFunctionCall'?['X','Y']:inputs).map(k=>[k,({B:'b',Exp:'b',Max:'one',Min:'zero',Alpha:'half'})[k]||'a']))
   const value=['Color','VectorParameter'].includes(type)?'#4080c0':type==='TextureSample'?'':type==='TextureCoordinate'?1:.25
   const graph={...newMaterial(),name:type,shading:'unlit',nodes:[n('Scalar','a',0,0,{},.25),n('Scalar','b',0,0,{},.75),n('Scalar','half',0,0,{},.5),n('Scalar','one',0,0,{},1),n('Scalar','zero',0,0,{},0),...(type==='Output'?[]:[n(type,'op',0,0,links,value)]),n('Output','out',1,1,{base:type==='Output'?'a':'op'})]}
   const rgba=await draw(graph)
   if(type in expected)assert.ok(Math.abs(rgba[0]/255-expected[type])<.009,type+' '+rgba+' expected '+expected[type])
   rows.push({group:'材质表达式',key:type,test:'WebGPU 绘制与像素回读'+(type in expected?'，R 分量数值断言':''),rgba})
 }
 for(const [key,expected] of Object.entries({r:.15,g:.35,b:.55,a:.75,MakeFloat2:.15,MakeFloat3:.15,VectorLength:Math.sqrt(.15**2+.35**2+.55**2),SmoothStep:.28175})){
   const src={...n('Constant4Vector','v',0,0),constants:{R:.15,G:.35,B:.55,A:.75}}
   const inputs={MakeFloat2:{X:'v.r',Y:'v.g'},MakeFloat3:{X:'v.r',Y:'v.g',Z:'v.b'},VectorLength:{Input:'v'},SmoothStep:{Value:'v.g'}}[key]
   const nodes=[src,...(inputs?[{...n('MaterialFunctionCall','fn',0,0,inputs),fn:key}]:[]),n('Output','out',1,1,{base:inputs?'fn':'v.'+key})]
   const rgba=await draw({...newMaterial(),name:key,shading:'unlit',nodes})
   assert.ok(Math.abs(rgba[0]/255-expected)<.009,key+' '+rgba+' vs '+expected)
   rows.push({group:'材质分量与函数',key,test:'WebGPU 绘制与像素数值断言',rgba})
 }
 for(const port of renderedPorts){
   const graph={...newMaterial(),name:port,shading:port==='subsurface'?'cloth':port.startsWith('custom')?'clearcoat':'lit',blend:port==='opacity'?'translucent':port==='mask'?'masked':'opaque',nodes:[n('Color','v',0,0,{},'#b7bccd'),n('Output','out',1,1,{[port]:'v'})]}
   rows.push({group:'材质输出',key:port,test:'WebGPU 着色与像素回读',rgba:await draw(graph)})
 }
 for(const shading of ['lit','unlit'])for(const blend of ['opaque','masked','additive','translucent']){
    rows.push({group:'材质混合',key:shading+' / '+blend,test:'WebGPU 着色与像素回读',rgba:await draw({...newMaterial(),shading,blend})})
 }
 fs.mkdirSync('test-output',{recursive:true})
 fs.writeFileSync('test-output/material-gpu.json',JSON.stringify({device:adapter.info.device,rows},null,2))
 console.log(adapter.info.device,rows.length,'material render and readback cases')
}finally{
 target.dispose();quad.geometry.dispose();renderer.dispose();device.destroy()
}

