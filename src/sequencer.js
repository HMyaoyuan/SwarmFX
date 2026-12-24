import {$,cmd,esc,options,icon,precision} from './ui.js'
import {trackKeys,trackValue,ageModes} from './pipeline.js'
import {clamp,clone} from './math.js'
const modes={linear:'线性',smooth:'平滑',step:'阶梯'}
const fpsList=Object.fromEntries([24,25,30,48,50,60,120,240].map(v=>[v,v+' fps']))
export function sequencer(api){
 const {ui,st,apply,drag,seek,modal}=api
 const snap=t=>clamp(st.p.sequence.snap?Math.round(t*st.p.sequence.fps)/st.p.sequence.fps:t,0,st.p.duration)
 const targets=()=>({camera:'摄像机',owner:'粒子系统',user:'用户参数',...Object.fromEntries([...st.p.emitters,...st.p.scene.objects].map(a=>[a.id,a.name]))})
 const base=(id,k)=>{const p=api.live||st.p;return (id==='owner'?p.scene:id==='camera'?api.liveCam||api.view.cam:id==='user'?p.user:p.emitters.concat(p.scene.objects).find(o=>o.id===id))?.[k]??0}
 function toolbar(){
   const q=st.p.sequence
   return `<div class="seqTools">${cmd('seqOptions','wrench','系统生命周期区间与年龄更新模式')+cmd('trackView','eye','轨道视图选项')+cmd('wm:sim','clapperboard','播放选项')+'<i class="sep"></i>'+cmd('seqNew','diamond','新增属性轨道')+cmd('trackKey','diamond-plus','在轨道插入关键帧')+cmd('seqSnap','magnet','对齐到帧','',q.snap?'blue':'')+cmd('seqTools','mouse-pointer-2','关键帧编辑工具','','blue')}
   <select id="seqRate" aria-label="序列帧率">${options(fpsList,q.fps)}</select>
   ${ui.tab==='seq'?cmd('seqOptions','timer','年龄更新模式',ageModes[q.mode].split(' · ')[0]+'　'+precision(q.start)+' – '+precision(q.end)+' s'):''}
   <div class="grow"></div>${cmd('seqLock',ui.trackLock?'lock':'unlock','锁定或解锁轨道')+cmd('raise','panel-bottom','切换时间轴高度')}</div>`
 }
 function timeline(){
   const p=st.p,q=p.sequence,names=targets(),nameFor=e=>/^FX_\d+_/.test(e.name)?e.name:'FX_'+(p.emitters.indexOf(e)+1)+'_'+e.name
   const life=`<div class="timelineRow seqLife"><button data-act="seqOptions">${icon('activity',13)}系统生命周期</button><div class="lane"><button data-act="seqOptions" style="left:${q.start/p.duration*100}%;width:${(q.end-q.start)/p.duration*100}%">${esc(p.name)}</button></div></div>`
   const tr=q.tracks.map((t,i)=>`<div class="timelineRow seqTrack ${t.enabled?'':'off'}"><div class="seqLabel">${cmd('seqEye:'+i,t.enabled?'eye':'eye-off','轨道可见性')}<button data-act="seqEdit:${i}" title="轨道属性">${esc(names[t.target])} · ${esc(trackKeys(p,t.target)[t.key])}</button>${cmd('seqKey:'+i,'diamond-plus','在当前时间插入关键帧')+cmd('seqDel:'+i,'x','删除轨道')}</div><div class="seqLane" data-seqlane="${i}">
    <div class="keyLine" style="left:${100*t.keys[0][0]/p.duration}%;right:${100*(1-t.keys.at(-1)[0]/p.duration)}%"></div>
    ${t.keys.map(([x,v],j)=>`<button class="diamondKey" data-key="${i}:${j}" aria-label="关键帧 ${precision(x)} 秒" title="${precision(x)}s · ${precision(v)}　双击编辑，右键删除" style="left:${x/p.duration*100}%"></button>`).join('')}
   </div></div>`).join('')
   return `${toolbar()}<div class="timeline scroll"><div class="timelineRow rulerRow"><div class="seqLabel">${cmd(ui.tab==='seq'?'seqNew':'add','plus','添加','添加')+cmd('trackView','list-filter','筛选轨道')}<input aria-label="搜索轨道" id="findTracks" placeholder="搜索…"></div><div class="ruler">${Array.from({length:9},(_,i)=>`<span style="left:${i*12.5}%">${(p.duration*i/8).toFixed(2)}</span>`).join('')}</div></div>
    ${ui.tab==='seq'?life+tr:''}
    ${p.emitters.map(e=>`<div class="timelineRow ${e.id===st.selected?'selected':''}"><div class="seqLabel"><button data-act="select:${e.id}">${icon('chevron-right',12)}${esc(nameFor(e))}</button>${cmd('solo:'+e.id,'headphones','独显','',ui.solo===e.id?'blue':'')+cmd('eye:'+e.id,e.enabled?'check':'','启用发射器','','boxTick')}</div><div class="lane">
      <div data-bar="${e.id}" class="clip ${e.enabled?'':'off'}" style="left:${100*e.start/p.duration}%;width:${100*(e.end-e.start)/p.duration}%"><i data-end="left"></i><span>${esc(nameFor(e))}</span><i data-end="right"></i></div></div></div>`).join('')}
    ${ui.tab==='timeline'?tr:''}<div class="needleWrap"><div id="needle"></div></div></div>`
 }
 function track(i,patch){const t=st.p.sequence.tracks[i];apply([{op:'track',target:t.target,key:t.key,...patch}],'编辑属性轨道')}
 function editKey(i,j,at=snap(ui.time)){
   const t=st.p.sequence.tracks[i],point=t.keys[j]||[at,trackValue(t,at)]
   modal(targets()[t.target]+' · '+trackKeys(st.p,t.target)[t.key],
    `<div class="row"><label>时间（秒）<input type="number" step="any" name="at" value="${point[0]}" required></label><label>数值<input type="number" step="any" name="val" value="${precision(point[1])}" required></label></div><label>插值方式<select name="type">${options(modes,t.type)}</select></label><p>在轨道上双击添加或编辑关键帧，拖动调整时间，右击移除。</p>`,
    d=>{const keys=t.keys.filter((a,m)=>m!==j&&Math.abs(a[0]-snap(+d.at))>.0001);keys.push([snap(+d.at),+d.val]);track(i,{keys,type:d.type})},'应用')
 }
 function editOptions(){
   const q=st.p.sequence
   modal('Sequencer · 系统生命周期',`<div class="row">${[['start','开始（秒）'],['end','结束（秒）'],['speed','模拟速率']].map(([k,l])=>`<label>${l}<input type="number" step="any" name="${k}" value="${q[k]}" required></label>`).join('')}</div><label>年龄更新模式<select name="mode">${options(ageModes,q.mode)}</select></label><p>指定年龄跟随时间轴定位。实时更新在暂停时仍然模拟。不回溯模式向后拖动后从当前位置重新起算。</p>`,d=>{
     if(+d.start<0||+d.end>st.p.duration||+d.end<=+d.start||+d.speed<.05||+d.speed>8)throw Error('请检查区间或速率（0.05–8）')
     ui._tick=0;ui._anchor=0
     apply([{op:'sequence',values:{mode:d.mode,start:+d.start,end:+d.end,speed:+d.speed}}],'修改系统生命周期')
   })
 }
 function newTrack(target,key){
   const id=target||'camera'
   modal('添加属性轨道',`<label>对象<select name="target" id="starget">${options(targets(),id)}</select></label><label>属性<select name="key" id="skey"></select></label><div class="row"><label>时间（秒）<input name="at" type="number" step="any" value="${snap(ui.time)}" required></label><label>数值<input id="sval" name="val" type="number" step="any" required></label></div><label>插值<select name="type">${options(modes,'smooth')}</select></label>`,d=>{
     if(!d.key)throw Error('请选择数值属性')
     ui.tab='seq';apply([{op:'track',target:d.target,key:d.key,type:d.type,at:snap(+d.at),value:+d.val}],'添加序列关键帧')
   },'添加关键帧')
   const pick=()=>{$('#sval').value=precision(base($('#starget').value,$('#skey').value))}
   $('#starget').onchange=()=>{$('#skey').innerHTML=options(trackKeys(st.p,$('#starget').value),key);pick()}
   $('#skey').onchange=pick;$('#starget').onchange()
 }
 const root=$('#bottom')
 for(const name of ['pointerdown','dblclick','contextmenu'])root.addEventListener(name,ev=>{
   if(ui.trackLock&&ev.target.closest('[data-seqlane],[data-bar]')){ev.preventDefault();ev.stopImmediatePropagation();api.toast('请先解锁轨道')}
 },true)
 root.addEventListener('input',e=>{
   if(e.target.id==='findTracks')for(const row of root.querySelectorAll('.timelineRow:not(.rulerRow)'))row.hidden=!row.textContent.toLowerCase().includes(e.target.value.toLowerCase())
 })
 root.addEventListener('change',e=>{if(e.target.id==='seqRate')apply([{op:'sequence',values:{fps:+e.target.value}}],'序列帧率')})
 const pointer=(e,lane)=>snap((e.clientX-lane.getBoundingClientRect().left)/lane.clientWidth*st.p.duration)
 root.addEventListener('pointerdown',e=>{
   if(e.button!==0)return
   const lane=e.target.closest('[data-seqlane]');if(!lane)return
   const node=e.target.closest('[data-key]')
   if(!node){const set=ev=>seek(pointer(ev,lane));set(e);drag(set);return}
   const [i,j]=node.dataset.key.split(':').map(Number),keys=clone(st.p.sequence.tracks[i].keys)
   let moved=false
   seek(keys[j][0])
   drag(ev=>{if(!moved&&Math.abs(e.clientX-ev.clientX)<3)return;moved=true;keys[j][0]=pointer(ev,lane);seek(keys[j][0]);node.style.left=keys[j][0]/st.p.duration*100+'%'},()=>{if(moved)track(i,{keys})})
 })
 root.addEventListener('dblclick',e=>{
   const lane=e.target.closest('[data-seqlane]');if(!lane)return
   editKey(+lane.dataset.seqlane,+(e.target.dataset.key?.split(':')[1]??-1),pointer(e,lane))
 })
 root.addEventListener('contextmenu',e=>{
   if(!e.target.dataset.key)return
   e.preventDefault();const [i,j]=e.target.dataset.key.split(':').map(Number)
   track(i,{at:st.p.sequence.tracks[i].keys[j][0],deleteKey:true})
 })
 function handle(op,k,x){
   if(!op.startsWith('seq'))return false
   const p=st.p,q=p.sequence,t=q.tracks[+k]
   if(ui.trackLock&&['seqKey','seqEdit','seqDel','seqNew','seqDemo','seqEye'].includes(op)){api.toast('请先解锁轨道');return true}
   switch(op){
    case 'seqTools':api.menu([['seqNew','plus','新增轨道'],['trackKey','diamond-plus','在轨道插入关键帧'],['seqDemo','film','镜头示例']]);break
    case 'seqLock':ui.trackLock=!ui.trackLock;api.ed.bottom();break
    case 'seqOptions':editOptions();break
    case 'seqNew':newTrack(k,x);break
    case 'seqSnap':apply([{op:'sequence',values:{snap:!q.snap}}],'对齐到帧');break
    case 'seqEye':track(+k,{enabled:!t.enabled});break
    case 'seqKey':editKey(+k,-1);break
    case 'seqEdit':editKey(+k,t.keys.reduce((a,v,j)=>Math.abs(v[0]-ui.time)<Math.abs(t.keys[a][0]-ui.time)?j:a,0));break
    case 'seqDel':track(+k,{remove:true});break
    case 'seqDemo':{
     const d=p.duration
     const actions=[{op:'scene',values:{environment:'studio'}},...Object.entries({yaw:[-.6,.65,1.45],pitch:[.25,.87,.27],zoom:[.86,1.26,.86],roll:[0,.05,0]}).map(([key,v])=>({op:'track',target:'camera',key,type:'smooth',enabled:true,keys:[[0,v[0]],[d/2,v[1]],[d,v[2]]]}))]
     const run=()=>{ui.tab='seq';ui.time=0;ui.playing=true;apply(actions,'摄影棚镜头序列')}
     if(q.tracks.some(a=>a.target==='camera'))modal('载入镜头示例','<p>将替换现有的偏航、俯仰、翻滚和焦距轨道，并切换到摄影棚。可撤销。</p>',run,'载入')
     else run()
     break
    }
    default:return false
   }
   return true
 }
 return {handle,timeline,snap}
}
