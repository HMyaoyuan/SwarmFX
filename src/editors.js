import {richChannel} from './links.js'
import {getChannel} from './user-schema.js'
import profile from './editor-profile.json' with {type:'json'}
import {curveTemplates,keyModes,keyShortcuts,editKeyMode} from './curve-presets.js'
import {icon,cmd,esc,$,$$,options,precision,grad,dotColor} from './ui.js'
import {channels,fields,dynamic} from './model.js'
import {clamp,curveAt,clone,graphFn,ops,sources} from './math.js'
const meta=ch=>channels[ch]||[ch.replace(/^di_/,'').replaceAll('_',' · '),'#99d86e']
const tabOrder=profile.panels[3].map(k=>({Sequencer:'timeline',CurveEditor:'curves',MessageLog:'log',ScriptStats:'stats'})[k]).concat(['seq','nodes'])
const names={timeline:['film','时间轴'],curves:['chart-spline','曲线'],log:['terminal','Niagara 日志'],stats:['table-2','脚本统计数据'],seq:['film','Sequencer'],nodes:['workflow','节点图']}
const title=k=>names[k][1]
const bez=(a,b,c,d)=>`M ${a} ${b} C ${a+Math.max(40,Math.abs(c-a)*.52)} ${b}, ${c-Math.max(40,Math.abs(c-a)*.52)} ${d}, ${c} ${d}`
const npos=(n,i)=>[n.x,n.y+47+i*28]
export function editors(api){
  const {st,ui,apply,toast,run,drag,seek}=api
  const data=(key=ui.channel)=>getChannel(st.p,st.e,key)
  function plotInfo(){
    const rect=$('#plot').getBoundingClientRect(),w=rect.width,h=rect.height
    const x0=46,y0=17,x1=Math.max(75,w-22),y1=Math.max(60,h-29)
    const min=ui.yMin,max=ui.yMax,lo=ui.xMin??0,hi=ui.xMax??1
    return {w,h,x0,y0,x1,y1,min,max,lo,hi,x:v=>x0+(v-lo)/(hi-lo)*(x1-x0),y:v=>y1-(v-min)/(max-min)*(y1-y0),
      inverse:ev=>[lo+(hi-lo)*(ev.clientX-rect.left-x0)/(x1-x0),min+(y1-ev.clientY+rect.top)/(y1-y0)*(max-min)]}
  }
  function updatePlot(){
    if(!$('#plot'))return
    const {w,h,x0,y0,x1,y1,min,max,lo,hi,x,y}=plotInfo(),k=ui.channel
    let svg=''
    const xticks=w<480?5:10
    for(let i=0;i<=xticks;i++){
      const tick=lo+(hi-lo)*i/xticks,X=x(tick)
      svg+=`<path d="M${X} ${y0} V${y1}" class="gridline"/><text x="${X}" y="${y1+18}" text-anchor="middle">${precision(tick)}</text>`
    }
    for(let i=0;i<=4;i++){
      const val=min+(max-min)*i/4,Y=y(val)
      svg+=`<path d="M${x0} ${Y} H${x1}" class="gridline"/><text x="${x0-10}" y="${Y+4}" text-anchor="end">${val.toFixed(2)}</text>`
    }
    for(const ch of [...ui.visible.filter(a=>a!==k),k]){
      const c=data(ch),color=meta(ch)[1]
      if(!c)continue
      const raw={...c,cycles:1,reverse:false,wrap:'clamp'}
      const line=Array.from({length:301},(_,i)=>{const t=lo+(hi-lo)*i/300;return x(t).toFixed(2)+' '+y(curveAt(raw,t)).toFixed(2)}).join(' L')
      if(ch===k)svg+=`<defs><linearGradient id="fade" x2="0" y2="1"><stop stop-color="${color}" stop-opacity=".14"/><stop offset="1" stop-color="${color}" stop-opacity=".01"/></linearGradient></defs><path d="M${line} L${x1} ${y1} H${x0}Z" fill="url(#fade)"/>`
      svg+=`<path d="M${line}" stroke="${color}" fill="none" opacity="${ch===k?1:.84}" stroke-width="${ch===k?2.3:1.65}" class="curveLine" data-line="${ch}"/>`
      c.points.forEach(([a,b],i)=>{
        const pick=ch===k&&ui.point===i
        if(pick){
          for(const side of [-1,1]){
            if(!c.points[i+side]||['linear','step'].includes(c.points[side>0?i:i-1][4]||c.type))continue
            const dx=side*Math.min(.12,Math.abs(c.points[i+side][0]-a)*.48)
            const slope=c.points[i][side<0?2:3]??(curveAt(raw,a+side*.0001)-b)/(.0001*side)
            const xx=x(a+dx),yy=y(b+dx*slope)
            svg+=`<path d="M${x(a)} ${y(b)} L${xx} ${yy}" stroke="#cecadf" stroke-dasharray="3 2"/><circle data-tangent="${side}" cx="${xx}" cy="${yy}" r="4" fill="#ddddf5"/>`
          }
        }
        svg+=`<circle cx="${x(a)}" cy="${y(b)}" r="${pick?5:3.8}" fill="${ch===k?color:'#181a22'}" stroke="${pick?'white':color}" stroke-width="${pick?2:1.7}" data-point="${ch}:${i}"><title>${meta(ch)[0]}  ${precision(a)} · ${precision(b)}</title></circle>`
      })
    }
    $('#plot').innerHTML=`<svg width="100%" height="100%" viewBox="0 0 ${w} ${h}">${svg}</svg>`
  }
  function bottom(){
    if(!data()){ui.channel='size';ui.point=null}
    ui.visible=ui.visible.filter(k=>data(k));if(!ui.visible.length)ui.visible=[ui.channel]
    const b=$('#bottom'),c=data(),k=ui.channel
    const prev=$('.timeline')?.scrollTop||0
    const scroll=$('.graphScroll')?.scrollLeft||0,vertical=$('.graphScroll')?.scrollTop||0
    b.innerHTML=`<div class="bar tabs bottomTabs">${tabOrder.map(key=>[key,names[key]]).filter(([key])=>!['seq','nodes'].includes(key)||key===ui.tab).map(([key,[ic,label]])=>cmd('tab:'+key,ic,label,label,ui.tab===key?'active':'')).join('')}<div class="grow"></div>
      ${ui.tab==='curves'?`${cmd('curveTemplates','chart-spline','曲线模板','模板')+cmd('keyMode','spline','关键帧插值和切线方式',keyModes[c.points[ui.point]?.[4]]||'切线')}<select data-prop="curveType" aria-label="插值方式">${options({smooth:'平滑贝塞尔',linear:'线性',step:'阶梯'},c.type)}</select>${cmd('curveOptions','settings-2','曲线设置、复制与粘贴')+cmd('keyPlus','diamond-plus','在当前时间添加关键帧')+cmd('keyRemove','trash-2','删除选中的关键帧')+cmd('fit','scan','适配曲线范围')}`:
      ui.tab==='log'||ui.tab==='stats'?'':ui.tab==='timeline'||ui.tab==='seq'?cmd('time','timer','调整时长',st.p.duration.toFixed(2)+' s')+cmd('add','plus','添加发射器'):
      `<select data-prop="graphTarget" aria-label="输出参数">${options(Object.fromEntries(dynamic.map(k=>[k,fields[k][0]])),ui.graphTarget)}</select>${cmd('bindGraph','link','将输出绑定到参数',st.e.bindings[ui.graphTarget]?.mode==='graph'?'已绑定':'绑定输出','tinyAction')+cmd('newNode','plus','添加节点','添加节点','tinyAction')}`}
      <i class="sep"></i>${cmd('raise',ui.raised?'minimize-2':'maximize-2','展开或缩小编辑区')}
    </div>
    ${ui.tab==='curves'?`<div class="curveBody"><div class="tracklist scroll"><div class="trackHeader">生命周期曲线 ${cmd('channelMenu','plus','显示更多曲线')}</div>
    ${ui.list.filter(ch=>data(ch)).map(ch=>`<div class="track ${ch===k?'selected':''}" style="--track:${meta(ch)[1]}"><button data-act="channel:${ch}"><i></i>${meta(ch)[0]}</button>${cmd('track:'+ch,ui.visible.includes(ch)?'eye':'eye-off','曲线可见性')}</div>`).join('')}
    </div><div id="plot" title="中键或双击插入 · 0–6 设置插值 · 滚轮缩放 · 拖动编辑 · 右击精确输入"></div></div>`:ui.tab==='stats'?api.slate.stats():ui.tab==='log'?api.workbench.logView():ui.tab==='timeline'||ui.tab==='seq'?api.workbench.seq.timeline():`<div class="graphScroll"><div id="graph"></div></div>`}`
    if(ui.tab==='curves')updatePlot()
    if(ui.tab==='nodes'){graph();$('.graphScroll').scrollLeft=scroll;$('.graphScroll').scrollTop=vertical}
    if($('.timeline'))$('.timeline').scrollTop=prev
    api.timeDisplay()
  }
  function timeline(){
    const p=st.p
    return `<div class="timeline scroll"><div class="timelineRow rulerRow"><span>发射器</span><div class="ruler">${Array.from({length:9},(_,i)=>`<span style="left:${i*12.5}%">${precision(p.duration*i/8)}s</span>`).join('')}</div></div>
      ${p.emitters.map(e=>`<div class="timelineRow ${e.id===st.selected?'selected':''}"><button data-act="select:${e.id}">${icon('layers',14)}${esc(e.name)}</button><div class="lane">
      <div data-bar="${e.id}" class="clip" style="--tint:${dotColor(e)};left:${100*e.start/p.duration}%;width:${100*(e.end-e.start)/p.duration}%"><i data-end="left"></i><span>${(e.end-e.start).toFixed(2)} s</span><i data-end="right"></i></div></div></div>`).join('')}<div class="needleWrap"><div id="needle"></div></div></div>`
  }
  function graph(){
    const g=st.e.graph
    let lines='',nodes='',w=800,h=320
    for(const n of g.nodes){
      w=Math.max(w,n.x+202);h=Math.max(h,n.y+100+n.args.length*28)
      const inputs=n.args.map((a,i)=>{
        const link=typeof a==='object'?g.nodes.find(v=>v.id===a.link):null
        if(link)lines+=`<path d="${bez(link.x+152,link.y+18,...npos(n,i))}" fill="none" stroke="#9275fe" stroke-width="2"/>`
        return `<div class="nodeIn"><button class="port ${link?'linked':''}" data-in="${n.id}:${i}" title="从输出端连线到这里，双击断开"></button><span>${String.fromCharCode(65+i)}</span>${link?`<button class="disconnect" data-act="cut:${n.id}:${i}">${esc(link.op)} ${icon('unlink',12)}</button>`:`<input type="number" value="${a}" data-arg="${n.id}:${i}" step=".1">`}</div>`
      }).join('')
      nodes+=`<div class="graphNode ${n.id===g.out?'outNode':''}" data-node="${n.id}" style="left:${n.x}px;top:${n.y}px"><div class="nodeTitle" data-move="${n.id}">${icon('grip-vertical',13)}<b>${esc(n.op)}</b><span class="grow"></span>${cmd('deleteNode:'+n.id,'x','删除节点')}<button class="port out" title="拖到输入端" data-out="${n.id}"></button></div>${inputs}
      ${n.op==='constant'?`<input type="number" data-const="${n.id}" step=".1" value="${Number(n.value)||0}">`:''}
      <button class="nodeBottom" data-act="pickOutput:${n.id}">${n.id===g.out?'● 当前输出':'设为输出'}</button></div>`
    }
    const container=$('#graph')
    container.style.width=w+'px';container.style.height=h+'px'
    container.innerHTML=`<svg width="${w}" height="${h}">${lines}<path id="wire" stroke="#a48cff" fill="none" stroke-width="2"/></svg>${nodes}`
  }
  function saveGraph(g){graphFn(g);apply([{op:'graph',graph:g}],'编辑节点图')}
  function graphEdit(fn){const g=clone(st.e.graph);fn(g);saveGraph(g)}
  function setCurve(value,label='编辑曲线'){apply([{op:'curve',key:ui.channel,value}],label)}
  function addKey(x,y){
    const c=clone(data()),a=richChannel(ui.channel)?x:clamp(x)
    if(c.points.some(p=>Math.abs(p[0]-a)<.003)){toast('这里已有关键帧');return}
    const point=[precision(a),precision(y??curveAt({...c,wrap:'clamp',cycles:1,reverse:false},a))]
    c.points.push(point);c.points.sort((a,b)=>a[0]-b[0]);ui.point=c.points.indexOf(point)
    setCurve(c,'添加关键帧')
  }
  function curveFlyout(key,anchor){
    const c=data(),p=c.points[ui.point]
    if(key&&!p)throw Error('请先选择一个键')
    const field=(i,label,v)=>'<label>'+label+'<input type="number" name="'+i+'" aria-label="'+label+'" step="any" value="'+(v??'')+'"></label>'
    const pick=(i,label,list,v)=>'<label>'+label+'<select name="'+i+'">'+options(list,v)+'</select></label>'
    const content=key?field('time','时间',p[0])+field('value','数值',p[1])+field('in','入切线',p[2])+field('out','出切线',p[3])+pick('mode','插值',{'':'沿用曲线设置',...keyModes},p[4]):
      pick('source','输入时间',{age:'归一化年龄',time:'系统时间',system:'系统进度',variable:'系统变量'},c.source)+pick('wrap','范围外',{clamp:'保持',repeat:'循环',mirror:'镜像'},c.wrap)+field('cycles','时间倍率',c.cycles)+'<label>反向采样<input type="checkbox" name="reverse" '+(c.reverse?'checked':'')+'></label>'+cmd('copyCurve','copy','复制曲线','复制曲线')+cmd('pasteCurve','clipboard','粘贴曲线','粘贴曲线')
    const box=$('#popup')
    if(!anchor?.isConnected||anchor.closest?.('#popup'))anchor=$('[data-act="keyMode"]')
    api.menu([],anchor)
    box.innerHTML='<form class="curveFlyout">'+content+'<button type="submit">应用</button></form>'
    const r=anchor.getBoundingClientRect()
    box.style.left=clamp(r.left,4,innerWidth-box.offsetWidth-4)+'px'
    box.style.top=clamp(r.top-box.offsetHeight-3,4,innerHeight-box.offsetHeight-4)+'px'
    box.querySelector('form').onsubmit=ev=>{
      ev.preventDefault()
      const d=Object.fromEntries(new FormData(ev.target))
      try{
        if(key){
          const points=clone(c.points),a=points[ui.point]
          a[0]=+d.time;a[1]=+d.value;a[2]=d.in===''?null:+d.in;a[3]=d.out===''?null:+d.out
          if(d.mode)a[4]=d.mode;else a.length=4
          points.sort((a,b)=>a[0]-b[0]);ui.point=points.indexOf(a)
          setCurve({points})
        }else setCurve({source:d.source,wrap:d.wrap,cycles:+d.cycles,reverse:!!d.reverse})
        box.hidden=true;fit()
      }catch(error){toast(error.message)}
    }
    box.querySelector('input,select')?.focus()
  }
  function curveAction(op,k,anchor){
    if(op==='curveOptions'||op==='editKey'){curveFlyout(op==='editKey',anchor);return true}
    if(op==='curveTemplates')api.menu(['曲线模板',...Object.keys(curveTemplates).map(n=>['template:'+n,'chart-spline',n])])
    else if(op==='template'){apply([{op:'curvePreset',key:ui.channel,name:k}],'曲线模板 '+k);ui.point=null;fit()}
    else if(op==='keyMode')api.menu(['插值与切线',...keyShortcuts.map((n,i)=>['setKeyMode:'+n,data().points[ui.point]?.[4]===n?'check':'',i+'　'+(keyModes[n]||'展平切线')]),'-',['editKey','pencil','编辑数值'],['keyRemove','trash-2','删除关键帧']])
    else if(op==='setKeyMode'){
      const points=editKeyMode(clone(data().points),ui.point,k)
      setCurve({points},'关键帧切线与插值')
    }else return false
    return true
  }
  function delKey(){
    const c=clone(data())
    if(!richChannel(ui.channel)&&c.points.length<=2||ui.point==null){toast('请选择关键帧，归一化通道至少保留两个点');return}
    c.points.splice(ui.point,1);ui.point=null;setCurve(c,'删除关键帧')
  }
  function fit(){
    const points=[...ui.visible,ui.channel].flatMap(k=>data(k)?.points||[])
    const vals=points.map(p=>p[1]),times=points.map(p=>p[0])
    ui.xMin=Math.min(0,...times);ui.xMax=Math.max(1,...times)
    ui.yMin=Math.min(0,Math.floor(Math.min(...vals)*2)/2)
    ui.yMax=Math.max(1,Math.ceil(Math.max(...vals)*2)/2)
    bottom()
  }
  function connect(from,str){
    const [id,i]=str.split(':').map(Number)
    graphEdit(g=>g.nodes.find(n=>n.id===id).args[i]=from?{link:from}:0)
  }
  function install(){
    const root=$('#bottom')
    root.addEventListener('wheel',ev=>{
      if(!ev.target.closest('#plot'))return
      ev.preventDefault()
      const y=plotInfo().inverse(ev)[1],k=Math.exp(clamp(ev.deltaY*.002,-.4,.4))
      const range=clamp((ui.yMax-ui.yMin)*k,.1,2e7),anchor=clamp((y-ui.yMin)/(ui.yMax-ui.yMin))
      ui.yMin=clamp(y-range*anchor,-1e7,1e7-range);ui.yMax=ui.yMin+range;updatePlot()
    },{passive:false})
    root.addEventListener('dblclick',ev=>{
      if(ev.target.closest('#plot')&&!ev.target.dataset.point&&!ev.target.dataset.tangent){
        const [x,y]=plotInfo().inverse(ev);if(richChannel(ui.channel)||x>=0&&x<=1)addKey(x,y)
      }
      if(ev.target.dataset.in)connect(null,ev.target.dataset.in)
    })
    root.addEventListener('contextmenu',ev=>{
      if(!ev.target.dataset.point)return
      ev.preventDefault()
      const [k,i]=ev.target.dataset.point.split(':');ui.channel=k;ui.point=+i;updatePlot();run('editKey',{isConnected:true,getBoundingClientRect:()=>({left:ev.clientX,top:ev.clientY})})
    })
    root.addEventListener('pointerdown',ev=>{
      if(ev.button===1&&ev.target.closest('#plot')){
        ev.preventDefault()
        const [x,y]=plotInfo().inverse(ev)
        if(richChannel(ui.channel)||x>=0&&x<=1)addKey(x,ev.shiftKey?undefined:y)
        return
      }
      if(ev.button!==0)return
      const el=ev.target,D=el.dataset
      if(D.point||D.tangent){
        ev.preventDefault()
        if(D.point){const [key,i]=D.point.split(':');ui.channel=key;ui.point=+i}
        const i=ui.point,k=ui.channel,side=Number(D.tangent),plot=plotInfo()
        const c=clone(data()),a=c.points[i]
        let moved=false
        drag(evt=>{
          let [x,y]=plot.inverse(evt);moved=true
          if(side){
            const slope=clamp((y-a[1])/(x-a[0]||.001),-100,100)
            a[4]=evt.altKey||a[4]==='break'?'break':'user';a[side<0?2:3]=slope;if(a[4]==='user')a[side<0?3:2]=slope
          }else{
            a[0]=precision(clamp(x,i?c.points[i-1][0]+.0001:plot.lo,i<c.points.length-1?c.points[i+1][0]-.0001:plot.hi))
            a[1]=precision(clamp(y,plot.min,plot.max))
          }
          api.preview(e=>Object.assign(getChannel(st.p,e,k),c));updatePlot()
        },()=>{if(moved)api.endPreview('移动曲线关键帧');else bottom()})
      }else if(D.line){ui.channel=D.line;ui.point=null;bottom()}
      const lane=el.closest('[data-bar]')
      if(lane){
        ev.preventDefault()
        const id=lane.dataset.bar,p=st.p,d=p.duration,e=p.emitters.find(v=>v.id===id)
        const box=lane.parentNode.getBoundingClientRect()
        let a=e.start,b=e.end
        drag(evt=>{
          const dt=(evt.clientX-ev.clientX)*d/box.width
          if(D.end==='left')a=clamp(e.start+dt,0,b-.05)
          else if(D.end==='right')b=clamp(e.end+dt,a+.05,d)
          else{a=clamp(e.start+dt,0,d-(e.end-e.start));b=a+e.end-e.start}
          lane.style.left=100*a/d+'%';lane.style.width=100*(b-a)/d+'%';lane.querySelector('span').textContent=(b-a).toFixed(2)+' s'
        },()=>apply([{op:'select',id},{op:'set',id,values:{start:precision(a),end:precision(b)}}],'调整发射区间'))
      }else if(el.closest('.ruler,.lane')){
        const rect=el.closest('.ruler,.lane').getBoundingClientRect()
        const fn=e=>seek(api.workbench.seq.snap(clamp((e.clientX-rect.left)/rect.width)*st.p.duration));fn(ev);drag(fn)
      }
      const title=el.closest('[data-move]')
      if(D.out){
        ev.preventDefault()
        const id=+D.out,n=st.e.graph.nodes.find(x=>x.id===id)
        drag(evt=>{const r=$('#graph').getBoundingClientRect();$('#wire').setAttribute('d',bez(n.x+152,n.y+18,evt.clientX-r.left,evt.clientY-r.top))},evt=>{
          $('#wire')?.setAttribute('d','');const a=document.elementFromPoint(evt.clientX,evt.clientY)?.dataset.in
          if(a)connect(id,a)
        })
      }else if(title&&!el.closest('button')){
        ev.preventDefault()
        const g=clone(st.e.graph),id=+title.dataset.move,n=g.nodes.find(n=>n.id===id),x=n.x,y=n.y
        drag(evt=>{n.x=clamp(x+evt.clientX-ev.clientX,10,5000);n.y=clamp(y+evt.clientY-ev.clientY,8,4000);api.preview(e=>e.graph=g);graph()},()=>api.endPreview('移动节点'))
      }
    })
    root.addEventListener('change',ev=>{
      const d=ev.target.dataset
      if(d.const)graphEdit(g=>g.nodes.find(n=>n.id===+d.const).value=+ev.target.value)
      if(d.arg){const [id,i]=d.arg.split(':').map(Number);graphEdit(g=>g.nodes.find(n=>n.id===id).args[i]=+ev.target.value)}
    })
    new ResizeObserver(()=>{if($('#plot'))updatePlot()}).observe(root)
  }
  return {curveAction,bottom,install,addKey,delKey,setCurve,graphEdit,connect,fit,updatePlot}
}
