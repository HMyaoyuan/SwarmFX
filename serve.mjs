import {startAppearance,localIconCss} from './native/appearance.mjs'
if(fs.readFileSync(new URL('./dist/index.html',import.meta.url),'utf8').split('</style>',1)[0].includes('/*LOCAL_SLATE_BEGIN*/'))startAppearance()
import http from 'node:http'
import {folders} from './src/vfx-catalog.js'
const resources=Object.fromEntries(Object.keys(folders).map(k=>['/assets/vfx-'+k+'.zip','assets/vfx-'+k+'.zip']))
import fs from 'node:fs'
const icons=localIconCss()
export const server=http.createServer((req,res)=>{
 if(req.headers.host!=='127.0.0.1:'+server.address().port||!['GET','HEAD'].includes(req.method)){
  res.writeHead(403);res.end();return
 }
 const file=({...resources,'/guide':'guide/index.html','/llms.txt':'llms.txt','/llm.txt':'llms.txt','/llm.TXT':'llms.txt','/catalog.json':'catalog.json','/assets/quadrangle_sunny_1k.hdr':'assets/quadrangle_sunny_1k.hdr','/':'index.html','/index.html':'index.html','/LICENSES.txt':'LICENSES.txt','/swarmfx.mjs':'swarmfx.mjs','/swarmfx-cli.tgz':'swarmfx-cli.tgz','/guide/':'guide/index.html','/checksums.txt':'checksums.txt'})[req.url?.split('?')[0]]
 if(!file){res.writeHead(404);res.end();return}
 if(file.endsWith('.html'))res.setHeader('Link','</llms.txt>; rel="alternate"; type="text/plain", </guide/>; rel="help", </catalog.json>; rel="describedby"; type="application/json"')
 res.writeHead(200,{'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp','Cross-Origin-Resource-Policy':'same-origin','Content-Type':file.endsWith('.json')?'application/json; charset=utf-8':file.endsWith('.zip')?'application/zip':file.endsWith('.hdr')?'application/octet-stream':file.endsWith('tgz')?'application/gzip':file.endsWith('mjs')?'text/javascript; charset=utf-8':file.endsWith('txt')?'text/plain; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
 const data=fs.readFileSync(new URL('./dist/'+file,import.meta.url))
 // Only this loopback server can apply the user's installed icons. Keep disk
 // builds and deployment assets identical, even on machines with UE installed.
 res.end(icons&&file==='index.html'?data.toString('utf8').replace('</style>',()=>icons+'</style>'):data)
})
server.listen(Number(process.env.PORT)||4917,'127.0.0.1',()=>console.log('SwarmFX local http://127.0.0.1:'+server.address().port+'/'))

