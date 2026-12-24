import {startAppearance} from './native/appearance.mjs'
if(fs.readFileSync(new URL('./dist/index.html',import.meta.url),'utf8').split('</style>',1)[0].includes('/*LOCAL_SLATE_BEGIN*/'))startAppearance()
import http from 'node:http'
import fs from 'node:fs'
const server=http.createServer((req,res)=>{
 const file=({'/assets/quadrangle_sunny_1k.hdr':'assets/quadrangle_sunny_1k.hdr','/':'index.html','/index.html':'index.html','/LICENSES.txt':'LICENSES.txt','/swarmfx.mjs':'swarmfx.mjs','/swarmfx-cli.tgz':'swarmfx-cli.tgz','/guide/':'guide/index.html','/checksums.txt':'checksums.txt'})[req.url?.split('?')[0]]
 if(!file){res.writeHead(404);res.end();return}
 res.writeHead(200,{'Cross-Origin-Opener-Policy':'same-origin','Cross-Origin-Embedder-Policy':'require-corp','Cross-Origin-Resource-Policy':'same-origin','Content-Type':file.endsWith('.hdr')?'application/octet-stream':file.endsWith('tgz')?'application/gzip':file.endsWith('mjs')?'text/javascript; charset=utf-8':file.endsWith('txt')?'text/plain; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'})
 res.end(fs.readFileSync(new URL('./dist/'+file,import.meta.url)))
})
server.listen(Number(process.env.PORT)||4917,'127.0.0.1',()=>console.log('SwarmFX local http://127.0.0.1:'+server.address().port+'/'))

