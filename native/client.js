import {PixelStreaming,Config} from '@epicgames-ps/lib-pixelstreamingfrontend-ue5.8'
const stage=document.querySelector('main'), status=document.querySelector('output'), play=document.querySelector('button')
let ps
async function start(){
  let data
  try {data=await (await fetch('/api/status')).json()} catch {}
  if(!data?.streamers){
    status.textContent=data?.ready?'原生编辑器已启动，正在连接画面…':'正在启动 Unreal Editor 5.8…'
    setTimeout(start,1500)
    return
  }
  status.textContent='正在连接 Niagara 编辑器…'
  const conf=new Config({useUrlParams:false,initialSettings:{ss:'ws://'+location.host+'/',AutoConnect:true,AutoPlayVideo:true,StartVideoMuted:true,HoveringMouse:true,MatchViewportRes:false,SuppressBrowserKeys:true,MaxReconnectAttempts:8}})
  ps=new PixelStreaming(conf,{videoElementParent:stage})
  ps.addEventListener('playStreamRejected',()=>{play.hidden=false})
  ps.addEventListener('videoInitialized',()=>{status.hidden=true})
  stage.addEventListener('playing',()=>{status.hidden=play.hidden=true},true)
  play.onclick=()=>{ps.play();play.hidden=true}
  let check
  ps.addEventListener('webRtcDisconnected',()=>{
    status.hidden=false
    status.textContent='等待 UE 重新连接。若已退出编辑器，请再次运行 Open-Niagara.cmd。'
    clearInterval(check)
    check=setInterval(async()=>{
      if(status.hidden){clearInterval(check);return}
      try{
        const current=await (await fetch('/api/status')).json()
        if(current.streamers&&current.ready){clearInterval(check);location.reload()}
      }catch{}
    },4800)
  })
}
start().catch(e=>{status.textContent=e.message})
window.addEventListener('pagehide',()=>ps?.disconnect())

