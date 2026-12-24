import {create,globals} from 'webgpu'
import {createCanvas,ImageData} from '@napi-rs/canvas'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {preset,assets,validate} from '../src/model.js'
import {camera,createGPU} from '../src/gpu.js'
Object.assign(globalThis,globals)
const instance=create([]),ad=await instance.requestAdapter(),d=await ad.requestDevice(),errors=[]
globalThis.dawnRef={instance,ad,d}
d.addEventListener('uncapturederror',e=>{errors.push(e.error.message);console.error(e.error.message)})
const gpu=await createGPU(d),w=896,h=536,tex=d.createTexture({format:'rgba8unorm',size:[w,h],usage:GPUTextureUsage.COPY_SRC|GPUTextureUsage.RENDER_ATTACHMENT})
fs.mkdirSync('test-output',{recursive:true})
const captures=[]
let revision=1
for(const key of process.argv.slice(2).length?process.argv.slice(2):Object.keys(assets)){
  const p=validate(preset(key))
  for(let i=0;i<(key==='smoke'?26:2);i++)gpu.draw(tex.createView(),p,1.4+i/40,camera(),w,h,1,1/40,revision,null)
  revision++
  const read=d.createBuffer({size:w*h*4,usage:GPUBufferUsage.COPY_DST|GPUBufferUsage.MAP_READ})
  const enc=d.createCommandEncoder()
  enc.copyTextureToBuffer({texture:tex},{buffer:read,bytesPerRow:w*4},[w,h])
  d.queue.submit([enc.finish()]);await read.mapAsync(GPUMapMode.READ)
  const data=new Uint8ClampedArray(read.getMappedRange()).slice()
  read.unmap();read.destroy()
  let bright=0,hot=0
  for(let j=0;j<data.length;j+=4){if(data[j+2]>40||data[j]>40)bright++;if(data[j]>250)hot++}
  console.log(key,bright,hot);assert.ok(bright>100,'Missing particles')
  captures.push({key,data})
}
await d.queue.onSubmittedWorkDone()
assert.deepEqual(errors,[])
gpu.dispose();tex.destroy();d.destroy()
for(const {key,data} of captures){
  const ctx=createCanvas(w,h).getContext('2d')
  ctx.putImageData(new ImageData(data,w,h),0,0)
  fs.writeFileSync('test-output/'+key+'.png',ctx.canvas.toBuffer('image/png'))
}
console.log('GPU captures verified:',captures.length)
delete globalThis.dawnRef
