import test from 'node:test'
import assert from 'node:assert/strict'
import {spawnSync} from 'node:child_process'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import 'fake-indexeddb/auto'
import {catalog,Studio} from '../src/actions.js'
import {validate} from '../src/model.js'
import {provideVfx,bytesFor,spriteFor,loadGroup} from '../src/vfx-media.js'
import {prepareVfx,libraryPreview} from '../src/vfx-materials.js'
import {folders,textures,masters,variants,materialId,materialByKey,assetKey} from '../src/vfx-catalog.js'
import {serializeProject,readProject,exportPack,importFiles} from '../src/content.js'
import {decodeProject} from '../src/project-file.js'
const group=f=>fs.readFileSync('resources/vfx/'+f+'.zip')
provideVfx(group)
const action=(key,target='material',extra={})=>({op:'vfx',key,target,...extra})
const by=(s,key)=>s.p.production.materials.find(m=>m.id===materialId(key))
const all=[...materialByKey.keys()].map(key=>action(key))
const hash=buf=>createHash('sha256').update(buf).digest('hex')

test('VFX texture archives preserve the PNGs, channel masks, dimensions and tileable fields',async()=>{
 const hashes=JSON.parse(fs.readFileSync('resources/vfx/hashes.json','utf8'))
 assert.equal(textures.length,105)
 assert.equal(new Set(textures.map(t=>t.key)).size,textures.length)
 assert.equal(textures.filter(t=>t.source==='Kenney').length,80)
 assert.equal(textures.filter(t=>t.source==='RPicster').length,12)
 for(const folder of Object.keys(folders)){
  const pack=await loadGroup(folder)
  assert.equal(Object.keys(pack).length,textures.filter(t=>t.folder===folder).length*2)
 }
 for(const t of textures){
  const png=await bytesFor(t.key)
  assert.equal(hash(png),hashes[t.key],t.key)
  const img=await loadImage(Buffer.from(png))
  assert.equal(img.width,t.size);assert.equal(img.height,t.size)
  const pixels=Buffer.from(spriteFor(t.key),'base64')
  assert.equal(pixels.length,96*96*4)
  const mask=pixels.filter((_,i)=>i%4===3)
  assert.ok(new Set(mask).size>5,t.name+' has an empty mask')
  if(t.folder==='field'){
   const ctx=createCanvas(512,512).getContext('2d')
   ctx.drawImage(img,0,0)
   const data=ctx.getImageData(0,0,512,512).data
   for(let ch=0;ch<t.channel.length;ch++){
    const at=(x,y)=>data[(y*512+x)*4+ch]
    let seam=0,inner=0
    for(let i=0;i<512;i++){
     seam+=Math.abs(at(0,i)-at(511,i))+Math.abs(at(i,0)-at(i,511))
     for(let j=1;j<512;j+=16)inner+=Math.abs(at(j,i)-at(j-1,i))+Math.abs(at(i,j)-at(i,j-1))
    }
    assert.ok(seam/1024<inner/(1024*32)*2.5+2,t.key+' channel '+ch+' seam')
   }
  }
 }
})
test('Folders load once, retry after errors and reject arbitrary paths',async()=>{
 let count=0
 provideVfx(f=>{if(++count===1)throw Error('offline');return group(f)})
 try{
  await assert.rejects(bytesFor('spark_03'),/offline/)
  await Promise.all(['spark_03','dirt_01','muzzle_02'].map(bytesFor))
  assert.equal(count,2)
  await assert.rejects(loadGroup('../private'));await assert.rejects(bytesFor('toString'));assert.equal(count,2)
 }finally{provideVfx(group)}
})
test('All master graphs and instance overrides install atomically and preserve edits on reuse',async()=>{
 assert.equal(catalog().vfx.masters.length,13);assert.equal(variants.length,19)
 const st=new Studio(),before=JSON.stringify(st.p)
 await prepareVfx(all)
 st.apply(all)
 assert.equal(st.p.production.materials.length,all.length+2)
 assert.equal(libraryPreview().production.materials.length,all.length)
 const ids=new Set(st.p.production.assets.map(a=>a.id))
 for(const spec of [...masters,...variants]){
  const m=by(st,spec.key)
  assert.equal(m.name,spec.name)
  assert.equal(m.parent,spec.parent?materialId(spec.parent):undefined)
  for(const n of m.nodes)if(n.type==='TextureSample')assert.ok(ids.has(n.value),m.name+' '+n.id)
  for(const [id,v] of Object.entries(spec.values||{}))assert.equal(m.nodes.find(n=>n.id===id).value,v)
 }
 assert.ok(st.history());assert.equal(JSON.stringify(st.p),before);assert.ok(st.history(true))
 st.apply([{op:'materialValue',id:materialId('Fire'),node:'gain',value:9},{op:'materialOverride',id:materialId('BlueFire'),node:'gain',value:8}])
 const rev=st.rev
 st.apply(all)
 assert.equal(st.rev,rev);assert.equal(by(st,'Fire').nodes.find(n=>n.id==='gain').value,9)
 assert.equal(by(st,'BlueFire').overrides.gain,8)
 const p=JSON.stringify(st.p)
 for(const bad of [action('unknown'),action('Fire','material',{actor:'sun'}),action('Flow','sample',{material:materialId('BlueFire')}),action('Flow','sample',{material:'rim',node:'gain'}),action('spark_01','sprite',{emitter:'gone'}),action('Cells','other')]){
  assert.throws(()=>st.apply([action('window_04','texture'),bad]));assert.equal(JSON.stringify(st.p),p)
 }
})
test('Original images, sprite masks and parent/child texture references survive portable JSON and remapped ZIPs',async()=>{
 const actions=[action('BlueFire','material',{actor:'fx'}),action('flame_03','sample',{material:materialId('BlueFire'),node:'mainTex'}),action('Flow','sample',{material:'rim',x:240,y:-16}),action('smoke_07','sprite',{emitter:'em1'})]
 const st=new Studio()
 await prepareVfx(actions);st.apply(actions)
 assert.equal(st.e.material,'texture');assert.equal(st.e.blend,'normal');assert.equal(st.e.texture.length,49152)
 assert.equal(st.e.spriteAsset,assetKey('smoke_07'))
 assert.equal(by(st,'BlueFire').overrides.mainTex,assetKey('flame_03'))
 assert.equal(st.p.production.materials[0].nodes.at(-1).x,240)
 assert.equal(st.p.production.levels[0].actors.find(a=>a.kind==='fx').material,materialId('BlueFire'))
 const text=await serializeProject(st.p),{project,files}=decodeProject(text)
 for(const a of project.production.assets)assert.equal(hash(Buffer.from(files[a.id][a.file],'base64')),hash(await bytesFor(a.library)))
 const blob=await exportPack(project)
 provideVfx(()=>{throw Error('must work offline')})
 try{
  assert.deepEqual(await readProject(text),project)
  const got=(await importFiles([new File([blob],'test.flux.zip')],validate)).project
  const restored=new Studio(got),assets=got.production.assets
  assert.notEqual(restored.e.spriteAsset,st.e.spriteAsset)
  assert.equal(restored.e.spriteAsset,assets.find(a=>a.library==='smoke_07').id)
  assert.equal(by(restored,'BlueFire').overrides.mainTex,assets.find(a=>a.library==='flame_03').id)
  restored.apply([action('flame_03','texture')]);assert.equal(restored.p.production.assets.length,assets.length)
  assert.ok(await serializeProject(restored.p))
  restored.apply([{op:'set',values:{texture:st.e.texture}}]);assert.equal(restored.e.spriteAsset,undefined)
 }finally{provideVfx(group)}
})
test('Local CLI can apply the VFX catalog and embed PNGs in a new file without a server',t=>{
 const dir=fs.mkdtempSync(join(tmpdir(),'swarmfx-vfx-')),file=join(dir,'demo.swarmfx.json')
 t.after(()=>{for(const f of [file,file+'.bak'])if(fs.existsSync(f))fs.unlinkSync(f);fs.rmdirSync(dir)})
 const cli=(args,input)=>{
  const res=spawnSync(process.execPath,[process.env.SWARMFX_TEST_CLI||'cli.mjs',...args],{encoding:'utf8',input,windowsHide:true})
  assert.equal(res.status,0,(res.stderr||'').slice(-450))
  return JSON.parse(res.stdout)
 }
 const c=cli(['catalog','/vfx'])
 assert.equal(c.textures.length,105)
 const {revision}=cli(['init',file])
 const actions=[action('Detonation'),action('smoke_02','sprite',{emitter:'em1'}),action('Master'),action('Void')]
 cli(['apply',file,'--revision',revision],JSON.stringify(actions))
 const {files,project}=decodeProject(fs.readFileSync(file,'utf8'))
 assert.equal(Object.keys(files).length,project.production.assets.length)
 assert.equal(cli(['check',file]).embeddedAssets,Object.keys(files).length)
 assert.ok(files.sfx_ShockAtlas['ShockAtlas.png'].length>100000)
})
