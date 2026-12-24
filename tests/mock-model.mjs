// Local integration test fixture. Run alongside a preview on port 4818.
import http from 'node:http'
const origin='http://127.0.0.1:4818'
const server=http.createServer((req,res)=>{
 if(req.headers.origin!==origin||req.url!=='/v1/chat/completions'){res.writeHead(403);res.end();return}
 res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Access-Control-Allow-Headers','content-type')
 if(req.method==='OPTIONS'){res.writeHead(204);res.end();return}
 let data=''
 req.on('data',s=>{data+=s;if(data.length>2e6)req.destroy()})
 req.on('end',()=>{
  try{
   const {messages,model}=JSON.parse(data),body=messages[1].content
   const {state,stage}=JSON.parse(body[0].text)
   if(model!=='flux-test'||!state.p.emitters.length||!body[2].image_url.url.startsWith('data:image/jpeg;base64,')||body[2].image_url.url.length<5000)throw Error('Expected current scene and preview')
   const second=stage.includes('更新后')
   console.log(second?'Review with updated image':'Request with image',state.revision)
   const response={summary:'测试模型已写入场景',actions:[{op:'set',values:second?{noise:.2}:{spin:.5}}]}
   res.setHeader('Content-Type','application/json')
   res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(response)}}]}))
  }catch{res.writeHead(400);res.end()}
 })
})
server.listen(4819,'127.0.0.1',()=>console.log('Mock model ready at http://127.0.0.1:4819/v1/chat/completions'))

