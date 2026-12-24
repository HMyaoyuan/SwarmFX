import {cmd,icon,esc,$,$$} from './ui.js'
import {clone,clamp} from './math.js'
import {animatable,transforms,frameLevel} from './authoring.js'
import profile from './workspace-profile.json' with {type:'json'}
const settings=profile.sequencer
const modes={smart:'智能自动',auto:'自动',user:'用户',break:'断开',linear:'线性',step:'恒定'}
const aliases={Space:'SpaceBar',ArrowUp:'Up',ArrowDown:'Down',ArrowRight:'Right',ArrowLeft:'Left',BracketLeft:'LeftBracket',BracketRight:'RightBracket',Equal:'Equals',Minus:'Hyphen'}
const chord=e=>(e.ctrlKey||e.metaKey?'Control+':'')+(e.shiftKey?'Shift+':'')+(e.altKey?'Alt+':'')+(aliases[e.code]||['Zero','One','Two','Three','Four','Five'][e.code.replace('Digit','')]||e.code.replace(/^Key/,''))
const eq=(a,b)=>Math.abs(a-b)<1e-6
const number=(name,key,v,step='any')=>`<input aria-label="${name}" data-seq-field="${key}" type="number" step="${step}" value="${+v.toFixed(5)}">`
const bt=(action,i,title,txt='',on=false)=>cmd('sq:'+action,i,title,txt,on?'sqOn':'')
const plus=(k,title)=>bt(k,'plus',title)
export function levelSequence(api,host){
 const {st,ui,seek,play,apply,menu,drag,toast}=api
 const {level,actor,redraw,pick,stage,keyAction}=host
 let selected=null,filter='',curve=false,snap=true,seconds=false,speed=1,loop=true,width=settings.width,offset=0,span=0,cutLock=true,scroll=0,focused=false
 const folded=new Set(),thumbs=new Map()
 let showThumbs=settings.thumbnailsEnabled,captureRev=-1,captureTime=-1,lastLevel=''
 const [tw,th]=settings.thumbnailSize
 const capture=document.createElement('canvas');capture.width=tw;capture.height=th
 const context=capture.getContext('2d')
 function thumbStrip(i,start,end,w){
  if(!showThumbs)return ''
  const tiles=Math.max(1,Math.min(48,Math.ceil((end-start)/w*($('#wdLower').clientWidth-width)/tw)))
  return '<span class="sqThumbs">'+Array.from({length:tiles},(_,j)=>{
   const key=i+'-'+tiles+'-'+j,url=thumbs.get(key)
   return '<span data-shot="'+key+'"'+(url?' style="background-image:url('+url+')"':'')+'></span>'
  }).join('')+'</span>'
 }
 function recordFrame(source){
  if(!showThumbs||!stage()?.manual.cameraCuts||captureTime===ui.time||!context)return
  const cuts=movie().cuts,i=cuts.findLastIndex(c=>c.time<=ui.time)
  if(i<0)return
  const slots=$$('#sq [data-sq-target="cut:'+i+'"] [data-shot]')
  if(!slots.length)return
  const part=(ui.time-cuts[i].time)/((cuts[i+1]?.time??duration())-cuts[i].time)
  const slot=slots[Math.min(slots.length-1,Math.floor(part*slots.length))],key=slot?.dataset.shot
  if(!key||thumbs.has(key))return
  const canvas=source||$('#wdCanvas');if(!canvas?.width||!canvas.clientWidth)return
  captureTime=ui.time
  const scale=Math.max(tw/canvas.width,th/canvas.height)
  try{
   context.drawImage(canvas,(tw-canvas.width*scale)/2,(th-canvas.height*scale)/2,canvas.width*scale,canvas.height*scale)
   const url=capture.toDataURL('image/jpeg',.8);slot.style.backgroundImage='url('+url+')';thumbs.set(key,url)
   if(thumbs.size>256)thumbs.delete(thumbs.keys().next().value)
  }catch{showThumbs=false}
 }
 const fps=()=>st.p.sequence.fps,duration=()=>st.p.duration,movie=()=>level().movie||{cuts:[],clips:[],marks:[]}
 const range=()=>{const [a,b]=movie().range||[0,duration()];return a<duration()?[a,Math.min(duration(),b)]:[0,duration()]}
 const form=t=>seconds?t.toFixed(2):String(Math.round(t*fps())).padStart(settings.pad,'0')
 const quant=t=>clamp(snap?Math.round(t*fps())/fps():t,0,duration())
 const percent=t=>(t-offset)/(span||duration())*100
 const find=id=>level().actors.find(a=>a.id===id)
 const current=()=>level().tracks.find(t=>t.id===selected?.id&&t.prop===selected.prop)
 const activeKey=()=>current()?.keys.find(k=>eq(k[0],selected.time))
 const activeClip=()=>movie().clips.find(c=>c.id===selected?.id&&eq(c.start,selected.time)&&selected.kind==='clip')
 const update=(t,keys,msg)=>apply([{op:'levelTrack',...t,keys,remove:!keys.length}],msg)
 const setTime=t=>{seek(clamp(t,0,duration()));paint()}
 const view=()=>{offset=0;span=0;redraw()}
 const zoom=(factor,focus=ui.time)=>{
  const old=span||duration()
  span=clamp(old*factor,Math.min(duration(),4/fps()),duration())
  offset=clamp(focus-(focus-offset)*span/old,0,duration()-span);redraw()
 }
 const setRange=(a,b)=>{if(a>=b)throw Error('播放结束帧应大于开始帧');apply([{op:'playbackRange',start:a,end:b}],'设定播放范围')}
 const times=()=>[...new Set([...level().tracks.flatMap(t=>t.keys.map(k=>k[0])),...movie().cuts.map(c=>c.time),...movie().clips.flatMap(c=>[c.start,c.end])])].sort((a,b)=>a-b)
 const step=(dir,ts=times())=>setTime(dir<0?ts.findLast(v=>v<ui.time-.0001)??range()[0]:ts.find(v=>v>ui.time+.0001)??range()[1])
 function key(props,id=actor()?.id){
  const a=frameLevel(level(),ui.time).actors.find(a=>a.id===id)
  if(!a)throw Error('请先选择一个 Actor')
  const list=props.filter(p=>typeof a[p]==='number').map(p=>keyAction(id,p,a[p]))
  if(!list.length)throw Error('所选对象没有此属性')
  selected={kind:'key',id,prop:list[0].prop,time:quant(ui.time)}
  folded.delete(id);apply(list,'添加关键帧')
 }
 function editKey(time,value,mode){
  const t=current(),k=activeKey();if(!k)return
  const newKey=k.slice()
  if(time!=null)newKey[0]=clamp(time,0,duration())
  if(value!=null)newKey[1]=value
  if(mode){newKey[4]=mode;newKey[2]=newKey[3]=['user','break'].includes(mode)?(k[3]??0):null}
  const keys=t.keys.filter(v=>v!==k&&!eq(v[0],newKey[0]))
  keys.push(newKey);keys.sort((a,b)=>a[0]-b[0]);selected.time=newKey[0]
  setTime(newKey[0]);update(t,keys,mode?'关键帧插值':'调整关键帧')
 }
 function remove(){
  if(!selected)return
  const s=selected,k=activeKey(),t=current(),c=activeClip();selected=null
  if(k)update(t,t.keys.filter(v=>v!==k),'删除关键帧')
  else if(c)apply([{op:'animationSection',...c,remove:true}],'移除动画片段')
  else if(s.kind==='cut'||s.kind==='mark')apply([{op:s.kind==='mark'?'markFrame':'cameraCut',time:s.time,remove:true}],'删除序列项目')
  else if(t)update(t,[],'删除轨道')
  else redraw()
 }
 function selectAt(kind,index,j){
  const t=level().tracks[index],c=kind==='clip'?movie().clips[index]:kind==='cut'?movie().cuts[index]:null
  selected=kind==='mark'?{kind,time:movie().marks[index]}:c?{kind,id:c.id,time:c.time??c.start}:{kind,id:t.id,prop:t.prop,time:t.keys[j]?.[0]}
  if(selected.time!=null)setTime(selected.time)
 }
 function controls(){
  const k=activeKey(),c=activeClip(),s=selected
  if(k)return `<span>帧</span>${number('关键帧位置','keyTime',k[0]*fps(),1)}<span>值</span>${number('关键帧值','value',k[1])}${bt('interp','chart-spline','关键帧插值',modes[k[4]||current().mode]||'平滑')}${['break','user'].includes(k[4])?number('到达切线','arrive',k[2]??0)+number('离开切线','leave',k[3]??0):''}`
  if(c)return `<span>入</span>${number('动画起始帧','start',c.start*fps(),1)}<span>出</span>${number('动画结束帧','end',c.end*fps(),1)}<span>速率</span>${number('片段播放速率','rate',c.rate)}<span>偏移</span>${number('片段偏移秒','offset',c.offset)}${bt('reverse','flip-horizontal-2','反向播放片段','',c.reverse)}`
  if(s?.kind==='cut')return bt('camera','camera','切换所选镜头的摄影机',esc(find(s.id)?.name))
  return ''
 }
 function draw(){
  const l=level(),m=movie(),[start,end]=range(),rows=[],a=actor()
  if(l.id!==lastLevel){selected=null;scroll=offset=span=0;lastLevel=l.id;filter='';folded.clear()}
  if(st.rev!==captureRev){thumbs.clear();captureRev=st.rev;captureTime=-1}
  if(span>duration()){span=0;offset=0}
  const w=span||duration(),tick=[1,2,5,10,15,20,30,50,60,100,120,200,300,500,1000].find(n=>n>=w*fps()/Math.max(3,(($('#wdLower').clientWidth-width)||750)/72))||1000
  const lane=(inner,extra='')=>`<div class="sqLane ${extra}">${inner}</div>`
  const row=(head,body,cls='',name='')=>`<div class="sqRow ${cls}" data-sq-filter="${esc(name.toLowerCase())}"><div class="sqHead">${head}</div>${lane(body)}</div>`
  const ticks=[]
  for(let i=Math.ceil(offset*fps()/tick)*tick;i<=(offset+w)*fps()+.001;i+=tick)ticks.push(`<span class="sqTick" style="left:${percent(i/fps())}%">${form(i/fps())}</span>`)
  const rect=(kind,i,start,end,name,on)=>`<div class="sqSegment ${kind} ${on?'chosen':''}" data-sq-target="${kind}:${i}" style="left:${percent(start)}%;width:${(end-start)/w*100}%" title="${esc(name)}">${kind==='cut'?thumbStrip(i,start,end,w):''}<i data-edge="left"></i><span class="sqClipName">${icon(kind==='cut'?'camera':'activity',12)}${esc(name)}</span>${kind==='clip'?'<i data-edge="right"></i>':''}</div>`
  if(m.cuts.length)rows.push(row(`${icon('film',14)} 摄像机切换 <span class="grow"></span>${bt('thumbs','image','显示缩略图','',showThumbs)}${bt('lock','camera','锁定视口到摄像机切换','',cutLock)}${plus('newcut','在当前帧添加镜头')}`,m.cuts.map((c,i)=>rect('cut',i,c.time,m.cuts[i+1]?.time??duration(),find(c.id)?.name,selected?.kind==='cut'&&selected.time===c.time)).join(''),showThumbs?'sqCuts withThumbs':'sqCuts','摄像机切换 Camera Cuts'))
  if(l.actors.some(a=>a.kind==='fx'))rows.push(row(cmd('workspace:niagara','atom','打开 Niagara 系统',esc('NS_'+st.p.name)),`<div class="sqSegment sqLife" style="left:${percent(st.p.sequence.start)}%;width:${(st.p.sequence.end-st.p.sequence.start)/w*100}%">Niagara 生命周期</div>`,'','Niagara '+st.p.name))
  const ids=new Set([...m.clips.map(c=>c.id),...l.tracks.map(t=>t.id)])
  for(const id of ids){
   const obj=find(id),name=obj.name
   const tracks=l.tracks.filter(t=>t.id===id),all=Array.from(new Set(tracks.flatMap(t=>t.keys.map(k=>k[0]))))
   rows.push(row(bt('fold:'+id,folded.has(id)?'chevron-right':'chevron-down','展开或折叠 '+name)+cmd('sq:actor:'+id,obj.kind==='camera'?'camera':obj.kind==='rig'?'box':'layers',name,esc(name),'sqName')+'<span class="grow"></span>'+plus('add:'+id,'为 '+name+' 添加轨道'),all.map(t=>`<i class="sqSummary" style="left:${percent(t)}%"></i>`).join(''),'sqGroup '+(id===a?.id?'selected':''),name))
   if(folded.has(id))continue
   const clips=m.clips.map((c,i)=>c.id===id?rect('clip',i,c.start,c.end,stage()?.objects.get(id)?.info?.clips[c.clip]?.name||'Animation '+(c.clip+1),activeClip()===c):'').join('')
   if(clips)rows.push(row(`<span class="sqIndent"></span>${icon('activity',13)} 动画 <span class="grow"></span>${plus('clip:'+id,'添加动画片段')}`,clips,'',name+' 动画 animation'))
   for(const t of tracks){
    const ys=t.keys.map(k=>k[1]),lo=Math.min(...ys),hi=Math.max(...ys)
    const ypos=y=>hi===lo?25:44-(y-lo)/(hi-lo)*38
    const i=l.tracks.indexOf(t),pts=t.keys.map((k,j)=>`<i class="sqPoint ${k[4]||t.mode} ${k===activeKey()?'chosen':''}" data-sq-target="key:${i}:${j}" style="left:${percent(k[0])}%;top:${curve?ypos(k[1])*2:50}%" title="${form(k[0])} · ${k[1]}"></i>`).join('')
    let line=''
    if(curve){
     const points=[]
     for(let j=0;j<=100;j++){const y=frameLevel({tracks:[t],actors:[obj]},offset+w*j/100).actors[0][t.prop];points.push(j+','+ypos(y))}
     line=`<svg viewBox="0 0 100 50" preserveAspectRatio="none"><polyline points="${points.join(' ')}"/></svg>`
    }
    rows.push(row(`<span class="sqIndent"></span>${bt('track:'+i,'',animatable[t.prop],animatable[t.prop])}<span class="grow"></span>${bt('prev:'+i,'chevron-left','上一关键帧')+bt('key:'+i,'diamond','为 '+animatable[t.prop]+' 打键')+bt('next:'+i,'chevron-right','下一关键帧')}`,line+pts,(t===current()?'selected ':'')+(curve?'sqCurve':''),name+' '+animatable[t.prop]))
   }
  }
  const marks=m.marks.map((t,i)=>`<b class="sqMark" data-sq-target="mark:${i}" style="left:${percent(t)}%" title="标记帧 ${form(t)}"></b>`).join('')
  return `<section id="sq" style="--shot-height:${th}px;--head:${width}px;--major:${tick/fps()/w*100}%;--origin:${percent(0)}%;--begin:${percent(start)}%;--end:${percent(end)}%">
  <div class="sqBar">${icon('film',16)}<strong>Sequencer</strong>${bt('add','plus','添加轨道','添加','yes')}${bt('newcut','camera','添加摄像机切换')+bt('auto','key-round','自动打键，仅对已含关键帧的轨道生效','',host.autoKey())+bt('snap','magnet','吸附到帧','',snap)+bt('curve','chart-spline','显示通道曲线','',curve)+bt('mark','flag','切换标记帧 Shift+M')+bt('fps','','显示速率',fps()+' fps ▾')}<span class="grow"></span><div id="sqProps">${controls()}</div>${selected?bt('delete','trash-2','移除选中项目'):''}${cmd('wdDrawer:none','x','关闭 Sequencer')}</div>
  <div class="sqRow sqRuler"><div class="sqHead">${icon('search',13)}<input id="sqSearch" aria-label="搜索轨道" placeholder="搜索" value="${esc(filter)}"></div>${lane(ticks.join('')+marks+'<b class="sqScrub"></b>')}</div>
  <div class="sqRows scroll">${rows.join('')||'<div class="wdNote">选择关卡中的 Actor，按 S 为变换打键，或从“添加”选择轨道。</div>'}</div>
  <div class="sqOverlay"><div></div><i></i></div><div class="sqSplit"></div>
  <div class="sqFoot">${bt('home','skip-back','跳到开始帧')+bt('previous','step-back','上一帧')+bt('back','play','倒放')+bt('play',ui.playing?'pause':'play','播放或暂停')+bt('next','step-forward','下一帧')+bt('end','skip-forward','跳到结束帧')+bt('loop','repeat','循环播放','',loop)}<input aria-label="当前序列时间" id="sqNow" value="${form(ui.time)}">${bt('format','','帧数或秒',seconds?'秒':'帧')}<span class="grow"></span>${number('播放起始帧','in',start*fps(),1)}<input id="sqRange" aria-label="平移可视范围" type="range" min="0" step=".001" max="${duration()-w}" value="${offset}">${number('播放结束帧','out',end*fps(),1)}${bt('fit','scan','重置视图范围 A')}</div></section>`
 }
 function paint(){
  const root=$('#sq');if(!root)return
  root.style.setProperty('--play',percent(ui.time)+'%')
  if(document.activeElement!==$('#sqNow'))$('#sqNow').value=form(ui.time)
  const button=$('#sq [data-act="sq:play"]')
  if(button.dataset.on!==String(ui.playing)){button.dataset.on=String(ui.playing);button.innerHTML=icon(ui.playing?'pause':'play')}
 }
 function lock(on,linkedLock=cutLock){
  const s=stage();if(!s)return
  s.manual.evaluateSequence=on
  const next=!!(on&&linkedLock&&movie().cuts.length)
  if(next!==s.manual.cameraCuts){s.manual.cameraCuts=next;if(!next)s.home();s.select(actor()?.id)}
 }
 function bind(){
  const root=$('#sq');if(!root)return
  const rows=$('#sq .sqRows');rows.scrollTop=scroll;rows.onscroll=()=>{scroll=rows.scrollTop}
  const search=()=>{for(const r of $$('#sq [data-sq-filter]'))r.hidden=!r.dataset.sqFilter.includes(filter.toLowerCase())}
  $('#sqSearch').oninput=e=>{filter=e.target.value;search()};search()
  $('#sqRange').onchange=e=>{offset=+e.target.value;redraw()}
  $('#sqNow').onfocus=()=>play(false)
  $('#sqNow').onchange=e=>{if(Number.isFinite(+e.target.value))setTime(+e.target.value/(seconds?1:fps()))}
  root.onchange=e=>{
   const n=e.target.dataset.seqField,v=+e.target.value;if(!n||!Number.isFinite(v))return
   try{
    const [a,b]=range(),c=activeClip()
    if(n==='in'||n==='out')setRange(n==='in'?v/fps():a,n==='out'?v/fps():b)
    else if(n==='keyTime'||n==='value')editKey(n==='keyTime'?v/fps():null,n==='value'?v:null)
    else if(['arrive','leave'].includes(n)){const t=current(),keys=clone(t.keys),k=keys[t.keys.indexOf(activeKey())];k[n==='arrive'?2:3]=v;if(k[4]==='user')k[2]=k[3]=v;update(t,keys,'设置关键帧切线')}
    else if(c){const next={...c,[n]:['start','end'].includes(n)?v/fps():v};selected.time=next.start;apply([{op:'animationSection',...next,from:c.start}],'调整动画片段')}
   }catch(err){toast(err.message);redraw()}
  }
  root.onwheel=e=>{if(!e.ctrlKey&&!e.altKey)return;e.preventDefault();const r=$('#sq .sqRuler .sqLane').getBoundingClientRect();zoom(e.deltaY>0?1.25:.8,offset+clamp((e.clientX-r.left)/r.width)*(span||duration()))}
  root.onpointerdown=e=>{
   focused=true
   if(e.button!==0)return
   if(e.target.closest('.sqSplit')){drag(e=>{width=clamp(e.clientX-root.getBoundingClientRect().left,145,root.clientWidth*.6);root.style.setProperty('--head',width+'px')});return}
   const lane=e.target.closest('.sqLane');if(!lane)return
   e.preventDefault()
   const r=lane.getBoundingClientRect(),read=ev=>quant(offset+(ev.clientX-r.left)/r.width*(span||duration())),el=e.target.closest('[data-sq-target]')
   if(!el){selected=null;setTime(read(e));drag(ev=>setTime(read(ev)),()=>redraw());return}
   const [kind,index,j]=el.dataset.sqTarget.split(':');selectAt(kind,index,j)
   const t=selected.time,c=activeClip(),edge=e.target.dataset.edge
   const values=current()?.keys.map(v=>v[1])||[],initialValue=activeKey()?.[1]
   const unit=curve&&kind==='key'?(Math.max(...values)-Math.min(...values)||Math.max(1,Math.abs(initialValue)))/(.76*r.height):0
   let moved=false,at=t,nextValue=initialValue
   drag(ev=>{
    if(!moved&&Math.hypot(ev.clientX-e.clientX,unit?ev.clientY-e.clientY:0)<3)return
    moved=true;at=quant((edge==='right'?c.end:t)+(ev.clientX-e.clientX)/r.width*(span||duration()))
    if(unit){nextValue=initialValue+(e.clientY-ev.clientY)*unit;el.style.top=clamp(ev.clientY-r.top,1,r.height-1)+'px';el.title=String(+nextValue.toFixed(4))}
    if(c&&!edge)at=Math.min(at,duration()-(c.end-c.start))
    if(edge==='right')el.style.width=(at-c.start)/(span||duration())*100+'%'
    else el.style.left=percent(at)+'%'
    setTime(at)
   },()=>{
     if(!moved){if(selected?.id)pick(selected.id);else redraw();return}
     if(kind==='key'){editKey(at,nextValue);return}
     if(c){
      const start=edge==='right'?t:at,end=edge==='left'?c.end:edge==='right'?at:at+c.end-t
      if(end<=start){redraw();return}
      selected.time=start;apply([{op:'animationSection',...c,start,end,from:t}],'移动动画片段')
     }else{selected.time=at;apply([{op:kind==='cut'?'cameraCut':'markFrame',time:at,id:selected.id,from:t}],'移动序列项目')}
   })
  }
  root.oncontextmenu=e=>{
   const el=e.target.closest('[data-sq-target]');if(!el)return
   e.preventDefault();selectAt(...el.dataset.sqTarget.split(':'))
   const rect=el.getBoundingClientRect();redraw()
   menu([...(activeKey()?interpolations():[]),['sq:delete','trash-2','删除']],{getBoundingClientRect:()=>rect})
  }
  paint()
 }
 const interpolations=()=>Object.entries(modes).map(([k,v],i)=>['sq:mode:'+k,activeKey()?.[4]===k?'check':'chart-spline',v+'    '+i])
 function action(k,x,anchor){
  focused=true
  const m=movie(),t=level().tracks[x],a=find(x)||actor(),at=quant(ui.time),[begin,end]=range()
  switch(k){
   case 'thumbs':showThumbs=!showThumbs;break
   case 'snap':snap=!snap;break
   case 'auto':host.toggleAuto();break
   case 'curve':curve=!curve;break
   case 'format':seconds=!seconds;break
   case 'loop':loop=!loop;break
   case 'fit':view();return
   case 'lock':cutLock=!cutLock;break
   case 'actor':selected=null;pick(x);return
   case 'fold':if(folded.has(x))folded.delete(x);else folded.add(x);break
   case 'track':selected={kind:'track',id:t.id,prop:t.prop};pick(t.id);return
   case 'fps':menu([24,25,30,48,50,60,120].map(n=>['sq:setfps:'+n,n===fps()?'check':'film',n+' fps']),anchor);return
   case 'setfps':apply([{op:'sequence',values:{fps:+x}}],'更改显示速率');return
   case 'prev':case 'next':if(t)step(k==='prev'?-1:1,t.keys.map(k=>k[0]));else setTime(ui.time+1/fps());return
   case 'previous':setTime(ui.time-1/fps());return
   case 'play':if(!ui.playing)speed=1;play(!ui.playing);return
   case 'back':speed=-1;if(ui.time<=begin)setTime(end-1/fps());play(true);return
   case 'home':setTime(begin);return
   case 'end':setTime(Math.max(begin,end-1/fps()));return
   case 'interp':menu(interpolations(),anchor);return
   case 'mode':editKey(null,null,x);return
   case 'delete':remove();return
   case 'mark':apply([{op:'markFrame',time:at,remove:m.marks.some(v=>eq(v,at))}],'切换标记帧');return
   case 'newcut':case 'camera':menu(['摄像机切换',...level().actors.filter(a=>a.kind==='camera').map(a=>['sq:cut:'+a.id,'camera',a.name]),'-',['sq:newcam','plus','创建摄像机并添加切换']],anchor);if(k==='newcut')selected=null;return
   case 'newcam':{
    let i=1;while(find('camera'+i))i++
    const id='camera'+i;cutLock=true;apply([{op:'actor',id,kind:'camera',values:{name:'CineCameraActor'+i,...stage()?.placeCamera()}},{op:'cameraCut',id,time:at}],'创建摄像机切换');return
   }
   case 'cut':{const time=selected?.kind==='cut'?selected.time:at;selected={kind:'cut',time,id:x};cutLock=true;apply([{op:'cameraCut',id:x,time}],'绑定摄像机');return}
   case 'add':menu([['sq:newcut','film','摄像机切换轨道'],['sq:mark','flag','标记帧'],...(a?['-',a.name,['sq:transform:'+a.id,'move','变换'],...(['model','rig'].includes(a.kind)?[['sq:clip:'+a.id,'activity','动画']]:[]),...Object.entries(animatable).filter(([p])=>typeof a[p]==='number').map(([p,n])=>['sq:property:'+a.id+'|'+p,'diamond',n])]:[])],anchor);return
   case 'transform':key(Object.keys(transforms),x);return
   case 'property':{const [id,p]=x.split('|');key([p],id);return}
   case 'key':key([t.prop],t.id);return
   case 'clip':{const list=stage()?.objects.get(x)?.info?.clips||[];if(!list.length)throw Error('该模型没有可用动画');menu(list.map((c,i)=>['sq:section:'+x+'|'+i,'activity',c.name]),anchor);return}
   case 'section':{
    const [id,i]=x.split('|'),c=stage().objects.get(id).info.clips[i]
    const end=Math.min(duration(),at+c.duration,m.clips.find(c=>c.id===id&&c.start>at)?.start??duration())
    apply([{op:'animationSection',id,start:at,end,clip:+i}],'添加动画片段');return
   }
   case 'reverse':{const c=activeClip();apply([{op:'animationSection',...c,reverse:!c.reverse}],'反向播放片段');return}
  }
  redraw()
 }
 function keyboard(e){
  const name=Object.keys(settings.keys).find(k=>settings.keys[k]===chord(e)),[a,b]=range(),t=quant(ui.time)
  if(e.key==='Delete'&&selected&&focused){remove();return true}
  if(!focused&&!['TogglePlay','TogglePlayViewport','AddTransformKey','AddTranslationKey','AddRotationKey','AddScaleKey','ToggleMarkAtPlayPositionWithoutDialog'].includes(name))return false
  const ops={TogglePlay:'play',TogglePlayViewport:'play',JumpToStart:'home',JumpToEnd:'end',StepForward:'next',StepBackward:'previous',ChangeTimeDisplayFormat:'format',ResetViewRange:'fit',ToggleMarkAtPlayPosition:'mark',ToggleMarkAtPlayPositionWithoutDialog:'mark'}
  if(ops[name])action(ops[name])
  else if(name==='Pause')play(false)
  else if(['ShuttleForward','ShuttleBackward','PlayForward'].includes(name)){
   const dir=name==='ShuttleBackward'?-1:1
   speed=dir*(name!=='PlayForward'&&ui.playing&&Math.sign(speed)===dir?Math.min(8,Math.abs(speed)*2):1)
   if(speed<0&&ui.time<=a)setTime(b-1/fps());play(true)
  }else if(name==='JumpForward'||name==='JumpBackward')setTime(ui.time+(name==='JumpForward'?1:-1)*settings.jump/fps())
  else if(name==='SetStartPlaybackRange')setRange(t,b)
  else if(name==='SetEndPlaybackRange')setRange(a,t)
  else if(name==='TranslateLeft'||name==='TranslateRight'){if(activeKey())editKey(activeKey()[0]+(name==='TranslateLeft'?-1:1)/fps())}
  else if(name?.startsWith('SetInterpolation'))editKey(null,null,Object.keys(modes)[+e.key])
  else if(name==='SetKey'&&current())key([current().prop],current().id)
  else if(['AddTransformKey','AddTranslationKey','AddRotationKey','AddScaleKey'].includes(name)){const n=['AddTranslationKey','AddRotationKey','AddScaleKey'].indexOf(name);key(n<0?Object.keys(transforms):Object.keys(transforms).slice(n*3,n*3+3))}
  else if(name==='StepToNextKey'||name==='StepToPreviousKey')step(name==='StepToNextKey'?1:-1,current()?.keys.map(k=>k[0]))
  else if(name==='StepToNextMark'||name==='StepToPreviousMark')step(name==='StepToNextMark'?1:-1,movie().marks)
  else if(name==='ZoomInViewRange'||name==='ZoomOutViewRange')zoom(name==='ZoomInViewRange'?.75:1.33)
  else if(name==='ZoomToFit'){const ts=current()?.keys.map(k=>k[0])||times();if(ts.length>1){offset=ts[0];span=ts.at(-1)-offset;redraw()}else view()}
  else if(name==='QuickTreeSearch')$('#sqSearch').focus()
  else if(name==='SelectNone'){selected=null;redraw()}
  else return false
  return true
 }
 function advance(dt){
  const [a,b]=range()
  let t=ui.time+dt*speed
  if(t<a||t>=b){
   if(loop)t=speed<0?b-1e-5:a
   else{t=speed<0?a:b-1e-5;play(false)}
  }
  ui.time=t;return true
 }
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#sq,#popup'))focused=false},true)
 return {draw,paint,recordFrame,bind,action,quant,keyboard,advance,lock,unlock(){cutLock=false;lock(true)},info:()=>({speed,snap,loop,range:range(),selected,cutLock})}
}
