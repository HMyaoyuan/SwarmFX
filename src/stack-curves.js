// NiagaraEditorWidgets / DetailCustomizations / NiagaraDataInterfaceCurveDetails.
// The stack owns a separate viewport per input. Only the overview command changes tabs.
import {$,$$,cmd,esc,icon,precision} from './ui.js'
import {clone,clamp,curveAt,rgbHex} from './math.js'
import {curveTemplates,keyModes,editKeyMode} from './curve-presets.js'
import {timeGrid,valueGrid,snapInput,snapOutput,bounds,adjacentKey,adjacentAxis,nextPoint,flipPoints,curveSettings as settings,slopeAt,toggleWeights} from './rich-curve.js'
import {richChannel} from './links.js'
import {getChannel,channelList} from './user-schema.js'
const colors=settings.colors
const toolInfo={
 ToggleInputSnapping:['snapTime','magnet','切换时间吸附'],ToggleOutputSnapping:['snapValue','between-horizontal-start','切换数值吸附'],
 FlipCurveHorizontal:['flipX','flip-horizontal-2','水平翻转曲线'],FlipCurveVertical:['flipY','flip-vertical-2','垂直翻转曲线']
}
const short=x=>Number(x.toFixed(6))
const thumb=c=>'<svg width="18" height="13" viewBox="0 0 18 13"><polyline stroke="currentColor" fill="none" stroke-width="1.7" points="'+Array.from({length:25},(_,i)=>short(1+i*16/24)+','+short(11-curveAt(c,i/24)*9)).join(' ')+'"/></svg>'
const templates=settings.templates.map(name=>[name,thumb(curveTemplates[name])])
function coords(el,s){
 const {left,top,width:w,height:h}=el.getBoundingClientRect(),[l,r,b,t]=s.view
 const dx=w/(r-l),dy=(h-8)/(t-b)
 const gx=timeGrid(l,r,w),gy=valueGrid(b,t)
 const x=t=>(t-l)*dx,y=v=>h-4-(v-b)*dy
 function inverse(e,snap=false){
   let a=l+(e.clientX-left)/dx,v=b+(top+h-4-e.clientY)/dy
   if(snap&&s.shared.snapTime)a=snapInput(a)
   if(snap&&s.shared.snapValue)v=snapOutput(v,gy)
   return [a,v]
 }
 return {w,h,l,r,b,t,dx,dy,x,y,gx,gy,inverse,left,top}
}
export function stackCurves(api){
 const {st,ui,apply,toast,drag,menu}=api,views=new Map(),shared={snapTime:settings.snapTime,snapValue:settings.snapValue}
 const id=pin=>st.selected+'|'+pin
 const redrawPanel=s=>s.pin.startsWith('leftUser|')?api.renderLeft():api.renderRight()
 const dataFor=k=>getChannel(st.p,st.e,k)
 const current=s=>dataFor(s.keys[s.axis])
 const extent=(s,axes)=>bounds((axes.length?axes.map(i=>s.keys[i]):s.keys).flatMap(k=>dataFor(k).points))
 const element=s=>$$('.diStack').find(el=>el.dataset.curvePin===s.pin)
 const fit=s=>s.view=extent(s,s.axes)
 const clear=pin=>views.delete(id(pin))
 const action=(pin,op,ic,label,body='',cls='')=>cmd('di:'+pin+':'+op,ic,label,body,cls)
 const templateButton=(pin,[name,svg])=>action(pin,'tmpl-'+name,'',name.replace(/([a-z])([A-Z])/g,'$1 $2'),svg,'diTemplate')
 function row(pin,keys,label){
   let s=views.get(id(pin))
   if(!s||s.keys.join()!==keys.join()){
     s={pin,keys,label,axis:0,axes:[],selected:[],height:settings.heights[+(keys.length===1)],shared,gradient:label==='Color'}
     fit(s);views.set(id(pin),s)
   }
   s.selected=s.selected.filter(i=>current(s).points[i])
   const button=(...args)=>action(pin,...args)
   const name=label==='Vector2D'?'Vector2Curve':label+'Curve'
   const title=({Float:'浮点曲线',Color:'颜色曲线',Vector:'向量曲线',Vector2D:'二维向量曲线',Vector4:'四维向量曲线'})[label]
   const changed=keys.some(k=>{const c=dataFor(k);return k.startsWith('User.')?c.points.length>0:c.type!=='linear'||JSON.stringify(c.points)!=='[[0,1],[1,0]]'})
   const head='<div class="niParam diHead"><div class="niRowTitle">'+button('collapse',s.fold?'chevron-right':'chevron-down','展开或折叠 '+name,'','pinArrow')+'<span title="'+name+'">'+name+'</span></div><div class="niValue">'+button('collapse','database',title,title,'niFunction')+'</div>'+button('import','chevron-down','选择曲线数据')+(changed?button('reset','rotate-ccw','重置曲线'):'')+'</div>'
   if(s.fold)return head
   const tools=settings.toolbar.map(k=>{const [op,ic,title]=toolInfo[k];return button(op,ic,title,'',(shared[op]?'blue ':'')+(op.startsWith('flip')?'diFlip':''))}).join('')
   const toggle=label==='Color'?button('curves','','曲线','曲线',s.gradient?'':'blue')+button('gradient','','渐变','渐变',s.gradient?'blue':''):''
   const toolbar='<div class="diTools">'+button('import','import','导入曲线数据',icon('chevron-down',11))+button('open','external-link','在曲线概览中显示')+'<i></i>'+tools+toggle+'<span class="diTemplates">模板 '+templates.map(a=>templateButton(pin,a)).join('')+'</span>'+button('more','menu','展开工具栏',icon('chevron-down',12),'diMore')+'</div>'
   const channels=keys.length===1?'':'<div class="diAxes">'+keys.map((k,i)=>button('axis-'+i,'','选择分量 '+(label==='Color'?'RGBA':'XYZW')[i],'<i style="background:'+colors[i]+'"></i>'+(label==='Color'?'RGBA':'XYZW')[i],s.axes.includes(i)?'picked':'')).join('')+'</div>'
   const nav=button('fit','move-diagonal','缩放以适合所有键')+(keys.length>1?button('up','chevron-up','选择上条曲线')+button('down','chevron-down','选择下条曲线'):'')+button('prev','arrow-left','选择上一个键')+button('next','arrow-right','选择下一个键')+button('add','circle-plus','向选中曲线添加键')+button('delete','trash-2','删除当前选中的键')
   const fields=['时间','数值'].map((label,i)=>'<input type="number" step="any" aria-label="键数据 '+label+'" data-di-field="'+i+'" title="'+label+'">').join('')
   const plot='<div class="diEditor" style="height:'+s.height+'px"><div class="diCenter">'+channels+'<div class="diPlot" tabindex="0" role="application" aria-label="原位编辑 '+esc(pin)+' 曲线"></div></div><div class="diKeyRow">'+nav+'<span>键数据</span>'+fields+'</div><div class="diResize" title="调整曲线编辑器高度"></div></div>'
   return head+'<section class="diStack" data-curve-pin="'+esc(pin)+'">'+toolbar+(s.gradient?'<div class="diGradient" tabindex="0"></div>':plot)+'</section>'
 }
 function draw(s){
   const host=element(s)
   if(!host)return
   if(s.gradient){if(host.querySelector('.diGradient'))drawGradient(s,host);return}
   const el=host.querySelector('.diPlot')
   if(!el?.clientWidth)return
   const {w,h,x,y,dx,dy,l,r,gx,gy}=coords(el,s)
   if(h<=8)return
   let svg='',labels='',handles=''
   host.querySelectorAll('.diAxes button').forEach((button,i)=>button.classList.toggle('picked',s.axes.includes(i)))
   for(const a of gx.minor)svg+='<path d="M'+x(a)+' 0V'+h+'" stroke="#353535"/>'
   for(const v of gy.minor)svg+='<path d="M0 '+y(v)+'H'+w+'" stroke="#353535"/>'
   for(const a of gx.lines){
     const X=x(a)
     svg+='<path d="M'+X+' 0V'+h+'" stroke="#555"/>'
     labels+='<text x="'+X+'" y="13" text-anchor="middle">'+a+'</text>'
   }
   for(const v of gy.lines){
     const Y=y(v)
     svg+='<path d="M0 '+Y+'H'+w+'" stroke="'+(v===0?'#888':'#515151')+'"/>'
     labels+='<text x="4" y="'+(Y-2)+'">'+v+'</text>'
   }
   svg+=labels
   for(const i of [...s.keys.map((_,i)=>i).filter(i=>i!==s.axis),s.axis]){
     const c={...dataFor(s.keys[i]),cycles:1,wrap:'clamp',reverse:false},p=c.points,active=i===s.axis
     const line=[]
     if(p.length)for(let a=0;a<=Math.ceil(w);a++)line.push(a+','+precision(clamp(y(curveAt(c,l+(r-l)*a/w)),-1e6,1e6)))
     svg+='<polyline points="'+line.join(' ')+'" fill="none" stroke="'+colors[i]+'" stroke-width="'+(active?2:1.2)+'" opacity="'+(active?1:.65)+'" data-axis="'+i+'"/>'
     p.forEach(([t,v],index)=>{
       const X=x(t),Y=y(v),pick=active&&s.selected.includes(index),mode=p[index][4]||c.type
       if(X< -10||X>w+10||Y< -10||Y>h+10)return
       if(pick)for(const side of [-1,1]){
         if(!p[index+side]||['linear','step'].includes(p[side<0?index-1:index][4]||c.type))continue
         const slope=slopeAt(p,index,side),weight=p[index][side<0?5:6]
         const delta=side*(weight==null?38/Math.hypot(dx,slope*dy):weight/Math.hypot(1,slope))
         const a=x(t+delta),b=y(v+slope*delta)
         handles+='<path d="M'+X+' '+Y+'L'+a+' '+b+'" stroke="#d6d6d6"/><circle cx="'+a+'" cy="'+b+'" r="4" fill="#ececec" stroke="#111" data-di-key="'+index+'" data-axis="'+i+'" data-side="'+side+'"/>'
       }
       const path=mode==='step'?'M-4 -4h8v8h-8z':mode==='linear'?'M0 -5L5 4H-5z':'M0 -5L5 0L0 5L-5 0Z'
       handles+='<g transform="translate('+X+' '+Y+')" data-di-key="'+index+'" data-axis="'+i+'"><title>时间  '+short(t)+'\n数值  '+short(v)+'</title><circle r="7" fill="transparent"/><path d="'+path+'" stroke="#111" fill="'+(pick?'white':colors[i])+'"/></g>'
     })
   }
   el.innerHTML='<svg width="100%" height="100%" viewBox="0 0 '+w+' '+h+'">'+svg+handles+'</svg>'
   host.querySelectorAll('[data-di-field]').forEach((f,j)=>{
     const vals=s.selected.map(i=>current(s).points[i]?.[j])
     f.disabled=!vals.length
     if(document.activeElement!==f)f.value=vals.length&&vals.every(v=>v===vals[0])?short(vals[0]):''
   })
 }
 function commit(s,points,label,zoom=false,selection=s.selected){
   const chosen=selection.map(i=>points[i]).filter(Boolean)
   points.sort((a,b)=>a[0]-b[0])
   if(points.some((p,i)=>i&&p[0]-points[i-1][0]<.00001))throw Error('关键帧时间重叠')
   const k=s.keys[s.axis]
   if(!richChannel(k)&&(points.length<2||points.some(p=>p[0]<0||p[0]>1)))throw Error('此通道为归一化曲线，需保留 0 到 1 范围内至少两个键')
   s.selected=chosen.map(q=>points.indexOf(q))
   apply([{op:'curve',key:k,value:{points}}],label)
   if(zoom)s.view=extent(s,[s.axis])
   draw(s);focus(s)
 }
 function focus(s){element(s)?.querySelector('.diPlot,.diGradient')?.focus({preventScroll:true})}
 function add(s,point,zoom){
   const points=clone(current(s).points)
   const i=points.findIndex(p=>Math.abs(p[0]-point[0])<.00001)
   if(i>=0){s.selected=[i];draw(s);return}
   points.push(point);commit(s,points,'添加关键帧',zoom,[points.length-1])
 }
 function navigate(s,dir){
   const result=adjacentKey(s.keys.map(k=>dataFor(k).points.length),s.axis,s.selected,dir,s.axes)
   if(!result)return
   s.axis=result[0];s.selected=[result[1]];s.view=extent(s,[s.axis]);draw(s)
 }
 function updateMode(s,mode){
   if(!s.selected.length)throw Error('请先选中关键帧')
   const points=clone(current(s).points)
   for(const i of s.selected){
     if(mode==='weight')toggleWeights(points,i)
     else editKeyMode(points,i,mode)
   }
   commit(s,points,'更改插值和切线')
 }
 function more(s,el,importing=false){
   const box=$('#popup')
   const b=(...args)=>action(s.pin,...args)
   const list=channelList(st.p,st.e).filter(k=>k!==s.keys[s.axis])
   const entries=importing?list.map(k=>b('copy-'+k,'chart-spline','复制 '+k,esc(k))).join(''):
    s.gradient?'':settings.toolbar.slice(2).map(k=>{const [op,ic,title]=toolInfo[k];return b(op,ic,title,title)}).join('')+'<hr><small>模板</small>'+templates.map(a=>templateButton(s.pin,a)).join('')
   box.innerHTML='<div class="diPopup"><label class="searchline">'+icon('search',14)+'<input aria-label="搜索曲线操作" placeholder="开始输入以搜索"></label>'+ (importing?'<small>复制曲线数据</small>':'')+entries+'</div>'
   box.hidden=false
   const r=el.getBoundingClientRect()
   box.style.left=clamp(r.right-box.offsetWidth,4,innerWidth-box.offsetWidth-4)+'px'
   box.style.top=clamp(r.bottom,4,innerHeight-box.offsetHeight-4)+'px'
   const q=box.querySelector('input')
   q.oninput=()=>{for(const c of box.querySelectorAll('button'))c.hidden=!c.title.toLowerCase().includes(q.value.trim().toLowerCase())}
   q.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();box.querySelector('button:not([hidden])')?.click()}}
   q.focus()
 }
 function handle(op,pin,k,anchor){
   if(op!=='di')return false
   const s=views.get(id(pin));if(!s)return false
   const c=current(s),key=s.keys[s.axis]
   if(k==='collapse'){s.fold=!s.fold;redrawPanel(s);return true}
   if(k==='open'){api.showChannel(key);return true}
   if(k==='more'||k==='import'){more(s,anchor,k==='import');return true}
   if(k==='snapTime'||k==='snapValue'){shared[k]=!shared[k];api.renderLeft();api.renderRight()}
   if(k==='fit')fit(s)
   if(k==='prev'||k==='next')navigate(s,k==='prev'?-1:1)
   if(k==='add')add(s,nextPoint(c.points,s.selected),true)
   if(k==='insert')add(s,s.insert,false)
   if(k==='delete'&&s.selected.length)commit(s,clone(c.points).filter((p,i)=>!s.selected.includes(i)),'删除关键帧',false,[])
   if(k.startsWith('mode-'))updateMode(s,k.slice(5))
   if(k==='flipX'||k==='flipY')commit(s,flipPoints(c.points,+(k==='flipY')),'翻转曲线',false,[])
   if(k==='reset'||k.startsWith('tmpl-')||k.startsWith('copy-')){
     const target=k==='reset'?s.keys:k.startsWith('tmpl-')&&s.keys.length>1?s.axes.map(i=>s.keys[i]):[key]
     if(!target.length)return true
     s.selected=[]
     const value=k==='reset'&&key.startsWith('User.')?{type:'linear',points:[]}:k.startsWith('copy-')?dataFor(k.slice(5)):curveTemplates[k==='reset'?'LinearRampDown':k.slice(5)]
     apply(target.map(key=>({op:'curve',key,value:{type:value.type,points:clone(value.points)}})),'替换曲线数据')
     fit(s)
   }
   if(k==='gradient'||k==='curves'){s.gradient=k==='gradient';redrawPanel(s)}
   if(k.startsWith('axis-')||k==='up'||k==='down'){
     s.axis=k.startsWith('axis-')?+k.slice(5):adjacentAxis(s.keys.length,s.axes,k==='up'?-1:1)
     s.axes=[s.axis];s.selected=[]
   }
   draw(s);focus(s)
   return true
 }
 function drawGradient(s,host){
   const g=host.querySelector('.diGradient')
   const data=s.keys.map(k=>dataFor(k)),stops=Array.from({length:65},(_,i)=>{
     const a=data.map(c=>clamp(curveAt(c,i/64)))
     return 'rgba('+a.slice(0,3).map(x=>Math.round(x*255)).join(',')+','+a[3]+')'
   })
   const points=[...new Set(data.slice(0,3).flatMap(c=>c.points.map(p=>p[0])))]
   g.innerHTML='<div class="diRamp" style="background:linear-gradient(to right,'+stops.join(',')+')"></div>'+points.map(x=>'<input aria-label="颜色关键帧 '+x+'" type="color" data-gradient="'+x+'" value="'+rgbHex(data.slice(0,3).map(c=>curveAt(c,x)))+'" style="left:'+clamp(x)*100+'%">').join('')
 }
 function bindGradient(s,t){
   const time=+t.dataset.gradient
   apply(s.keys.slice(0,3).map((key,i)=>({op:'curveKey',key,time,value:parseInt(t.value.slice(1+2*i,3+2*i),16)/255})),'更改渐变颜色')
 }
 function context(s,ev,el){
   const hit=ev.target.closest('[data-di-key]')
   const op='di:'+s.pin+':'
   if(hit){
     const i=+hit.dataset.diKey
     if(s.axis!==+hit.dataset.axis||!s.selected.includes(i))s.selected=[i]
     s.axis=+hit.dataset.axis;draw(s)
   }
   s.insert=[...coords(el,s).inverse(ev,true),null,null,'auto']
   menu([!hit&&[op+'insert','circle-plus','在此添加键'],...(s.selected.length?['插值与切线',...Object.entries(settings.modes).map(([num,mode])=>[op+'mode-'+mode,current(s).points[s.selected[0]]?.[4]===mode?'check':'',(keyModes[mode]||'展平切线')+'　'+num]),[op+'mode-weight','spline','加权切线　Ctrl+W'],'-',[op+'delete','trash-2','删除　Delete']]:[]),[op+'fit','move-diagonal','适合窗口　F']],{getBoundingClientRect:()=>({top:ev.clientY,bottom:ev.clientY,left:ev.clientX})})
 }
 function pointer(s,ev,el){
   const hit=ev.target.closest('[data-di-key]'),geo=coords(el,s)
   ev.preventDefault();focus(s)
   const [startX,startY]=geo.inverse(ev)
   if(ev.button===2||ev.button===1&&ev.altKey){
      const view=[...s.view];s.panned=false
      drag(e=>{
        const dx=e.clientX-ev.clientX,dy=e.clientY-ev.clientY
        if(Math.abs(dx)+Math.abs(dy)<3)return
        s.panned=true
        s.view=view.map((v,i)=>v+(i<2?-dx/geo.dx:dy/geo.dy));draw(s)
      });return
   }
   if(ev.button===1){
     const [a,v]=geo.inverse(ev,true)
     const curve=current(s),prior=curve.points.filter(p=>p[0]<a).at(-1)
     const mode=prior?.[4]||(curve.type==='smooth'?'auto':curve.type)
     add(s,[a,ev.shiftKey?curveAt(curve,a):v,null,null,mode],false)
     return
   }
   if(ev.button!==0)return
   if(!hit){
     const target=ev.target.closest('[data-axis]')
     if(target&&s.axis!==+target.dataset.axis){
       s.axis=+target.dataset.axis;s.selected=[]
       if(s.axes.length&&!s.axes.includes(s.axis))s.axes=[s.axis]
     }
     const before=ev.shiftKey||ev.ctrlKey?[...s.selected]:[]
     s.selected=before;draw(s)
     drag(e=>{
       const [a,b]=geo.inverse(e)
       s.selected=[...new Set([...before,...current(s).points.flatMap(([t,v],i)=>(a-t)*(startX-t)<=0&&(b-v)*(startY-v)<=0?[i]:[])])]
       draw(s)
       const svg=el.querySelector('svg')
       svg?.insertAdjacentHTML('beforeend','<rect x="'+geo.x(Math.min(a,startX))+'" y="'+geo.y(Math.max(b,startY))+'" width="'+Math.abs(a-startX)*geo.dx+'" height="'+Math.abs(b-startY)*geo.dy+'" stroke="#eee" stroke-dasharray="3 3" fill="#0070e033"/>')
     },()=>draw(s));return
   }
   const index=+hit.dataset.diKey,side=+hit.dataset.side
   if(s.axis!==+hit.dataset.axis){
     s.axis=+hit.dataset.axis;s.selected=[]
     if(s.axes.length&&!s.axes.includes(s.axis))s.axes=[s.axis]
   }
   if(ev.ctrlKey&&s.selected.includes(index)){s.selected=s.selected.filter(i=>i!==index);draw(s);return}
   if(!s.selected.includes(index))s.selected=(ev.ctrlKey||ev.shiftKey)?[...s.selected,index]:[index]
   const key=s.keys[s.axis],src=clone(current(s).points),chosen=[...s.selected]
   draw(s)
   let moved=false
   drag(e=>{
     if(!moved&&Math.abs(e.clientX-ev.clientX)+Math.abs(e.clientY-ev.clientY)<2)return
     moved=true
     const points=clone(src),p=points[index],[a,b]=geo.inverse(e,!!side)
     if(side){
       const delta=side*Math.max(.000001,(a-p[0])*side),slope=clamp((b-p[1])/delta,-1e7,1e7)
       const split=p[4]==='break'||e.altKey
       const i=side<0?2:3
       if(split&&p[5-i]==null)p[5-i]=slopeAt(src,index,-side)
       p[i]=slope;if(!split)p[5-i]=slope
       p[4]=split?'break':'user'
       if(p[i+3]!=null)p[i+3]=Math.hypot(delta,b-p[1])
     }else{
       let dt=a-startX,dv=b-startY
       if(e.shiftKey){if(Math.abs(dt*geo.dx)>Math.abs(dv*geo.dy))dv=0;else dt=0}
       if(shared.snapTime)dt=snapInput(p[0]+dt)-p[0]
       if(shared.snapValue)dv=snapOutput(p[1]+dv,geo.gy)-p[1]
       for(const i of chosen){
          const q=points[i];q[0]=clamp(q[0]+dt,richChannel(key)?-1e7:0,richChannel(key)?1e7:1);q[1]=clamp(q[1]+dv,-1e7,1e7)
       }
       const refs=chosen.map(i=>points[i]);points.sort((a,b)=>a[0]-b[0])
       if(points.some((q,i)=>i&&q[0]-points[i-1][0]<.00001))return
       s.selected=refs.map(q=>points.indexOf(q))
     }
     api.preview(em=>{getChannel(st.p,em,key).points=points})
     for(const host of $$('.diStack')){
       const peer=views.get(id(host.dataset.curvePin))
       if(peer?.keys.includes(key))draw(peer)
     }
   },()=>{
     if(moved){api.endPreview(side?'调整曲线切线':'移动曲线键');focus(s)}
   })
 }
 function mount(root){
   if(!(root instanceof Element))return
   const view=t=>views.get(id(t.closest('[data-curve-pin]')?.dataset.curvePin))
   const guard=fn=>e=>{try{fn(e)}catch(err){toast(err.message);api.renderLeft();api.renderRight()}}
   const resize=new ResizeObserver(entries=>{
     for(const {target} of entries){const s=view(target);if(s&&target.isConnected)draw(s)}
   })
   const mountUI=()=>{
     resize.disconnect()
     for(const el of root.querySelectorAll('.diPlot,.diGradient')){
       const s=view(el);if(s){resize.observe(el);draw(s)}
     }
   }
   new MutationObserver(mountUI).observe(root,{childList:true})
   root.addEventListener('click',guard(ev=>{
     const btn=ev.target.closest('.diAxes button')
     if(!btn||!(ev.ctrlKey||ev.metaKey||ev.shiftKey))return
     const s=view(btn)
     if(!s)return
     ev.preventDefault();ev.stopPropagation()
     const index=[...btn.parentElement.children].indexOf(btn)
     if(ev.shiftKey){
       const a=Math.min(index,s.axis),b=Math.max(index,s.axis)
       s.axes=Array.from({length:b-a+1},(_,i)=>a+i)
     }else s.axes=s.axes.includes(index)?s.axes.filter(i=>i!==index):[...s.axes,index].sort((a,b)=>a-b)
     s.axis=s.axes.at(-1)??0;s.selected=[];draw(s)
   }))
   root.addEventListener('pointerdown',guard(ev=>{
     const el=ev.target.closest('.diPlot'),s=view(ev.target)
     if(!s)return
     if(ev.target.closest('.diResize')){
        ev.preventDefault()
        const height=s.height,editor=ev.target.closest('.diEditor')
        drag(e=>{s.height=clamp(height+e.clientY-ev.clientY,settings.minView+30,1500);editor.style.height=s.height+'px'});return
     }
     if(el)pointer(s,ev,el)
   }))
   root.addEventListener('contextmenu',guard(ev=>{
     const el=ev.target.closest('.diPlot');if(!el)return
     ev.preventDefault();const s=view(el)
     if(s.panned){s.panned=false;return}
     context(s,ev,el)
   }))
   root.addEventListener('wheel',guard(ev=>{
     const el=ev.target.closest('.diPlot');if(!el)return
     ev.preventDefault()
     const s=view(el),[a,b]=coords(el,s).inverse(ev),factor=Math.exp(clamp(ev.deltaY*.002,-.5,.5))
     const v=s.view.map((x,i)=>{
       const center=i<2?a:b
       return center+(x-center)*((i<2?ev.shiftKey:ev.ctrlKey)?1:factor)
     })
     if(Math.min(v[1]-v[0],v[3]-v[2])>1e-5&&Math.max(v[1]-v[0],v[3]-v[2])<1e9){s.view=v;draw(s)}
   }),{passive:false})
   root.addEventListener('change',guard(ev=>{
     const t=ev.target,s=view(t);if(!s)return
     if(t.dataset.gradient!==undefined){bindGradient(s,t);return}
     if(t.dataset.diField===undefined||!Number.isFinite(t.valueAsNumber))return
     const points=clone(current(s).points),field=+t.dataset.diField
     for(const i of s.selected)points[i][field]=t.valueAsNumber
     commit(s,points,'修改键数据')
   }))
   root.addEventListener('keydown',guard(ev=>{
     const el=ev.target.closest('.diPlot');if(!el)return
     const s=view(el),key=ev.key.toLowerCase(),ctrl=ev.ctrlKey||ev.metaKey
     const op=ctrl?(key==='w'?'mode-weight':key==='a'?'selectAll':key==='z'?ev.shiftKey?'redo':'undo':key==='y'?'redo':null):settings.modes[key]?'mode-'+settings.modes[key]:({delete:'delete',backspace:'delete',f:'fit',escape:'clear'})[key]
     if(!op)return
     ev.preventDefault();ev.stopPropagation()
     if(op==='selectAll'||op==='clear'){s.selected=op==='clear'?[]:current(s).points.map((_,i)=>i);draw(s)}
     else if(op==='undo'||op==='redo'){api.history(op==='redo');focus(s)}
     else handle('di',s.pin,op,el)
   }))
 }
 return {row,mount,clear,handle}
}
