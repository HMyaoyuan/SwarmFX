import 'fake-indexeddb/auto'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {clock} from '../src/materials.js'
import {loadAsset} from '../src/content.js'
import {setSpriteMap,retainSpriteMaps} from '../src/gpu.js'
import {provideVfx} from '../src/vfx-media.js'
import {libraryPreview,prepareVfx} from '../src/vfx-materials.js'
import {materialId} from '../src/vfx-catalog.js'

export async function verifyVfx({stage,st,engine,frame,delta,base,errors}){
 provideVfx(folder=>fs.readFileSync('resources/vfx/'+folder+'.zip'))
 globalThis.createImageBitmap=async blob=>loadImage(Buffer.from(await blob.arrayBuffer()))
 globalThis.OffscreenCanvas=class{constructor(w,h){return createCanvas(w,h)}}
 const project=libraryPreview(),materials=project.production.materials,dimension=192
 const tile=key=>Object.assign(createCanvas(dimension,dimension),{dataset:{thumb:'mat',key},isConnected:true})
 const data=t=>t.getContext('2d').getImageData(0,0,dimension,dimension).data
 const get=async(list,time)=>{
  clock.value=time
  const tiles=list.map(m=>tile(m.id))
  await stage.thumbnails.populate({querySelectorAll:()=>tiles},{...project})
  for(const el of tiles){
   assert.equal(el.dataset.ready,'true',el.dataset.key+' '+el.title)
   const pixels=data(el)
   assert.ok(new Set(new Uint32Array(pixels.buffer)).size>15,el.dataset.key+' is blank')
  }
  assert.deepEqual(errors,[])
  return tiles
 }
 const first=await get(materials,.28)
 const sheet=createCanvas(8*160,Math.ceil(first.length/8)*180),ctx=sheet.getContext('2d')
 ctx.fillStyle='#14161b';ctx.fillRect(0,0,sheet.width,sheet.height)
 ctx.font='13px Arial';ctx.fillStyle='#dadde5';ctx.textAlign='center'
 for(const [i,el] of first.entries()){
  const x=i%8*160,y=Math.floor(i/8)*180
  ctx.drawImage(el,x+4,y+4,152,152);ctx.fillText(materials[i].name,x+80,y+171)
  const parent=materials[i].parent
  if(parent){
   const src=data(first[materials.findIndex(m=>m.id===parent)])
   assert.ok(data(el).some((v,i)=>v!==src[i]),el.dataset.key+' did not alter its parent')
  }
 }
 fs.mkdirSync('test-output',{recursive:true});fs.writeFileSync('test-output/vfx-materials.png',sheet.toBuffer('image/png'))
 const animated=['Master','MasterAlpha','Flipbook','Smoke','Fire','Distortion','Shield','Beam','Trail','Ring'].map(key=>materials.find(m=>m.id===materialId(key)))
 const next=await get(animated,.77)
 for(const [i,m] of animated.entries()){
  const before=data(first[materials.indexOf(m)])
  assert.ok(data(next[i]).some((v,j)=>Math.abs(v-before[j])>4),m.name+' animation is static')
 }
 console.log('Verified',first.length,'VFX graphs and',animated.length,'animated material comparisons')
 for(const key of ['smoke_07','spotlight_4']){
  const actions=[{op:'vfx',key,target:'sprite',emitter:'em1'}]
  await prepareVfx(actions);st.apply(actions)
  const asset=st.p.production.assets.find(a=>a.id===st.e.spriteAsset)
  const {texture}=await loadAsset(asset)
  setSpriteMap(asset,texture)
  const result=await frame()
  const side=key==='smoke_07'?512:1024
  assert.equal(engine.layers.get('em1').tex.size,side**2*4)
  delta('VFX 精灵原图',key,base,result)
  assert.ok(st.history());retainSpriteMaps(new Set())
 }
 for(const m of materials){
  const key=m.id.slice('sfx_mat_'.length)
  const actions=[{op:'vfx',key,target:'material',actor:'fx'}]
  await prepareVfx(actions);st.apply(actions)
  await Promise.all(st.p.production.assets.map(loadAsset))
  const assigned=await frame()
  delta('VFX 粒子对象材质',m.name,base,assigned)
  assert.ok(st.history())
 }
 assert.deepEqual(errors,[])
 delete globalThis.OffscreenCanvas;delete globalThis.createImageBitmap
}
