import {startAppearance} from './appearance.mjs'
startAppearance()
import http from 'node:http'
import {fileURLToPath} from 'node:url'
import {join,dirname,resolve} from 'node:path'
import {readFile,writeFile,rename,mkdir,copyFile,access} from 'node:fs/promises'
import {randomUUID} from 'node:crypto'
import {spawn} from 'node:child_process'
import {createRequire} from 'node:module'
import {build} from 'esbuild'
import {normalizeModules} from './modules.mjs'
import {validate} from '../src/model.js'
import {sequenceExample} from '../src/example.js'
const {SignallingServer}=createRequire(import.meta.url)('@epicgames-ps/lib-pixelstreamingsignalling-ue5.8')
const base=dirname(fileURLToPath(import.meta.url)), root=resolve(process.env.FLUX_PROJECT||'E:/UEWork/FluxNiagara58')
const engine=resolve(process.env.UE58_ENGINE||'D:/Program Files/Epic Games/UE_5.8/Engine')
const saved=join(root,'Saved'), inbox=join(saved,'FluxInbox'), project=join(root,'FluxNiagara58.uproject')
const host='127.0.0.1',port=4838,signal=4898,origin='http://'+host+':'+port
const json=async(path)=>{try{return JSON.parse((await readFile(path,'utf8')).replace(/^\uFEFF/,''))}catch{return null}}
const status=async()=>{
  const pulse=await json(join(saved,'FluxStatus.json'))
  return {version:'5.8',ready:Date.now()/1000-(pulse?.updated||0)<10,streamers:bridge.streamerRegistry.count(),last:await json(join(saved,'FluxLast.json'))}
}
const bundle=(await build({entryPoints:[join(base,'client.js')],bundle:true,minify:true,write:false,platform:'browser',target:'es2022'})).outputFiles[0].contents
const html=`<!DOCTYPE html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Niagara · UE 5.8 | Flux 本机</title>
<style>*{box-sizing:border-box}body{background:#111;font:14px system-ui;color:#d1d1d1;overflow:hidden;margin:0}main,video{position:absolute;inset:0;width:100%;height:100%;object-fit:contain}output,button{position:absolute;inset:48% 0 auto;text-align:center;margin:auto}button{top:55%;width:120px;height:32px;background:#0579c7;color:white;border:0;cursor:pointer}</style>
<main></main><output>连接本机编辑器…</output><button hidden>点击开始</button><script src="/native.js" defer></script></html>`
async function enqueue(body){
 const id=randomUUID()
 await writeFile(join(inbox,id+'.tmp'),JSON.stringify(body),{flag:'wx'})
 await rename(join(inbox,id+'.tmp'),join(inbox,id+'.job'))
 return {id}
}
let lastPost=0
const httpServer=http.createServer(async(req,res)=>{
 res.setHeader('Cache-Control','no-store')
 res.setHeader('Cross-Origin-Resource-Policy','same-origin')
 res.setHeader('X-Frame-Options','DENY')
 res.setHeader('X-Content-Type-Options','nosniff')
 res.setHeader('Content-Security-Policy',"frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
 const reply=(code,body,type='application/json')=>{res.writeHead(code,{'Content-Type':type+'; charset=utf-8'});res.end(type==='application/json'?JSON.stringify(body):body)}
 try{
  if(req.headers.host!==host+':'+port || (req.headers.origin && req.headers.origin!==origin)||req.headers['sec-fetch-site']==='cross-site')return reply(403,{error:'仅允许本机同源访问'})
  const path=req.url.split('?')[0]
  if(req.method==='GET'){
    if(path==='/assets/quadrangle_sunny_1k.hdr')return reply(200,await readFile(join(base,'../dist/assets/quadrangle_sunny_1k.hdr')),'application/octet-stream')
    if(path==='/')return reply(200,await readFile(join(base,'../dist/index.html')),'text/html')
    if(path==='/ue')return reply(200,html,'text/html')
    if(path==='/native.js')return reply(200,bundle,'text/javascript')
    if(path==='/api/status')return reply(200,await status())
    if(path==='/inventory')return reply(200,await readFile(join(root,'Audit','Inventory.html')),'text/html')
    if(path==='/api/inventory')return reply(200,await json(join(root,'Audit','Inventory.json')))
    const id=path.match(/^\/api\/job\/([a-f0-9-]{36})$/)?.[1]
    if(id)return reply(200,await json(join(inbox,id+'.result.json'))||{pending:true})
  }
  if(req.method==='POST'&&['/api/convert','/api/open'].includes(path)){
    if(req.headers.origin!==origin||!/^application\/json\b/i.test(req.headers['content-type']||''))return reply(403,{error:'需要本机页面的 JSON 请求'})
    if(!((await status()).ready))return reply(503,{error:'UE 尚未准备好，请稍后重试'})
    if(Date.now()-lastPost<1000)return reply(429,{error:'请等待上一条指令完成'})
    let bytes=0,chunks=[]
    for await(const chunk of req){bytes+=chunk.length;if(bytes>8*1024*1024)return reply(413,{error:'工程超过 8 MiB'});chunks.push(chunk)}
    const body=JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if(path==='/api/open'&&!['asset','sequence'].includes(body?.open))throw Error('仅可打开当前的系统或序列')
    lastPost=Date.now()
    if(path==='/api/open')return reply(202,await enqueue({open:body.open}))
    const projectData=validate(body)
    if(body.nativeModules?.length||body.nativeModules&&!Array.isArray(body.nativeModules)){
      const index=await json(join(root,'Audit','Inventory.json'))
      if(!index)throw Error('请先生成本机 UE 模块索引')
      projectData.nativeModules=normalizeModules(index.rows,body.nativeModules,projectData)
    }
    return reply(202,await enqueue(projectData))
  }
  reply(404,{error:'未找到资源'})
 }catch(e){reply(400,{error:e.message})}
})
const bridge=new SignallingServer({httpServer,streamerPort:signal,streamerWsOptions:{host,verifyClient:({origin:o,req})=>(!o||o==='http://127.0.0.1')&&req.socket.remoteAddress===host},playerWsOptions:{verifyClient:({origin:o,req})=>o===origin&&req.headers.host===host+':'+port},peerOptions:{iceServers:[]},maxSubscribers:2})
await access(join(engine,'Binaries/Win64/UnrealEditor.exe'))
await mkdir(inbox,{recursive:true})
await mkdir(join(root,'Content/Python'),{recursive:true})
await mkdir(join(root,'Config'),{recursive:true})
for(const file of ['FluxNiagara58.uproject','DefaultEngine.ini','DefaultEditorPerProjectUserSettings.ini']){
 const dest=join(root,file.endsWith('.uproject')?'':'Config',file)
 try{await access(dest)}catch{await copyFile(join(base,file),dest)}
}
for(const file of ['flux_ue.py','init_unreal.py'])await copyFile(join(base,file),join(root,'Content/Python',file))
httpServer.listen(port,host,async()=>{
 console.log('Flux 本机 '+origin+'/ue')
 if(process.argv.includes('--no-editor'))return
 if((await status()).ready){
    const pulse=await json(join(saved,'FluxStatus.json'))
    try{process.kill(pulse.pid,0);return}catch{}
 }
 if(!await json(join(saved,'FluxLast.json')))await enqueue(validate(sequenceExample()))
 const exe=join(engine,'Binaries/Win64/UnrealEditor.exe')
 await access(exe)
 const child=spawn(exe,[project,'-FluxBridge','-NoP4','-RenderOffscreen','-nosound','-nosplash','-NoLoadingScreen','-NoRestoreOpenAssetTabs','-EnablePlugins=PixelStreaming2','-PixelStreamingEditorStartOnLaunch=true','-PixelStreamingEditorUseRemoteSignallingServer=true','-PixelStreamingEditorSource=Editor','-PixelStreamingConnectionURL=ws://127.0.0.1:'+signal,'-PixelStreamingID=FluxEditor','-EditorPixelStreamingRes=1600x900','-PixelStreamingWebRTCFps=30','-ExecCmds=t.MaxFPS 45','-abslog='+join(saved,'Stream.log')],{windowsHide:true,stdio:'ignore'})
 console.log('Unreal Editor PID',child.pid)
 child.on('exit',code=>{console.log('Editor closed',code);process.exit(code||0)})
})

