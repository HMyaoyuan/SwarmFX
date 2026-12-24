import {cmd,icon,esc,$,$$} from './ui.js'
import {clamp} from './math.js'
import {poseAt,identityPose} from './movie.js'
import profile from './workspace-profile.json' with {type:'json'}
const button=(k,i,n,v='',selected=false)=>cmd('pa:'+k,i,n,v,selected?'sqOn':'')
const tabs=(items,active)=>`<div class="paTabs">${items.map(([k,i,n])=>button(k,i,n,esc(n),k===active)).join('')}</div>`
const header=(i,n)=>`<div class="dockTitle"><b>${icon(i,14)}${esc(n)}</b></div>`
const round=v=>+v.toFixed(3)
export function persona(api,host){
 const {ui,st,play,drag,apply,menu,toast}=api
 const {actor,stage,level,sample,field,properties,change,redraw,anim}=host
 let bone=0,last='',search='',left='tree',right='details',mesh='tree',speed=1,direction=1,playing=false,preview=null,filter=''
 const folded=new Set()
 const info=()=>stage()?.objects.get(actor()?.id)?.info
 const clip=()=>info()?.clips[actor()?.clip]
 const duration=()=>clip()?.duration||st.p.duration
 const rate=()=>clip()?.fps||st.p.sequence.fps
 const getBone=()=>info()?.bones[bone]
 const tracks=()=>level().movie?.bones.filter(b=>b.id===actor()?.id&&b.clip===actor()?.clip)||[]
 const keys=()=>tracks().find(t=>t.bone===getBone())?.keys||[]
 const pose=()=>preview||poseAt(keys(),ui.animTime)
 const clear=()=>{ui.previewPose=null;preview=null}
 function at(time,pause=true){
  clear();ui.animTime=clamp(time,0,duration())
  if(pause)playing=false
  paint()
 }
 function edit(transform){
  playing=false;preview=transform
  ui.previewPose={id:actor().id,bone:getBone(),clip:actor().clip,keys:[[ui.animTime,...transform]]}
  paint()
 }
 function save(remove=false){
  if(sample())throw Error('先将预览网格体添加到关卡，再保存骨骼关键帧')
  if(!getBone()||!clip())throw Error('请选择带动画的骨骼')
  const time=ui.animTime,transform=pose()
  clear();playing=false
  apply([{op:'boneKey',id:actor().id,bone:getBone(),clip:actor().clip,time,transform,remove}],remove?'删除骨骼关键帧':'向叠加图层轨道添加骨骼变换')
 }
 function tree(){
  const data=info()
  const rows=(data?.bones||[]).map((name,i)=>{
    let p=data.parents[i],depth=0,hidden=false
    while(p>=0&&depth<200){depth++;if(folded.has(p))hidden=true;p=data.parents[p]}
    return `<div class="paBone ${bone===i?'active':''}" style="padding-left:${depth*14+3}px" data-bone-name="${esc(name.toLowerCase())}" data-collapsed="${hidden}">${data.parents.includes(i)?button('fold:'+i,folded.has(i)?'chevron-right':'chevron-down','折叠或展开 '+name):'<i></i>'}${button('bone:'+i,'bone',name,esc(name))}</div>`
  }).join('')
  return `<label class="searchline">${icon('search',13)}<input id="paSearch" aria-label="搜索骨骼" placeholder="搜索骨骼" value="${esc(search)}"></label><div class="scroll paFill">${rows||'<p class="wdNote">没有可显示的骨骼</p>'}</div><div class="wdCount">${data?.bones.length||0} 根骨骼</div>`
 }
 function details(){
  const a=actor(),d=info(),boneName=getBone()
  if(right==='scene')return `<div class="stageStrip">预览场景设置</div>${field(a,'skeleton')+field(a,'wireframe')+button('resetView','focus','重置视图','重置视图')}`
  if(right==='asset')return a.kind==='cache'?properties(a):api.details.render(a,'SkeletalMesh',{id:a.id})+properties(a)
  if(!boneName)return '<div class="wdNote">选择一根骨骼查看变换。</div>'
  return `<div class="wdSelected">${icon('bone',15)}${esc(boneName)}</div><div class="stageStrip">骨骼变换　·　局部叠加</div>${['位置','旋转','缩放'].map((n,i)=>`<div class="wdVector"><span>${n}</span>${['X','Y','Z'].map((axis,j)=>`<label><input type="number" step="any" data-pose="${i*3+j}" aria-label="骨骼${n} ${axis}" value="${round(pose()[i*3+j])}"></label>`).join('')}${button('reset:'+i,'rotate-ccw','重置'+n)}</div>`).join('')}<div class="paActions">${sample()?cmd('wdPlaceSample','plus','添加到当前关卡','添加到当前关卡'):button('key','diamond-plus','添加骨骼变换关键帧 S','设置关键帧')+button('delete','trash-2','移除当前关键帧')}</div><div class="stageStrip">骨骼</div><div class="wdNote">父骨骼　　 ${esc(d.bones[d.parents[bone]]||'—')}<br>索引　　　 ${bone}<br>关键帧　　 ${keys().length}</div>`
 }
 function browser(){
  const d=info()
  return header('folder-open','资产浏览器')+`<label class="searchline">${icon('search',13)}<input id="paFilter" placeholder="搜索资产" aria-label="搜索动画资产" value="${esc(filter)}"></label><div class="scroll paFill">${(d?.clips||[]).map((c,i)=>button('clip:'+i,'activity',c.name,`<span>${esc(c.name)}</span><small>${round(c.duration)} s</small>`,actor().clip===i)).join('')||'<div class="wdNote">无动画序列</div>'}${level().actors.filter(a=>['rig','model','cache'].includes(a.kind)).map(a=>cmd('pa:open:'+a.id,'box',a.name,esc(a.name))).join('')}</div>`
 }
 function timeline(){
  const d=duration(),count=Math.round(d*rate()),tick=[1,2,5,10,20,30,60,100,200,500,1000].find(n=>n>=count/10)||1000
  const ruler=Array.from({length:Math.floor(count/tick)+1},(_,i)=>`<i style="left:${i*tick/Math.max(1,count)*100}%">${tick*i}</i>`).join('')
  const row=(title,html,cls='')=>`<div class="paRow ${cls}"><div>${title}</div><div class="paLane">${html}</div></div>`
  const ts=tracks()
  return header('activity',clip()?.name||actor().name)+`<div class="paMain"><div class="paRows scroll">${row('帧',ruler,'paRuler')}${row(icon('activity',13)+' 动画序列',`<div class="paClip">${esc(clip()?.name||actor().name)}</div>`)}${row(icon('chevron-down',13)+' 叠加图层轨道','','paParent')}${ts.map((t,i)=>row(button('track:'+i,'bone',t.bone,esc(t.bone)),t.keys.map((k,j)=>`<b class="paKey" style="left:${100*k[0]/d}%" data-pose-key="${i}:${j}" title="${esc(t.bone)} · ${round(k[0])} s"></b>`).join(''),t.bone===getBone()?'paSelected':'')).join('')}${row(icon('chevron-down',13)+' 源动画数据','','paParent')}${(clip()?.tracks||[]).map(t=>row(esc(t.name),t.times.filter((v,i)=>!(i%Math.ceil(t.times.length/600))).map(v=>`<i class="paSource" style="left:${100*v/d}%"></i>`).join(''))).join('')}</div><div class="paOverlay"><i></i></div></div><div class="paFoot">${button('start','skip-back','到开头')+button('prev','step-back','上一帧')+button('back','play','反向播放')+button('play','play','播放动画')+button('next','step-forward','下一帧')+button('end','skip-forward','到结尾')+button('loop','repeat','循环播放动画','',actor().loop)}<input type="number" id="paNow" aria-label="当前动画帧" min="0" max="${count}"><span id="paTime"></span><span class="grow"></span>${button('speed','gauge','播放速度',speed+'x ▾')}</div>`
 }
 function draw(){
  const a=actor(),d=info();if(!a)return
  const id=[a.id,a.clip,sample()].join('|')
  if(id!==last){last=id;bone=0;folded.clear();search='';clear();ui.animTime=0;playing=true;direction=1}
  const treeTabs=[['tree','bone','骨架树'],['asset','file','资产细节']],rightTabs=[['details','pen-line','细节'],['scene','sun','预览场景设置']]
  const side=$('#wdPersona'),inspect=$('#wdInspector'),time=$('#wdMotion')
  if(anim()){
   side.innerHTML=tabs(treeTabs,left)+(left==='tree'?tree():`<div class="scroll paFill">${a.kind==='cache'?properties(a):api.details.render(a,'AnimSequence',{id:a.id})}</div>`)
   inspect.innerHTML=`<section>${tabs(rightTabs,right)}<div class="scroll paFill">${details()}</div></section><section class="paBrowser">${browser()}</section>`
   time.innerHTML=timeline()
  }else{
   const morphs=(d?.morphs||[]).map(({name,mesh,index},i)=>`<label class="wdField"><span>${esc(name)}</span><input data-morph="${i}" type="range" step=".01" min="-1" max="1" value="${mesh.morphTargetInfluences[index]}"></label>`).join('')
   side.innerHTML=header('wrench','工具')+`<div class="paTool">${cmd('wdImport','file-up','导入网格体','导入网格体')+cmd('wdBones','bone','显示骨架','骨架')+cmd('wdWire','box','线框','线框')+button('resetView','focus','聚焦网格体','聚焦')+cmd('workspace:animation','activity','打开动画编辑器','动画编辑器')}</div>`+browser()
   inspect.innerHTML=`<section>${tabs([treeTabs[0],['morph','sliders-horizontal','变形目标']],mesh)}${mesh==='tree'?tree():'<div class="scroll paFill">'+(morphs||'<div class="wdNote">网格体没有变形目标</div>')+'</div>'}</section><section>${tabs([treeTabs[1],...rightTabs],right)}<div class="scroll paFill">${details()}</div></section>`
   time.innerHTML=''
  }
  api.details.refresh()
  const searchBones=()=>{for(const r of $$('[data-bone-name]'))r.hidden=search?!r.dataset.boneName.includes(search.toLowerCase()):r.dataset.collapsed==='true'}
  if($('#paSearch')){$('#paSearch').oninput=e=>{search=e.target.value;searchBones()};searchBones()}
  const searchAssets=()=>{for(const r of $$('#desk [data-act^="pa:clip:"],#desk [data-act^="pa:open:"]'))r.hidden=!r.textContent.toLowerCase().includes(filter.toLowerCase())}
  if($('#paFilter')){$('#paFilter').oninput=e=>{filter=e.target.value;searchAssets()};searchAssets()}
  for(const el of $$('[data-pose]')){el.onfocus=()=>{playing=false};el.oninput=()=>{if(el.value===''||!Number.isFinite(+el.value))return;const v=pose().slice();v[+el.dataset.pose]=+el.value;edit(v)}}
  for(const el of $$('[data-morph]'))el.oninput=()=>{const m=d.morphs[el.dataset.morph];m.mesh.morphTargetInfluences[m.index]=+el.value}
  if($('#paNow')){
    $('#paNow').onfocus=()=>{playing=false}
    $('#paNow').onchange=e=>at(+e.target.value/rate())
  }
  time.onpointerdown=e=>{
   const lane=e.target.closest('.paLane');if(!lane||e.button!==0)return
   e.preventDefault()
   const r=lane.getBoundingClientRect(),read=ev=>clamp(Math.round((ev.clientX-r.left)/r.width*duration()*rate())/rate(),0,duration())
   const dot=e.target.closest('[data-pose-key]')
   if(!dot){at(read(e));drag(ev=>at(read(ev)));return}
   const [i,j]=dot.dataset.poseKey.split(':'),b=tracks()[i],key=b.keys[j]
   bone=d.bones.indexOf(b.bone);at(key[0])
   drag(ev=>{at(read(ev));dot.style.left=ui.animTime/duration()*100+'%'},()=>{
    if(ui.animTime!==key[0])apply([{op:'boneKey',id:a.id,bone:b.bone,clip:a.clip,from:key[0],time:ui.animTime,transform:key.slice(1)}],'移动骨骼关键帧')
    else draw()
   })
  }
  paint()
 }
 function action(k,x,anchor){
  switch(k){
   case 'bone':bone=+x;right='details';clear();break
   case 'track':bone=info().bones.indexOf(tracks()[x].bone);right='details';clear();break
   case 'fold':if(folded.has(+x))folded.delete(+x);else folded.add(+x);break
   case 'tree':case 'morph':if(anim())left=k;else mesh=k;break
   case 'asset':if(anim())left=k;else right=k;break
   case 'scene':case 'details':right=k;break
   case 'clip':change({clip:+x});return
   case 'open':api.run('wdSelect:'+x);return
   case 'prev':case 'next':at(ui.animTime+(k==='prev'?-1:1)/rate());return
   case 'start':case 'end':at(k==='start'?0:duration());return
   case 'play':case 'back':{const d=k==='play'?1:-1;playing=direction===d?!playing:true;direction=d;if(playing&&(ui.animTime>=duration()&&d===1||ui.animTime<=0&&d===-1))at(d===1?0:duration(),false);clear();return}
   case 'loop':change({loop:!actor().loop});return
   case 'speed':menu(profile.speeds.map(n=>['pa:mult:'+n,n===speed?'check':'',n+'x']),anchor);return
   case 'mult':speed=+x;break
   case 'key':save();return
   case 'delete':if(!keys().some(k=>Math.abs(k[0]-ui.animTime)<1e-6))throw Error('当前时间没有关键帧');save(true);return
   case 'reset':{const v=pose().slice();v.splice(+x*3,3,...identityPose.slice(+x*3,+x*3+3));edit(v);return}
   case 'resetView':stage()?.home();return
  }
  draw()
 }
 function paint(){
  const time=$('#wdMotion');if(!time)return
  const t=ui.animTime||0
  time.style.setProperty('--pos',t/duration()*100+'%')
  if($('#paNow')&&document.activeElement!==$('#paNow'))$('#paNow').value=Math.round(t*rate())
  if($('#paTime'))$('#paTime').textContent=round(t)+' / '+round(duration())+' s'
  const b=$('#wdMotion [data-act="pa:play"]')
  if(b&&b.dataset.play!==String(playing)){b.dataset.play=String(playing);b.innerHTML=icon(playing?'pause':'play')}
  const v=pose()
  for(const el of $$('[data-pose]'))if(document.activeElement!==el)el.value=round(v[+el.dataset.pose])
 }
 function advance(dt){
  if(!playing)return
  const d=duration();let t=(ui.animTime||0)+dt*speed*direction*(actor().rate??1)
  if(t>d||t<0){if(actor().loop)t=((t%d)+d)%d;else{playing=false;t=clamp(t,0,d)}}
  ui.animTime=t
 }
 function keyboard(e){
  if(e.ctrlKey||e.metaKey||e.altKey)return false
  const k=({s:'key',arrowleft:'prev',arrowright:'next',' ':'play',home:'start',end:'end',delete:'delete'})[e.key.toLowerCase()]
  if(!k)return false
  if(!e.repeat||['prev','next'].includes(k))action(k)
  return true
 }
 return {draw,paint,advance,action,keyboard,playback(opts){
   if(Number.isFinite(opts.time))at(opts.time)
   if(Number.isFinite(opts.speed)){speed=clamp(Math.abs(opts.speed),.1,10);direction=opts.speed<0?-1:1}
   if(typeof opts.playing==='boolean')playing=opts.playing
   draw();return {time:ui.animTime,playing,speed:speed*direction,duration:duration()}
  },enter(){left=anim()?'asset':'tree';right=anim()?'details':'asset';last='';clear()},exit(){clear();ui.animTime=null},info:()=>({clip:clip()?.name,bone:getBone(),time:ui.animTime,duration:duration(),speed,playing,pose:pose()})}
}
