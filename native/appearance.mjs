// Serve the 5.9 resources to this computer's loopback workspaces. If an
// optional file is missing, fall back to the locally installed editor.
import {createServer} from 'node:http'
import {existsSync,readFileSync} from 'node:fs'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {iconPaths,iconCss} from '../src/icon-map.js'
const {glyphs={}}=JSON.parse(readFileSync(new URL('../src/editor-profile.json',import.meta.url),'utf8'))
const engine=resolve(process.env.UE58_ENGINE||'D:/Program Files/Epic Games/UE_5.8/Engine')
const audit=resolve(process.env.FLUX_AUDIT_PROJECT||(process.env.FLUX_PROJECT||'E:/UEWork/FluxNiagara58')+'Audit')
const hdr=join(audit,'Saved/FluxPreview.hdr')
const source=resolve(process.env.UE59_ENGINE||'E:/UEWork/UnrealEngine-5.9.0-release/Engine')
const from=dir=>key=>existsSync(join(source,dir,key))?join(source,dir,key):join(engine,dir,key)
export function localIconCss(){
 const images={}
 for(const key of iconPaths){
  const path=from('')(key)
  if(existsSync(path))images[key]='data:image/'+(key.endsWith('.png')?'png':'svg+xml')+';base64,'+readFileSync(path).toString('base64')
 }
 return iconCss(images)
}
const origins=new Set(['http://127.0.0.1:4917','http://127.0.0.1:4838','http://127.0.0.1:4827'])
export function localWidgetCss(){
 const rules=[]
 const profileFile=new URL('../src/widget-profile.json',import.meta.url)
 if(existsSync(profileFile)){
  const {graph}=JSON.parse(readFileSync(profileFile,'utf8'))
  const loaded=[]
  for(const [name,b] of Object.entries(graph.brushes)){
   if(!/^\w+$/.test(b.path))continue
   const path=from('Content/Editor/Slate/Graph')(b.path+'.png')
   if(!existsSync(path))continue
   const buf=readFileSync(path),w=buf.readUInt32BE(16),h=buf.readUInt32BE(20)
   loaded.push(`--sl-${name}:url("data:image/png;base64,${buf.toString('base64')}")`)
   if(b.margin){
    const [l,t=l,r=l,d=l]=b.margin
    const slice=[t*h,r*w,d*h,l*w].map(n=>+n.toFixed(3))
    loaded.push(`--sl-${name}-9:var(--sl-${name}) ${slice.join(' ')} fill / ${slice.map(n=>n+'px').join(' ')} stretch`)
   }
  }
  const check=from('Content/Slate/Starship/CoreWidgets/CheckBox')('check.svg')
  if(existsSync(check))loaded.push('--sl-Check:url("data:image/svg+xml;base64,'+readFileSync(check).toString('base64')+'")')
  if(loaded.length)rules.push(':root{'+loaded.join(';')+'}')
  if(loaded.some(v=>v.startsWith('--sl-Body:')))rules.push('body #desk #mgNodes .mgNode{background:none;box-shadow:none}body #desk #mgNodes .mnTitle{background:none}body #desk #mgNodes .mnSpill{display:block}body #desk #mgNodes .mnPin:before{border:0;border-radius:0;background:currentColor;mask:var(--sl-Disconnected) center/contain no-repeat}body #desk #mgNodes .mnPin.linked:before{mask-image:var(--sl-Connected)}')
 }
 return rules.join('\n')
}
export function startAppearance(){
 const icons=localIconCss()
 if(!icons)return
 const rules=[localWidgetCss(),icons]
 const font=from('Content/Editor/Slate/Fonts')('FontAwesome.ttf')
 if(existsSync(font)){
   rules.push('@font-face{font-family:EditorGlyphs;src:url(data:font/ttf;base64,'+readFileSync(font).toString('base64')+')}')
   for(const [target,key] of [['.diKeyRow button:has(.i-move-diagonal)','Expand'],['.diHead .niFunction:has(.i-database)','Database']]){
     if(!/^[\da-f]{4}$/i.test(glyphs[key]))continue
     rules.push(target+' .i{display:none}'+target+'::after{content:"\\'+glyphs[key]+'";font:13px EditorGlyphs;order:-1;flex:none}'+target+'::before{order:-2}')
   }
 }
 for(const [font,weight] of [['Roboto-Regular',400],['Roboto-Bold',700]]){
   const file=from('Content/Slate/Fonts')(font+'.ttf')
   if(existsSync(file))rules.push('@font-face{font-family:EditorRoboto;font-weight:'+weight+';src:url(data:font/ttf;base64,'+readFileSync(file).toString('base64')+')}')
 }
 const css=Buffer.from(rules.join('\n'))
 const server=createServer((req,res)=>{
  const origin=req.headers.origin
  if(!origins.has(origin)||req.headers.host!=='127.0.0.1:4841'||req.method!=='GET'){res.writeHead(403);return res.end()}
  res.setHeader('Access-Control-Allow-Origin',origin)
  res.setHeader('Cache-Control','private, max-age=60')
  res.setHeader('X-Content-Type-Options','nosniff')
  if(req.url==='/editor.css'){res.setHeader('Content-Type','text/css');return res.end(css)}
  if(req.url==='/preview.hdr'&&existsSync(hdr)){res.setHeader('Content-Type','application/octet-stream');return res.end(readFileSync(hdr))}
  res.writeHead(404);res.end()
 })
 server.on('error',error=>{if(error.code!=='EADDRINUSE')console.warn(error.message)})
 server.listen(4841,'127.0.0.1',()=>console.log('Local Slate resources',rules.length,existsSync(hdr)))
 server.unref()
 return server
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const project=join(audit,'CurveReview.uproject')
 if(!existsSync(hdr)&&existsSync(project))spawnSync(join(engine,'Binaries/Win64/UnrealEditor-Cmd.exe'),[project,'-run=pythonscript','-script='+fileURLToPath(new URL('./export_preview.py',import.meta.url)),'-unattended','-NoP4','-nullrhi','-nosound','-nosplash','-nopause'],{windowsHide:true,stdio:'ignore'})
 startAppearance()?.ref()
}
