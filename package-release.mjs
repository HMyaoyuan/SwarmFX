// Offline project files only. Editor binaries, dependency folders, browser data
// and the local comparison captures are deliberately outside this allowlist.
import fs from 'node:fs'
import {folders} from './src/vfx-catalog.js'
import assert from 'node:assert/strict'
import {zipSync,unzipSync} from 'fflate'
const files={}
function include(path){
 const info=fs.lstatSync(path)
 if(info.isSymbolicLink())return
 if(info.isDirectory()){
   for(const name of fs.readdirSync(path).sort()){
     if(/^(?:\.|node_modules$|__pycache__$)|\.py[co]$/.test(name))continue
     include(path+'/'+name)
   }
 }else if(info.isFile())files['SwarmFX/'+path]=fs.readFileSync(path)
}
const readmeImages=['aurora-trail.gif','ember-core.gif','ion-bloom.gif','aurora-niagara.jpg','material.jpg'].map(f=>'docs/images/'+f)
for(const name of ['README.md','GUIDE.md',...readmeImages,'NIAGARA-PARITY.md','WORKSPACES.md','WINDOWS.md','Open-Docking.cmd','DETAILS.md','Open-Details.cmd','Open-Production.cmd','package.json','package-lock.json','build.mjs','build-cli.mjs','build-vfx.mjs','resources/vfx','cli.mjs','public','wrangler.jsonc','package-release.mjs','serve.mjs','eslint.config.mjs','Open-Niagara.cmd','Open-WebGPU.cmd','Open-Shared-Curves.cmd','.gitignore','src','tests','examples','native','dist'])include(name)
const html='SwarmFX/dist/index.html'
files[html]=Buffer.from(files[html].toString('utf8').replace(/\/\*LOCAL_SLATE_BEGIN\*\/[\s\S]*?\/\*LOCAL_SLATE_END\*\//g,''))
assert.ok(!/--sl-Body:url|\/\*LOCAL_SLATE_BEGIN\*\/|--sl-Check:url/.test(files[html].toString('utf8').split('</style>',1)[0]),'Local editor brushes must not ship in the zip')
const packs=Object.fromEntries(Object.keys(folders).map(f=>[f,files['SwarmFX/dist/assets/vfx-'+f+'.zip'].toString('base64')]))
const panorama=files['SwarmFX/dist/assets/quadrangle_sunny_1k.hdr']
files[html]=Buffer.from(files[html].toString('utf8').replace('<script id="fluxEntry">','<script id="vfx-bundles" type="application/json">'+JSON.stringify(packs)+'</script><script id="swarmfx-hdr" type="application/octet-stream">'+panorama.toString('base64')+'</script><script id="fluxEntry">'))
const archive=zipSync(files,{level:8})
const unpacked=unzipSync(archive)
assert.equal(Object.keys(unpacked).length,Object.keys(files).length)
for(const [name,buf] of Object.entries(files))assert.ok(buf.equals(unpacked[name]),name)
assert.ok(unpacked['SwarmFX/dist/index.html']&&unpacked['SwarmFX/examples/共享曲线.flux.json'])
fs.writeFileSync('SwarmFX.zip',archive)
console.log(Object.keys(files).length+' verified project files, '+archive.length+' bytes')
