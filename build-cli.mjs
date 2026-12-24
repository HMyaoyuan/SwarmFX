import fs from 'node:fs'
import {build} from 'esbuild'
import {catalog} from './src/actions.js'
import {folders} from './src/vfx-catalog.js'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {dirname,join} from 'node:path'
import {gunzipSync} from 'node:zlib'
import assert from 'node:assert/strict'

const dir='cli-dist',web='web-dist'
fs.mkdirSync(dir,{recursive:true})
const packs=Object.fromEntries(Object.keys(folders).map(f=>[f,fs.readFileSync('resources/vfx/'+f+'.zip').toString('base64')]))
const renderDeps=Object.fromEntries(['webgpu','@napi-rs/canvas'].map(k=>[k,JSON.parse(fs.readFileSync('node_modules/'+k+'/package.json','utf8')).version]))
await build({external:Object.keys(renderDeps),plugins:[{name:'single-three',setup(b){b.onResolve({filter:/^three$/},()=>({path:fs.realpathSync('node_modules/three/build/three.webgpu.js')}))}}],define:{SWARMFX_PACKS:JSON.stringify(packs)},entryPoints:['cli.mjs'],bundle:true,minify:true,platform:'node',target:'node22',format:'esm',outfile:dir+'/swarmfx.mjs',banner:{js:'#!/usr/bin/env node'}})
const pkg={name:'swarmfx-cli',version:'1.4.0',optionalDependencies:renderDeps,description:'SwarmFX local project CLI and stdio MCP',bin:{swarmfx:'swarmfx.mjs'},engines:{node:'>=22'},type:'module',files:['swarmfx.mjs','README.md','LICENSES.txt'],license:'UNLICENSED',private:true}
fs.writeFileSync(dir+'/package.json',JSON.stringify(pkg,null,2))
fs.copyFileSync('public/cli-readme.md',dir+'/README.md')
fs.copyFileSync('dist/LICENSES.txt',dir+'/LICENSES.txt')
fs.chmodSync(dir+'/swarmfx.mjs',0o755)
const npm=process.env.npm_execpath||join(dirname(process.execPath),'node_modules/npm/bin/npm-cli.js')
execFileSync(process.execPath,[npm,'pack','--ignore-scripts','--offline','--silent'],{cwd:dir,windowsHide:true})
const tar=fs.readFileSync(dir+'/swarmfx-cli-'+pkg.version+'.tgz')
assert.ok(gunzipSync(tar).includes(Buffer.from('package/swarmfx.mjs')))
const hdri='assets/quadrangle_sunny_1k.hdr'
fs.mkdirSync('dist/assets',{recursive:true})
const packsOut=Object.keys(packs).map(f=>{
 const file='assets/vfx-'+f+'.zip'
 fs.copyFileSync('resources/vfx/'+f+'.zip','dist/'+file)
 return file
})
fs.copyFileSync('public/'+hdri,'dist/'+hdri)
assert.equal(createHash('sha256').update(fs.readFileSync('dist/'+hdri)).digest('hex'),'10c5b61a6bb21fe32bb99f9623d79e2c129e113a25d76f20420a3ed73dbd17a2')
fs.mkdirSync('dist/guide',{recursive:true})
fs.writeFileSync('dist/swarmfx-cli.tgz',tar)
fs.copyFileSync(dir+'/swarmfx.mjs','dist/swarmfx.mjs')
fs.copyFileSync('public/guide.html','dist/guide/index.html')
fs.copyFileSync('public/llms.txt','dist/llms.txt')
fs.writeFileSync('dist/catalog.json',JSON.stringify(catalog(),null,2)+'\n')
fs.copyFileSync('public/_headers','dist/_headers')
fs.copyFileSync('public/_redirects','dist/_redirects')
const digest=n=>createHash('sha256').update(fs.readFileSync('dist/'+n)).digest('hex')+'  '+n+'\n'
fs.writeFileSync('dist/checksums.txt',digest('swarmfx.mjs')+digest('swarmfx-cli.tgz')+digest('index.html')+digest(hdri)+digest('llms.txt')+digest('catalog.json')+digest('guide/index.html')+packsOut.map(digest).join(''))
const html=fs.readFileSync('dist/index.html','utf8')
if(!html.slice(0,html.indexOf('</style>')).includes('/*LOCAL_SLATE_BEGIN*/')){
 const allowed=[...packsOut,hdri,'llms.txt','catalog.json','index.html','_headers','_redirects','swarmfx.mjs','swarmfx-cli.tgz','guide/index.html','LICENSES.txt','checksums.txt']
 assert.ok(!/--sl-Body:url|--sl-Check:url|chat\/completions|[A-Z]:[\\/]+Users[\\/]+[^\\/"'\s]{2,}|AI 助手/.test(html))
 fs.mkdirSync(web+'/assets',{recursive:true})
 fs.mkdirSync(web+'/guide',{recursive:true})
 for(const f of allowed)fs.copyFileSync('dist/'+f,web+'/'+f)
 for(const f of fs.readdirSync(web,{recursive:true,withFileTypes:true})){
  const name=join(f.parentPath,f.name).slice(web.length+1).replaceAll('\\','/')
  assert.ok(f.isDirectory()?['guide','assets'].includes(name):f.isFile()&&allowed.includes(name),'Unexpected public file: '+name)
 }
 console.log('SwarmFX: verified static release, '+allowed.length+' allowlisted files')
}
