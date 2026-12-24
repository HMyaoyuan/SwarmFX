// Original point-cache exchange sample, with no third-party scene or UE files.
import 'fake-indexeddb/auto'
import fs from 'node:fs'
import {Studio} from '../src/actions.js'
import {preset,validate} from '../src/model.js'
import {importFiles,exportPack,loadAsset} from '../src/content.js'
import assert from 'node:assert/strict'
const count=150,fps=15,frames=61
const cache={header:{version:'1.0',num_frames:frames,num_points:count,num_samples:frames*count,num_attrib:3,attrib_name:['P','Cd','id'],attrib_size:[3,3,1],fps},cache_data:{frames:[]}}
const pi=Math.PI
for(let j=0;j<frames;j++){
 const f={frame:j,time:j/fps,frame_data:[]},phase=j/(frames-1)*pi*2
 for(let i=0;i<count;i++){
  const t=i/count*pi*2,theta=t+phase,r=3.4+.2*Math.cos(t*4+phase),wave=.5+.5*Math.sin(t*3-phase)
  f.frame_data.push([...[r*Math.cos(theta),.7+wave*.9,r*Math.sin(theta),.04+wave*.3,1-wave*.6,1].map(v=>+v.toFixed(4)),i])
 }
 cache.cache_data.frames.push(f)
}
const raw=JSON.stringify(cache)
fs.writeFileSync('examples/Orbit.hjson',raw)
const {asset}=await importFiles([new File([raw],'Orbit.hjson')],validate)
const studio=new Studio(preset('orb'))
studio.apply([{op:'system',values:{name:'电离轨道'}},{op:'assetFile',asset},{op:'actor',kind:'cache',id:'cache',values:{name:'Houdini 点缓存 · Orbit',asset:asset.id,z:35,size:6}},{op:'actor',kind:'rig',id:'rig',values:{name:'SK_机械翼',z:300,sx:.74,sy:.74,sz:.74}},{op:'levelTrack',id:'rig',prop:'rz',keys:[[0,0],[4,360],[8,720]]},{op:'levelTrack',id:'rig',prop:'z',mode:'smooth',keys:[[0,313],[2,379],[4,313],[6,379],[8,313]]},{op:'levelTrack',id:'blue',prop:'intensity',mode:'smooth',keys:[[0,5],[2,105],[4,5],[6,105],[8,5]]},{op:'levelTrack',id:'cine',prop:'fov',mode:'smooth',keys:[[0,54],[4,38],[8,54]]}])
const packed=await exportPack(studio.p)
fs.writeFileSync('examples/Orbit.flux.zip',new Uint8Array(await packed.arrayBuffer()))
const {project}=await importFiles([new File([packed],'demo.zip')],validate)
assert.equal(project.production.levels[0].tracks.length,4)
assert.equal((await loadAsset(project.production.assets[0])).cache.frames.length,frames)
console.log('Orbit demo archive reopened with all 61 cache frames and 4 tracks')

