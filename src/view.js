import {withoutLayer} from './layer-review.js'
import {loadAppearance,courtyard} from './environment.js'
import {evaluateScene,frameAge} from './pipeline.js'
import {paintWorld} from './world.js'
import {camera,scaleFor,createGPU} from './gpu.js'
import {createCPU} from './cpu.js'
import {clamp} from './math.js'
import {$,icon} from './ui.js'
export function viewport(api){
  const {st,ui,drag,toast}=api
  let canvas=$('#preview'),ctx,gpu=null,cpu=null,backend='初始化',last=0,avg=0,frames=0,fps=0,moment=0,lastStats=0,oldInfo={},busy=0,reason='',record=null,dirty=true
  let capture=null,composite=false
  const world=$('#world'),grid=$('#grid'),axis=$('#axis')
  function label(){
    $('#engine').className=cpu?'cpu':''
    $('#engine').innerHTML='<i class="statusDot"></i>'+backend
    $('#engine').title=reason||'GPU 计算与渲染'
  }
  function resetCanvas(){
    const c=canvas.cloneNode(false);canvas.replaceWith(c);canvas=c
  }
  function fallback(err){
    if(cpu)return
    reason=String(err?.message||err);gpu?.dispose();gpu=null
    resetCanvas();ctx=canvas.getContext('2d',{alpha:false});cpu=createCPU()
    backend='CPU 兼容模式';label();dirty=true
    if(reason&&!reason.includes('WebGPU 不可用'))console.warn('[Flux]',reason)
  }
  async function init(){
    label()
    loadAppearance(()=>{lastAux='';dirty=true;document.dispatchEvent(new Event('swarmfx-environment-ready'))})
    try{
      const gpuApi=navigator.gpu
      if(!gpuApi)throw Error('WebGPU 不可用，请使用支持 WebGPU 的浏览器与安全上下文')
      const adapter=await gpuApi.requestAdapter({powerPreference:'high-performance'})
      if(!adapter)throw Error('未找到 WebGPU 适配器')
      const device=await adapter.requestDevice(),format=gpuApi.getPreferredCanvasFormat()
      gpu=await createGPU(device,format)
      ctx=canvas.getContext('webgpu')
      ctx.configure({device,format,alphaMode:'opaque',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC})
      device.lost.then(info=>fallback(info.message||'设备连接中断'))
      device.addEventListener('uncapturederror',ev=>fallback(ev.error))
      backend='WebGPU';label()
    }catch(e){fallback(e)}
    requestAnimationFrame(frame)
  }
  const defaultCam=()=>({...camera(),pitch:.44,roll:0,zoom:.83})
  const cam=defaultCam()
  function drawAux(w,h,ratio,cam,p){
    const {yaw,pitch,roll}=cam,s0=Math.sin(yaw),s1=Math.sin(pitch),s2=Math.sin(roll),c0=Math.cos(yaw),c1=Math.cos(pitch),c2=Math.cos(roll)
    function xy(x,y,z){
      const a=x*c0-z*s0,b=x*s0+z*c0,q=y*c1+b*s1
      return [a*c2-q*s2,-a*s2-q*c2,b*c1-y*s1]
    }
    axis.innerHTML=[[1,0,0,'X','#f37c89'],[0,0,1,'Y','#69d8a0'],[0,1,0,'Z','#6da4ff']].map(([x,y,z,name,color])=>{
      const [a,b]=xy(x,y,z)
      return `<path d="M38 38l${a*24} ${b*24}" stroke="${color}" stroke-width="1.6"/><circle cx="${38+a*24}" cy="${38+b*24}" r="2.3" fill="${color}"/><text x="${38+a*34}" y="${42+b*34}" font-size="11" fill="${color}" text-anchor="middle" font-family="Consolas">${name}</text>`
    }).join('')+'<circle cx="38" cy="38" r="2.5" fill="#d5d6e2"/>'
    const project=(x,y,z)=>{const [a,b,d]=xy(x,y,z),s=scaleFor(w,h,cam)/Math.max(.43,1+(cam.perspective?.042:0)*d);return [w/2+cam.panX*ratio+a*s,h/2+cam.panY*ratio+b*s,d,s]}
    if(composite){
      const g=world.getContext('2d')
      const backdrop=p.scene.environment==='editor'&&courtyard(g,w,h,cam,p.scene)
      paintWorld(g,w,h,p.scene,project,p.emitters,p.background,backdrop)
    }
    world.hidden=!composite;canvas.style.mixBlendMode=composite?'screen':'normal'
    const g=grid.getContext('2d');g.clearRect(0,0,w,h)
    if(!ui.grid)return
    const pos=(x,z)=>{const [a,b,depth]=xy(x,p.scene.ground,z),scale=scaleFor(w,h,cam)/Math.max(.43,1+(cam.perspective?.042:0)*depth)
      return [w/2+cam.panX*ratio+a*scale,h/2+cam.panY*ratio+b*scale]}
    g.lineWidth=Math.max(.7,ratio*.65)
    for(let i=-14;i<=14;i++){
      g.strokeStyle=i?'#8998bf2b':'#abade861';g.beginPath()
      g.moveTo(...pos(i/2,-7));g.lineTo(...pos(i/2,7));g.moveTo(...pos(-7,i/2));g.lineTo(...pos(7,i/2));g.stroke()
    }
  }
  let lastAux='',lastView='',audition
  function previewProject(){
    if(!ui.bypass){audition=null;return st.p}
    if(audition?.owner!==st.p||audition.rev!==st.rev||audition.target!==ui.bypass){
      try{audition={owner:st.p,rev:st.rev,target:ui.bypass,p:withoutLayer(st.p,ui.bypass)}}
      catch{ui.bypass=null;audition=null;return st.p}
    }
    return audition.p
  }
  function draw(dt=0,force=false){
    if(!gpu&&!cpu)return
    const ratio=Math.min(devicePixelRatio||1,cpu?1.25:2),w=Math.max(1,Math.round(canvas.clientWidth*ratio)),h=Math.max(1,Math.round(canvas.clientHeight*ratio))
    if(canvas.width!==w||canvas.height!==h){canvas.width=grid.width=world.width=w;canvas.height=grid.height=world.height=h;dirty=true}
    const viewKey=JSON.stringify([cam,w,h,ui.grid,st.rev,ui.time,ui.solo,ui.bypass])
    if(!dirty&&!force&&!dt&&lastView===viewKey)return
    lastView=viewKey
    const age=frameAge(ui,st.p,ui._elapsed||0)
    ui._elapsed=0
    const {project:p,cam:current}=evaluateScene(previewProject(),ui.time,dt,cam,age,performance.now()/1000)
    api.live=p;api.liveCam=current
    composite=p.scene.environment!=='space'||p.scene.bounds||p.scene.objects.length>0||p.scene.brightness!==1
    const aux=JSON.stringify([current,w,h,ui.grid,p.scene,st.rev,p.scene.bounds?p.emitters.map(e=>[e.x,e.y,e.z,e.radius]):null])
    if(lastAux!==aux){drawAux(w,h,ratio,current,p);lastAux=aux;dirty=true}
    if(!dirty&&!force&&!dt)return
    if(composite)p.background='#000000'
    const a=performance.now(),args=[p,ui.time,current,w,h,ratio,dt,st.rev,ui.solo]
    oldInfo=gpu?gpu.draw(ctx.getCurrentTexture().createView(),...args):cpu.draw(ctx,...args)
    if(capture)paintCapture(capture)
    avg=avg*.94+(performance.now()-a)*.06;dirty=false
    if(gpu&&busy<3){busy++;gpu.device.queue.onSubmittedWorkDone().finally(()=>busy--)}
  }
  function frame(ms){
    requestAnimationFrame(frame)
    if(gpu&&busy>1)return
    const delta=last?Math.min(.08,(ms-last)/1000):0;last=ms
    if(ui.orbit)cam.yaw+=delta*.25
    api.desk?.animate?.(delta)
    const linked=api.desk?.followTime?.()
    let dt=ui.playing?delta*ui.speed:0
    if(dt){
      if(!linked&&!api.desk?.advance?.(dt)){
      ui.time+=dt
      if(ui.time>=st.p.duration){
        if(st.p.loop)ui.time%=st.p.duration
        else{ui.time=st.p.duration-.0001;ui.playing=false;api.controls()}
      }
      }
      api.timeDisplay()
    }
    ui._elapsed=delta
    try{draw(st.p.sequence.mode==='tick'?delta:dt)}catch(e){
      if(gpu)fallback(e)
      else{ui.playing=false;if(reason!==e.message){toast(e.message);reason=e.message}}
    }
    frames++
    if(ms-moment>=600){fps=Math.round(frames*1000/(ms-moment));frames=0;moment=ms}
    if(ms-lastStats>300){
      const num=(oldInfo.count||0).toLocaleString('en-US')
      $('#stats').innerHTML=`<span>${icon('activity',14)} ${ui.playing||ui.orbit?fps:'—'} FPS</span><span>${icon('sparkles',14)} ${num} 槽位${oldInfo.clipped?' · 限流':''}</span>`
      api.workbench?.liveUpdate();api.desk?.tick();lastStats=ms
    }
  }
  function paintCapture(c){
    const g=c.getContext('2d')
    g.globalCompositeOperation='source-over'
    if(composite){g.drawImage(world,0,0,c.width,c.height);g.globalCompositeOperation='screen'}
    g.drawImage(canvas,0,0,c.width,c.height);g.globalCompositeOperation='source-over'
  }
  function snapshot(width=0){
    draw(0,true)
    const c=document.createElement('canvas')
    c.width=width||canvas.width;c.height=Math.round(canvas.height*c.width/canvas.width)
    paintCapture(c)
    return c
  }
  function recordVideo(){
    if(record){if(record.state==='recording')record.stop();return}
    if(!window.MediaRecorder||!canvas.captureStream)throw Error('此浏览器不支持直接录制')
    capture=snapshot()
    const stream=capture.captureStream(60),chunks=[]
    record=new MediaRecorder(stream,{videoBitsPerSecond:10000000})
    const status=$('#recording');status.hidden=false;status.textContent='● 录制中 · 点击结束'
    status.onclick=()=>{if(record?.state==='recording')record.stop()}
    const timeout=setTimeout(()=>{if(record?.state==='recording')record.stop()},st.p.duration/ui.speed*1000)
    record.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)}
    record.onstop=()=>{
      clearTimeout(timeout);const type=record.mimeType
      stream.getTracks().forEach(t=>t.stop());record=null;capture=null;status.hidden=true
      if(chunks.length)api.download(st.p.name+(type.includes('mp4')?'.mp4':'.webm'),new Blob(chunks,{type}))
    }
    ui.time=0;ui.playing=true;api.controls();record.start()
  }
  const vp=$('#viewport')
  vp.addEventListener('contextmenu',ev=>ev.preventDefault())
  vp.addEventListener('pointerdown',ev=>{
    if(ev.target!==canvas)return
    const start={...cam}
    if(innerWidth<=840&&!document.body.classList.contains('maximized'))api.mobile('viewport')
    drag(e=>{
      const dx=e.clientX-ev.clientX,dy=e.clientY-ev.clientY
      if(ev.button===2||ev.shiftKey||ev.button===1){cam.panX=start.panX+dx;cam.panY=start.panY+dy}
      else {cam.yaw=start.yaw+dx*.007;cam.pitch=clamp(start.pitch+dy*.007,-1.56,1.56)}
    })
  })
  vp.addEventListener('wheel',ev=>{ev.preventDefault();cam.zoom=clamp(cam.zoom*Math.exp(-ev.deltaY*.001),.15,8)},{passive:false})
  vp.addEventListener('dblclick',ev=>{if(ev.target===canvas)Object.assign(cam,defaultCam())})
  return {cam,init,engine:()=>gpu||cpu,async inspect({id=st.selected,index=0}={}){
      if(!gpu&&!cpu)throw Error('渲染器尚未初始化')
      if(dirty)draw(0,true)
      const time=ui.time,revision=st.rev
      return {time,revision,backend,...await (gpu||cpu).inspect(id,index)}
    },reset:()=>Object.assign(cam,defaultCam()),snapshot,recordVideo,
    info:()=>({...oldInfo,backend,reason,fps,cpuSubmissionMs:+avg.toFixed(3),time:ui.time,playing:ui.playing,cam:{...cam}}),
    invalidate(){dirty=true},draw}
}
