import {shelfState,renderVfx} from './vfx-drawer.js'
import {bytesFor} from './vfx-media.js'
import {folders,textureByKey,materialByKey,materialId} from './vfx-catalog.js'
import {prepareVfx,libraryPreview} from './vfx-materials.js'
import {assetDrawer} from './asset-drawer.js'
import {bindInstance} from './instance-editor.js'
import {editorURL} from './editor-url.js'
import {detailPanel} from './detail-panel.js'
import {actorClass,actorOwner,detailAction,writeField} from './detail-model.js'
import profile from './workspace-profile.json' with {type:'json'}
import {levelSequence} from './level-sequence.js'
import {persona} from './persona.js'
import {icon,cmd,$,$$,esc,options} from './ui.js'
import {clone,clamp} from './math.js'
import {uid,validate} from './model.js'
import {actor as makeActor,actors,activeLevel,lights,primitives,animatable,transforms,newMaterial,frameLevel} from './authoring.js'
import {createStage} from './stage.js'
import {importFiles,exportPack} from './content.js'
import {materialGraph} from './graph.js'
const b=(op,ic,name,c='')=>cmd(op,ic,name,esc(name),c)
const ic=k=>({fx:'atom',camera:'camera',post:'sliders-horizontal',fog:'wind',sun:'sun',rect:'square',point:'lightbulb',spot:'flashlight',sky:'cloud',model:'box',rig:'bone',cache:'database',sphere:'globe',ring:'disc',floor:'grid-2x2'})[k]||'box'
const title=(glyph,label,tail='')=>`<div class="dockTitle"><b>${icon(glyph,14)}${esc(label)}</b><span class="grow"></span>${tail}</div>`
const group=(name,html,open=true)=>`<details class="wdGroup" ${open?'open':''}><summary>${icon('chevron-right',12)}${esc(name)}</summary>${html}</details>`
const num=v=>+Number(v).toFixed(3)

const local=editorURL.host==='127.0.0.1:4838'
const mark=v=>v?'check':''
const props={materialParam:'材质参数',assetParam:'网格参数',fov:'视场角 (°)',focus:'对焦距离 (cm)',aperture:'光圈',intensity:'强度',distance:'衰减半径 (cm)',decay:'衰减指数',cone:'外锥角 (°)',bloom:'泛光强度',threshold:'泛光阈值',contrast:'对比度',saturation:'饱和度',exposure:'曝光补偿 EV',vignette:'晕影强度',density:'雾密度',size:'粒子大小倍率',rate:'播放速率',offset:'起始偏移 (s)',opacity:'不透明度',visible:'可见',shadow:'投射阴影',wireframe:'线框',skeleton:'显示骨架',loop:'循环播放',material:'材质槽 0',name:'Actor 标签',color:'颜色',clip:'动画序列'}
const gizmos={select:['mouse-pointer-2','选择 Q'],translate:['move','移动 W'],rotate:['rotate-3d','旋转 E'],scale:['scaling','缩放 R']}
const sep='<i class="sep"></i>'
export function desk(api){
 const {st,ui,run,toast,modal,menu,apply,drag}=api
 let specimen=makeActor('rig','sampleRig',{name:'SK_机械翼 · 预览'})
 const sample=()=>mode==='mesh'&&previewId==='@sample'
 const w=()=>st.p.production,level=()=>activeLevel(w()),actor=()=>sample()?specimen:level().actors.find(a=>a.id===chosen)
 const requested=editorURL.searchParams.get('workspace')
 let animView=requested==='animation',mode=({level:'level',sequencer:'level',material:'material',animation:'mesh',mesh:'mesh'})[requested]||'niagara',chosen=['details','docking'].includes(editorURL.searchParams.get('example'))?'peach':'fx',material='rim',preview='sphere',drawer=requested==='sequencer'?'tracks':'',stage,started=false,search='',previewId='',autoKey=false,renderError=''
 let sortBy='',sortDirection=1,propertySearch='',componentOnly=false,treeFolded=false
 const snapSizes={move:10,rotate:10,scale:.1}
 const modeName=()=>mode==='mesh'&&animView?'animation':mode
 if(mode==='mesh'){const a=level().actors.find(a=>['rig','model','cache'].includes(a.kind));previewId=a?.id||'@sample';chosen=a?.id||specimen.id}
 const graph=materialGraph(api,()=>w().materials.find(m=>m.id===material)||w().materials[0],()=>sync(),()=>preview)
 const root=document.createElement('div');root.id='desk';document.body.append(root)
 root.innerHTML=`<div id="wdChrome"></div><div id="wdBody"><div id="wdView"><canvas id="wdCanvas" tabindex="0" aria-label="三维场景"></canvas><div id="wdTools"></div><div id="wdHud"></div><div id="wdCorner"></div><div id="wdLoading">正在初始化三维视口…</div></div><div id="wdInspector"></div><div id="wdPersona"></div><div id="wdMotion"></div><section id="wdGraph"></section><div id="wdLower"></div><div id="wdVSplit"></div><div id="wdHSplit"></div></div><div id="wdFooter"></div><input type="file" id="wdFile" accept=".glb,.gltf,.bin,.obj,.fbx,.stl,.ply,.hjson,.geo,.json,.png,.jpg,.jpeg,.webp,.zip" multiple hidden>`
 const dd=api.details=detailPanel(api,(ctx,f,value,reset)=>{
  const v=reset?f.initial:value
  if(ctx.level&&evaluates()&&f.prop&&f.kind==='number'&&Object.hasOwn(animatable,f.prop)&&level().tracks.some(t=>t.id===ctx.obj.id&&t.prop===f.prop)){change({[f.prop]:v});return}
  if(sample()&&ctx.target.id===specimen.id){
   const copy=clone(specimen);writeField(copy,ctx.scope,f.key,value,reset);specimen=makeActor(copy.kind,copy.id,copy);sync();return
  }
  const memo=reset?{reset:[f.key]}:{values:{[f.key]:value}}
  apply([{op:'setDetails',...ctx.target,scope:ctx.scope,...memo}],(reset?'重置':'编辑')+f.label)
 },(ctx,f,v)=>{
  if(sample()||!ctx.level||evaluates()&&level().tracks.some(t=>t.id===chosen&&t.prop===f.prop))return false
  const check=clone(ctx.obj)
  try{writeField(check,ctx.scope,f.key,v);makeActor(check.kind,check.id,check)}catch{return false}
  api.preview(()=>detailAction(level(),w(),{op:'setDetails',...ctx.target,scope:ctx.scope,values:{[f.key]:v}}))
  return true
 })
 const {main,side}=profile.layouts.level
 const css=(k,v)=>root.style.setProperty('--'+k,v)
 css('outHeight',100*side[1]/(side[1]+side[2])+'%')
 css('levelRight',100*side[0]/(side[0]+main[0])+'vw')
 css('sequenceHeight',100*main[2]/(main[1]+main[2])+'%')
 css('matLeft',100*profile.layouts.material.coefficients[1]+'%')
 css('matSplit',100*profile.layouts.material.coefficients[2]/(profile.layouts.material.coefficients[2]+profile.layouts.material.coefficients[3])+'%')
 const pick=(id,remote=false)=>{
   if(!remote&&mode==='level')api.dock?.session.pick(id)
   if(id!==chosen){componentOnly=false;propertySearch='';const box=$('#wdProps');if(box)box.scrollTop=0}
   chosen=id;stage?.select(id);if(mode==='level'||mode==='mesh'){inspector();lower()}
 }
 const change=(values,id=chosen)=>{
  if(sample()){specimen=makeActor('rig',specimen.id,{...specimen,...values});sync();return}
  const list=[],staticValues={}
  const isTracked=k=>level().tracks.some(t=>t.id===id&&t.prop===k)
  for(const [k,v] of Object.entries(values)){
    if(Object.hasOwn(animatable,k)&&isTracked(k)&&evaluates()){
      const old=frameLevel(level(),ui.time).actors.find(a=>a.id===id)?.[k]
      if(Math.abs(v-old)<1e-5)continue
      if(autoKey||level().tracks.find(t=>t.id===id&&t.prop===k).keys.some(([t])=>Math.abs(t-ui.time)<.5/st.p.sequence.fps))list.push(keyAction(id,k,v))
      else{toast('此通道已有动画。开启自动打键或先在当前帧添加关键帧。');stage?.invalidate();syncAnimatedFields()}
    }
    else staticValues[k]=v
  }
  if(Object.keys(staticValues).length)list.unshift({op:'actor',id,values:staticValues})
  if(list.length)apply(list,'编辑 '+(level().actors.find(a=>a.id===id)?.name||'Actor'))
 }
 function keyAction(id,prop,v){
   const track=level().tracks.find(t=>t.id===id&&t.prop===prop),keys=track?.keys.slice()||[],at=sq.quant(ui.time)
   const without=keys.filter(([t])=>Math.abs(t-at)>.0001)
   return {op:'levelTrack',id,prop,keys:[...without,[at,v,...(keys.find(([t])=>Math.abs(t-at)<=.0001)?.slice(2)||[])]].sort((a,b)=>a[0]-b[0]),mode:track?.mode||'linear'}
 }
 function add(kind,values={},label='添加 Actor'){
   const id='o'+uid(),n=level().actors.filter(a=>a.kind===kind).length
   chosen=id;mode='level';drawer=''
   apply([{op:'actor',id,kind,values:{name:actors[kind]+(n?' '+(n+1):''),...values}}],label)
   api.dock?.session.pick(id)
   if(stage){stage.setGizmo('translate');stage.select(id);viewTools()}
 }
 function tabs(){
   const mat=w().materials.find(m=>m.id===material)||w().materials[0]
   return `<div class="wdTabs">${[['level','mountain',level().name],['niagara','atom','NS_'+st.p.name],['material','disc',mat.name],['mesh','box','骨骼网格体'],['animation','activity','动画序列']].map(([k,i,n])=>cmd('workspace:'+k,i,n,'<span>'+esc(n)+'</span>','wdTab '+(k===modeName()?'sel':''),k==='material'&&mat.parent?'data-instance-tab':'')).join('')}${cmd('dock','panels-top-left','停靠和独立窗口','','dockEntry')}</div>`
 }
 function chrome(){
  $('#wdChrome').innerHTML=`<div class="wdTop"><div class="appMark">${icon('brand',30)}</div><div class="wdMenus"><div>${[['file','文件'],['edit','编辑'],['window','窗口'],['tools','工具'],['actor','Actor'],['help','帮助']].map(([k,n])=>b('wdMenu:'+k,'',n)).join('')}</div>${tabs()}</div><div class="grow"></div><small>SwarmFX</small></div>
  <div class="toolRow">${cmd('save','save','保存 Ctrl+S')+cmd('wdDrawer:content','folder-open','在内容浏览器中浏览')+sep}${mode==='material'?graph.toolbar():mode==='mesh'?cmd('wdImport','file-up','导入模型','导入')+b('wdFrame','focus','聚焦')+b('wdWire','box','线框')+b('wdBones','bone','骨架')+(animView?b('pa:key','diamond-plus','设置关键帧'):b('workspace:animation','activity','动画'))+b('workspace:level','mountain','返回关卡'):b('wdMenu:placement','plus','添加')+cmd('wdMenu:levels','layers','关卡','关卡')+b('wdImport','file-up','导入')+sep+b('wdDrawer:tracks','film','序列')+b('wdMenu:cameras','camera','摄像机')+b('wdMenu:light','sun','灯光')+sep+cmd('play','play','播放或暂停关卡','','wdPlay')+cmd('restart','skip-back','重置播放')+b('wdMenu:view','settings','设置')}
  <div class="grow"></div>${local?b('nativeMenu','monitor','UE 5.8'):''}</div>`
  $('#wdFooter').innerHTML=b('wdDrawer:content','folder-open','内容侧滑菜单',drawer==='content'?'blue':'')+sep+b('wdDrawer:log','terminal','输出日志')+sep+`<span>Cmd</span><input id="wdCmd" autocomplete="off" placeholder="输入控制台命令" aria-label="关卡控制台命令"><span class="grow"></span><span id="wdStatus"></span><button id="wdFileState" data-act="localFiles" title="本机工程文件">本机草稿</button>${sep}<span id="wdBackend"></span>`
  api.files?.paint(document)
  $('#wdCmd').onkeydown=ev=>{
   if(ev.key!=='Enter')return
   const s=ev.target.value.trim()
   try{if(s.startsWith('['))apply(JSON.parse(s),'关卡控制台')
    else if(s.startsWith('{'))apply([JSON.parse(s)],'关卡控制台')
    else if(/^add \w+$/.test(s))add(s.slice(4))
    else if(['play','restart','undo','redo','save'].includes(s))run(s)
    else if(s==='stat fps')toast(api.view.info().fps+' fps')
    else {$('#console').value=s;$('#console').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))}
    ev.target.value=''
   }catch(e){toast(e.message)}
  }
 }
 function viewTools(){
  const setup=stage?.manual||{}
  const snapButtons=Object.entries({move:['grid-3x3','移动',''],rotate:['rotate-cw','旋转','°'],scale:['scaling','缩放','']}).map(([k,[i,n,u]])=>cmd('wdSnap:'+k,i,n+'吸附','',setup.snaps?.[k]?'blue':'')+cmd('wdSnapList:'+k,'',n+'吸附步长',snapSizes[k]+u+' ▾')).join('')
  $('#wdTools').innerHTML=`<div class="seg">${cmd('wdMenu:view','menu','视口选项')+b('wdMenu:cameras','box',({perspective:'透视',top:'顶',right:'右',front:'前'})[stage?.view||'perspective']||'摄像机')+b('wdMenu:shading','sun',setup.wire?'线框':'光照')+b('wdMenu:show','','显示')}</div><div class="grow"></div>${mode==='level'?`<div class="seg">${Object.entries(gizmos).map(([k,[i,n]])=>cmd('wdGizmo:'+k,i,n,'',setup.mode===k?'blue':'')).join('')}${sep}${snapButtons+cmd('wdFrame','focus','聚焦选择 F')}</div>`:''}`
  $('#wdCorner').innerHTML=mode==='material'?`<div class="seg">${['sphere','cube','plane','cylinder'].map(k=>cmd('wdShape:'+k,ic(k),actors[k],'',preview===k?'blue':'')).join('')}</div>`:''
 }
 function field(a,k,opts){
  const v=a[k],n=props[k]||transforms[k]||k
  if(v===undefined)return ''
  const key=`data-field="${k}" aria-label="${esc(n)}"`
  return `<div class="wdField"><span title="${esc(n)}">${esc(n)}</span>${opts?`<select ${key}>${options(Object.fromEntries(Object.entries(opts).map(([i,v])=>[i,esc(v)])),v)}</select>`:`<input ${key} type="${k==='color'?'color':typeof v==='number'?'number':typeof v==='boolean'?'checkbox':'text'}" ${typeof v==='boolean'?v?'checked':'':`value="${esc(typeof v==='number'?num(v):v)}"`} step="any">`}${mode==='level'&&Object.hasOwn(animatable,k)?cmd('wdKey:'+k,'diamond-plus','为'+n+'添加关键帧'):''}</div>`
 }
 function properties(a){
  if(!a)return `<p class="wdNote">在大纲中选择 Actor，或从「添加」放置对象。</p>`
  const details=stage?.objects.get(a.id)?.info,mat=Object.fromEntries(w().materials.map(m=>[m.id,m.name]))
  const xyz=(['位置','旋转','缩放']).map((n,i)=>`<div class="wdVector" data-dd-changed="${Object.keys(transforms).slice(i*3,i*3+3).some(k=>a[k]!==+(i===2))}"><span>${n}</span>${Object.keys(transforms).slice(i*3,i*3+3).map(k=>`<label title="${transforms[k]}"><input type="number" aria-label="${transforms[k]}" data-field="${k}" value="${num(a[k])}" step="any"></label>`).join('')}${cmd('wdKeySet:'+i,'diamond-plus','添加'+n+'关键帧')}</div>`).join('')
  const transform=!['post','sky','fog'].includes(a.kind)?group('变换',xyz):''
  const ref=(key,type)=>{
     const params=Object.entries(st.p.userTypes).filter(([,t])=>t===type).map(([k])=>[k,'User.'+k])
     return params.length?field(a,key,{'':'无',...Object.fromEntries(params)}):''
  }
  const picker=primitives.includes(a.kind)||['model','rig','fx'].includes(a.kind)?group('材质',field(a,'material',{'':'原始材质',...mat})+ref('materialParam','MaterialInterface')+ref('assetParam','StaticMesh')+(a.material?b('wdMat:'+a.material,'disc','编辑材质'):field(a,'color'))):''
  const keys=a.kind==='camera'?['fov']:a.kind==='fx'?['size']:primitives.includes(a.kind)&&!a.material?['opacity']:a.kind==='model'||a.kind==='rig'?['wireframe']:[]
  const native=[actorClass(a),...(a.kind==='post'?['PostProcessSettings']:mode==='level'&&!componentOnly?[actorOwner(a)]:[])].map(scope=>dd.render(a,scope,{id:a.id},{search:false,level:true})).join('')
  const special=a.kind==='fx'?b('workspace:niagara','atom','打开 NS_'+st.p.name):a.kind==='camera'?b('wdCam:'+a.id,'camera','锁定到摄像机')+b('wdCopyCamera','focus','从视口设置机位'):''
  const animation=details?group('资产统计',`<div class="wdNote">${details.vertices.toLocaleString()} 顶点　${details.triangles.toLocaleString()} 三角形<br>${details.bones.length} 根骨骼　${details.frames||details.clips.length} ${details.frames?'缓存帧':'段动画'}</div>${mode==='mesh'?'':b('wdModel:'+a.id,'box','打开网格体编辑器')}`)+
    ((details.clips.length||details.frames)?group('动画',field(a,'clip',Object.fromEntries(details.clips.map((c,i)=>[i,c.name+'　'+num(c.duration)+' s']))).repeat(details.clips.length?1:0)+['rate','offset','loop',...(details.frames?['size']:[])].map(k=>field(a,k)).join('')):'')+
    (details.bones.length?group('骨架树',field(a,'skeleton')+details.bones.map(b=>`<div class="wdBone">${icon('bone',13)}${esc(b)}</div>`).join('')):''):''
  return `${sample()?b('wdPlaceSample','plus','添加到当前关卡'):transform}${keys.length||special?group(actors[a.kind],keys.map(k=>field(a,k)).join('')+special):''}${picker}${animation}${native}`
 }
 function components(a){
  if(!a)return ''
  const comp=actorClass(a),hasChild=a.kind!=='post'
  return `<div id="ddObjects" class="scroll"><div class="wdSelected">${icon(ic(a.kind),14)}<input aria-label="Actor 名称" value="${esc(a.name)}" data-field="name">${cmd('wdFocus','focus','定位到此 Actor')}</div><div class="ddTreeLine ${componentOnly?'':'ddSel'}">${hasChild?cmd('wdFoldTree',treeFolded?'chevron-right':'chevron-down','展开或折叠组件树'):''}${cmd('wdObject:actor','box','查看 '+a.name+' 的 Actor 属性',esc(a.name)+' (自身)')}</div>
   ${hasChild&&!treeFolded?`<div class="ddTreeLine ddChild ${componentOnly?'ddSel':''}">${cmd('wdObject:component',ic(a.kind),'仅查看 '+comp+' 属性',esc(comp))}</div>`:''}</div><div id="ddTreeSplit"></div>`
 }
 function inspector(){
  const node=$('#wdInspector'),scroll=$('#wdProps')?.scrollTop||0,listTop=$('#wdTree')?.scrollTop||0
  if(mode==='material'){node.innerHTML=graph.details();dd.refresh();return}
  if(mode==='mesh'){pa.draw();dd.refresh();return}
  const list=level().actors.slice()
  if(sortBy)list.sort((a,b)=>a[sortBy].localeCompare(b[sortBy],'zh-CN',{numeric:true})*sortDirection)
  node.innerHTML=`<div id="wdOut">${title(mode==='mesh'?'box':'list-tree',mode==='mesh'?'资产浏览器':'大纲',cmd('wdMenu:placement','plus','放置 Actor'))}
  <label class="searchline">${icon('search',13)}<input id="wdSearch" placeholder="搜索" aria-label="搜索 Actor" value="${esc(search)}"></label>
  <div class="wdTreeHeader">${[['name','项目标签'],['kind','类型']].map(([key,n])=>`<span><button data-act="wdSort:${key}">${n}${sortBy===key?(sortDirection===1?' ▲':' ▼'):''}</button></span>`).join('')}</div>
  <div id="wdTree" class="scroll"><div class="wdRoot">${icon('chevron-down',13)}${icon('mountain',14)}${esc(level().name)}</div>${list.map(a=>`<div class="wdItem ${a.id===chosen?'active':''}" data-actor="${a.id}" data-actor-kind="${a.kind}">${cmd('wdEye:'+a.id,a.visible?'eye':'eye-off','可见性 '+a.name)}<button data-act="wdSelect:${a.id}">${icon(ic(a.kind),14)}<span>${esc(a.name)}</span><small>${esc(actors[a.kind])}</small></button></div>`).join('')}</div><div class="wdCount">${list.length} 个对象　${actor()?'已选择 1 个':''}</div></div>
  <div id="wdOutSizer"></div><div id="wdDetails">${title('pen-line','细节',cmd('wdDup','copy','复制选中 Actor')+cmd('wdDelete','trash-2','移除选中 Actor'))}${components(actor())}<div class="ddBar"><label class="searchline">${icon('search',13)}<input type="search" id="wdPropFilter" placeholder="搜索" aria-label="搜索细节" value="${esc(propertySearch)}"></label>${dd.tools()}</div><div id="wdProps" class="scroll">${properties(actor())}</div></div>`
  const filterProps=()=>{
    const q=propertySearch.trim().toLowerCase()
    dd.refresh()
    for(const group of $$('#wdProps .wdGroup:not(.ddGroup)')){
      const all=!q||group.querySelector('summary').textContent.toLowerCase().includes(q)
      let hit=all&&!(dd.onlyModified()&&group.querySelector('.wdVector'))
      for(const row of group.querySelectorAll('.wdField,.wdVector')){
        const label=row.textContent+' '+Array.from(row.querySelectorAll('[aria-label]'),e=>e.ariaLabel).join(' ')
        row.hidden=(!all&&!label.toLowerCase().includes(q))||dd.onlyModified()&&row.dataset.ddChanged==='false';if(!row.hidden)hit=true
      }
      group.hidden=!hit;if(q&&hit)group.open=true
    }
  }
  $('#wdPropFilter').oninput=e=>{propertySearch=e.target.value;filterProps()};filterProps()
  if($('#ddTreeSplit'))$('#ddTreeSplit').onpointerdown=()=>drag(e=>{const r=$('#ddObjects').getBoundingClientRect();css('ddTreeHeight',clamp(e.clientY-r.top,30,$('#wdDetails').clientHeight-130)+'px')})
  $('#wdOutSizer').onpointerdown=()=>drag(e=>{const r=node.getBoundingClientRect();css('outHeight',clamp(e.clientY-r.top,140,r.height-115)+'px')})
  $('#wdTree').scrollTop=listTop;$('#wdProps').scrollTop=scroll
  const filter=()=>{for(const row of $$('.wdItem'))row.hidden=!row.textContent.toLowerCase().includes(search.toLowerCase())}
  $('#wdSearch').oninput=e=>{search=e.target.value;filter()};filter()
 }
 const shelf=document.createElement('section');shelf.id='niShelf';shelf.hidden=true;$('#app').append(shelf)
 bindInstance(root,api,graph.current)
 let library,stopShelf
 const initialSection=editorURL.searchParams.get('library')
 if(!window.frameElement&&(initialSection==='masters'||initialSection==='variants'||Object.hasOwn(folders,initialSection))){
  library=shelfState(initialSection);drawer='content'
 }
 async function useVfx(key,action,point){
   const rev=st.rev,m=materialByKey.get(key),spec=m||textureByKey.get(key)
   if(!spec)throw Error('未知特效资源')
   if(action==='download'){
    if(m)throw Error('请选择贴图')
    api.download(spec.name+'.png',new Blob([await bytesFor(key)],{type:'image/png'}))
    return
   }
   const a={op:'vfx',key,target:m?'material':action}
   if(action==='assign')a.actor=actor()?.id
   if(action==='sprite')a.emitter=st.selected
   if(action==='sample'||action==='replace'){
    a.target='sample';a.material=graph.current().id
    if(action==='replace')a.node=library?.node
    else if(point){a.x=point[0];a.y=point[1]}
   }
   const origin=library
   await prepareVfx([a])
   if(origin!==library||st.rev!==rev)throw Error('工程或资源面板已变化，请重新选择')
   apply([a],'使用特效资源 · '+spec.title,rev)
   if(action==='instance'){
    preview=['Shield','Fresnel','Dissolve'].includes(m.parent||key)?'sphere':'plane'
    run('miCreate:'+materialId(key));return
   }
   if(action==='open'){
    preview=['Shield','Fresnel','Dissolve'].includes(m.parent||key)?'sphere':'plane'
    library=null;material=materialId(key);api.dock?.session.edit(material);workspace('material')
   }else{
    toast((action==='sprite'?'已应用到 '+st.e.name+' · ':action==='assign'?'已应用到 '+actor().name+' · ':action==='replace'?'已替换 · ':'已加入工程 · ')+spec.name)
    if(['replace','sample','assign'].includes(action)){drawer='';library=null;sync()}
   }
 }
 function showShelf(panel){
   stopShelf?.();stopShelf=null
   if(library){
    const target=actor()
    stopShelf=renderVfx(panel,library,{mode,menu,run,actor:target&&!sample()&&[...primitives,'model','rig','fx'].includes(target.kind)?target:null,emitter:st.e,graph:graph.current(),render:(el,p)=>stage?.thumbnails.populate(el,p)})
    return
   }
   panel.innerHTML=assetDrawer(st.p)
   panel.querySelector('[data-asset-search]').oninput=e=>{
     for(const el of panel.querySelectorAll('.wdTile'))el.hidden=!el.textContent.toLowerCase().includes(e.target.value.toLowerCase())
   }
   panel.oncontextmenu=e=>{
    const el=e.target.closest('[data-act^="wdMat:"]')
    if(!el)return
    e.preventDefault()
    const id=el.dataset.act.split(':')[1]
    menu([['wdMat:'+id,'disc','打开'],['miCreate:'+id,'plus','创建材质实例'],['miAssign:'+id,'check','应用到选中的关卡对象']],{getBoundingClientRect:()=>({left:e.clientX,top:e.clientY,bottom:e.clientY})})
   }
   requestAnimationFrame(()=>{if(!library&&drawer==='content')stage?.thumbnails.populate(panel,st.p)})
 }
 document.addEventListener('swarmfx-environment-ready',()=>{
   if(stage&&drawer==='content')stage.thumbnails.populate(root.hidden?shelf:$('#wdLower'),library?libraryPreview():st.p)
 })
 let linked=null
 const evaluates=()=>drawer==='tracks'||!!linked
 const sq=levelSequence(api,{level,actor,redraw:lower,pick,stage:()=>stage,keyAction,autoKey:()=>autoKey,toggleAuto:()=>{autoKey=!autoKey}})
 const pa=persona(api,{actor,level,sample,stage:()=>stage,field,properties,change,redraw:sync,anim:()=>animView})
 if(mode==='mesh')pa.enter()
 function lower(){
  const panel=$('#wdLower');root.dataset.drawer=drawer
  panel.hidden=!drawer
  if(drawer==='content'){sq.lock(false);showShelf(panel);return}
  panel.innerHTML=!drawer?'':drawer==='tracks'?sq.draw():`<div class="wdBar">输出日志<div class="grow"></div>${cmd('wdDrawer:none','x','关闭')}</div><div class="scroll wdLog">${[renderError,...st.log.map(l=>l.label)].filter(Boolean).map(v=>'<p>'+esc(v)+'</p>').join('')||'当前会话无变更'}</div>`
  if(drawer==='tracks')sq.bind()
  sq.lock(mode==='level'&&evaluates(),linked?.cutLock)
 }
 function sync(){
  if(drawer!=='content'){stopShelf?.();stopShelf=null;library=null}
  if(!w().materials.some(m=>m.id===material))material=w().materials[0].id
  if(!actor())chosen=level().actors.find(a=>a.kind==='fx')?.id||level().actors[0]?.id||''
  if(mode==='mesh'&&!sample()&&!level().actors.some(a=>a.id===previewId))mode='level'
  root.hidden=mode==='niagara'
  root.dataset.mode=modeName()
  root.toggleAttribute('data-mi',mode==='material'&&!!graph.current().parent)
  if(mode==='mesh'){
   const c=profile.layouts[modeName()].coefficients
   css('paLeft',c[1]*100+'%');css('paRight',c[5]*100+'%');css('paTop',100*c[3]/(c[3]+c[4])+'%');css('paUpper',100*c[6]/(c[6]+c[7])+'%')
  }
  api.dock?.updateTitle()
  document.body.classList.toggle('inWorld',!root.hidden)
  for(const n of $$('#app>header,#app>main,#app>footer,#mobile'))n.inert=!root.hidden
  if(!$('#wdDocTabs'))$('.topRow>div:nth-child(2)').insertAdjacentHTML('beforeend','<div id="wdDocTabs"></div>')
  $('#wdDocTabs').innerHTML=tabs();$('.assetTab').hidden=true
  shelf.hidden=!(root.hidden&&drawer==='content')
  if(!shelf.hidden)showShelf(shelf)
  if(root.hidden)return
  chrome();viewTools();inspector();lower()
  $('#wdGraph').hidden=mode!=='material'
  if(mode==='material')graph.draw()
  stage?.setMode(mode,mode==='material'?graph.renderGraph():null,preview,sample()?specimen:previewId);stage?.select(chosen)
  stage?.previews.set(mode==='material'?graph.current():null,mode==='material'?$$('[data-mn-preview]'):[])
  tick()
 }
 function syncAnimatedFields(){
  if(mode!=='level'||!evaluates()||!level().tracks.length)return
  const tracks=level().tracks.filter(t=>t.id===chosen)
  if(!tracks.length)return
  const now=frameLevel(level(),ui.time).actors.find(a=>a.id===chosen)
  for(const t of tracks){
    const input=$('#wdProps input[data-field="'+t.prop+'"],#wdProps input[data-dd-prop="'+t.prop+'"]')
    if(!input||input===document.activeElement)continue
    const text=String(num(now[t.prop]))
    if(input.value!==text)input.value=text
    input.classList.add('wdAnimated')
    input.title=autoKey?'编辑将在当前帧打键':'序列当前值 · 点击菱形添加关键帧'
  }
 }
 function tick(){
  if(root.hidden)return
  const info=api.view.info(),v=stage?.inspect()
  const fxCount=stage?.manual.showFX?level().actors.filter(a=>a.kind==='fx'&&a.visible).length:0
  $('#wdStatus').textContent=mode==='material'?graph.current().name:mode==='mesh'?actor()?.name||'网格体预览':level().actors.length+' 个 Actor　·　'+((info.count||0)*fxCount).toLocaleString()+' 粒子槽位'
  $('#wdBackend').textContent=v?.backend||'初始化'
  $('#wdHud').textContent=(v?.activeCamera&&mode==='level'?(level().actors.find(a=>a.id===v.activeCamera)?.name||'')+'    ':'')+(v?.backend||'')+'   '+(info.fps||0)+' FPS'
  for(const n of $$('.wdPlay'))n.innerHTML=icon(ui.playing?'pause':'play',16)
 }
 function paint(){
  requestAnimationFrame(paint)
  if(root.hidden||!stage)return
  try{stage.render();$('#wdLoading').hidden=true}
  catch(e){if(renderError!==e.message){renderError=e.message;console.error(e);toast(e.message)}$('#wdLoading').hidden=false;$('#wdLoading').textContent='视口异常　'+e.message;return}
  syncAnimatedFields()
  if(drawer==='tracks'){sq.paint();if(document.body.dataset.pane!=='sequencer')sq.recordFrame()}
  else if(mode==='level'&&linked?.cutLock&&$('#wdCanvas').clientWidth)api.dock.session.frame($('#wdCanvas'))
  if(mode==='mesh')pa.paint()
 }
 async function start(){
  if(started)return
  started=true
  try{
    stage=await createStage(api,$('#wdCanvas'),{transform:(id,v)=>{try{change(v,id)}catch(e){toast(e.message);stage.invalidate()}},pick,loaded:id=>{if(id===chosen)inspector();if(drawer==='tracks')lower()},error:m=>{renderError=m;toast(m)}})
    sync();paint()
  }catch(e){renderError=e.message;$('#wdLoading').textContent='三维视口不可用　'+e.message;console.error(e)}
 }


 function workspace(k){
  const sequence=k==='sequencer'
  if(mode==='mesh')pa.exit()
  animView=k==='animation'
  if(animView)k='mesh'
  if(sequence)k='level'
  if(!['level','niagara','material','mesh','blueprint'].includes(k))throw Error('未知工作区')
  if(k==='blueprint'){k='level';toast('在关卡中预览特效实例。尚未实现蓝图组件编译。')}
  if(k==='mesh'){
    const a=[sample()?null:actor(),...level().actors].find(a=>a&&['rig','model','cache'].includes(a.kind))
    if(!a){previewId='@sample';chosen=specimen.id}
    else previewId=chosen=a.id
  }
  if(sample()&&k!=='mesh')chosen=level().actors.find(a=>a.kind==='fx')?.id||level().actors[0]?.id||''
  componentOnly=false;propertySearch='';mode=k;drawer=sequence?'tracks':'';search='';if(mode==='mesh')pa.enter()
  document.body.classList.remove('boardFull','maximized')
  if(k==='niagara'){api.mobile('overview');api.refresh();api.view.invalidate();return}
  sync();if(stage)stage.home()
 }
 function newAsset(kind){
  const isMat=kind==='mat',copy=kind==='copy'
  modal(isMat?'新建材质':copy?'关卡另存为':'新建关卡',`<label>名称<input name="name" value="${isMat?'M_新材质':'L_新关卡'}" required maxlength="110"></label>${copy?'':isMat?'<label>模板<select name="template"><option value="glow">边缘发光</option><option value="base">基础表面</option></select></label>':'<label>模板<select name="template"><option value="studio">特效预览</option><option value="basic">基础关卡</option><option value="empty">空白关卡</option></select></label>'}`,d=>{
   const id='a'+uid()
   if(isMat){apply([{op:'materialGraph',material:newMaterial(id,d.name,d.template==='glow')}],'创建材质');material=id;workspace('material')}
   else {apply([{op:'level',create:true,id,name:d.name,template:d.template,copy}],'创建关卡');chosen='';workspace('level')}
  },'创建')
 }
 function menus(k){
  const list=keys=>keys.map(key=>['wdAdd:'+key,ic(key),actors[key]])
  return ({
   file:[...api.files.menuItems(),'-',['wdNew:level','file-plus-2','新建关卡　Ctrl+N'],['wdMenu:levels','folder-open','打开关卡'],['wdNew:copy','copy','关卡另存为'],['wdNew:mat','disc','新建材质'],['wdImport','file-up','导入内容或打开工程包'],['wdPack','package','导出含资源的工程包'],['wdScreenshot','camera','保存视口截图']],
   edit:[['undo','undo-2','撤销　Ctrl+Z'],['redo','redo-2','重做　Ctrl+Y'],['wdDup','copy','复制所选　Ctrl+D'],['wdDelete','trash-2','删除所选　Del']],
   window:[['dock','panels-top-left','停靠和独立窗口…'],'-',['workspace:level','mountain','关卡编辑器'],['workspace:niagara','atom','Niagara 系统'],['workspace:material','disc','材质编辑器'],['workspace:mesh','bone','骨骼网格体编辑器'],['workspace:animation','activity','动画编辑器'],['wdDrawer:content','folder-open','内容浏览器'],['wdDrawer:tracks','film','场景序列'],['wdDrawer:log','terminal','输出日志']],
   tools:[['api','braces','自动化接口'],['localIcons','folder-open','加载本机 UE 小图标…'],['localIcons:reset','rotate-ccw','清除本机图标缓存'],'-',['wdImport','database','导入 Houdini 点缓存'],['wdRig','bone','添加骨骼动画样例'],local&&['nativeMenu','monitor','本机 Unreal Editor']],
   actor:[['wdFrame','focus','聚焦所选 F'],['wdDup','copy','复制'],['wdDelete','trash-2','删除'],['wdMenu:placement','plus','放置 Actor']],
   placement:['常用',...list(['fx','camera','post','fog']),['wdRig','bone','骨骼网格体 · 机械翼'],['wdImport','file-up','导入模型或缓存'],'光源',...list(lights),'形状',...list(primitives)],
   light:list([...lights,'fog','post']),
   levels:[['wdNew:level','plus','新建关卡'],['wdNew:copy','copy','复制当前关卡'],'-',...w().levels.map(l=>['wdLevel:'+l.id,mark(l.id===w().level),l.name])],
   cameras:[['wdCam:perspective','box','透视'],['wdCam:top','axis-3d','顶视方向'],['wdCam:front','axis-3d','前视方向'],['wdCam:right','axis-3d','右视方向'],'-',...level().actors.filter(a=>a.kind==='camera').map(a=>['wdCam:'+a.id,'camera',a.name]),['wdAdd:camera','plus','添加电影摄像机']],
   shading:[['wdLit','sun','光照'],['wdWire','grid-2x2','切换线框']],
   show:mode==='material'||mode==='mesh'?[...(mode==='material'&&preview==='plane'&&graph.current().library?[['wdToggle:darkBackdrop',mark(stage?.manual.darkBackdrop),'深色特效背景'],'-']:[]),['wdToggle:environment',mark(stage?.manual.environment),'显示环境'],['wdToggle:floor',mark(stage?.manual.floor),'显示地板']]:[['wdToggle:grid',mark(stage?.manual.grid),'网格'],['wdToggle:helpers',mark(stage?.manual.helpers),'光源和相机图标'],['wdToggle:showFX',mark(stage?.manual.showFX),'粒子系统']],
   view:[['wdFrame','focus','聚焦所选 F'],['wdCam:perspective','rotate-ccw','恢复透视视图'],['wdMenu:show','eye','显示选项'],['wdBackground','palette','环境底色'],['wdScreenshot','camera','保存视口截图']],
   create:[['wdNew:level','mountain','关卡'],['wdNew:mat','disc','材质'],['miCreate','disc','材质实例'],['wdAdd:fx','atom','Niagara 系统实例'],['wdRig','bone','机械翼'],['wdImport','file-up','导入文件']],
   help:[['wdHelp','book-open','关卡操作指南'],['help','atom','Niagara 操作指南'],['api','braces','本机 CLI 与 MCP']]
  })[k]
 }
 function enterAsset(a){
   if(a.kind==='texture'){
    if(mode!=='material')workspace('material')
    if(graph.current().parent){toast('纹理已导入，可在材质实例中选择纹理覆盖');return}
    graph.add('TextureSample',a.id);drawer='';sync();return
   }
   add(a.kind,{asset:a.id,name:a.name,z:160})
 }
 async function ingest(files){
  try{
   const result=await importFiles(files,validate)
   if(result.project){api.newProject(result.project);workspace('level');toast('已载入关卡和资源');return}
   const a=result.asset
   apply([{op:'assetFile',asset:a}],'导入 '+a.name)
   enterAsset(a);toast('已导入 '+a.name)
  }catch(e){toast(e.message);renderError=e.message}
 }
 $('#wdFile').onchange=e=>{if(e.target.files.length)ingest([...e.target.files]);e.target.value=''}
 root.ondragover=e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()}
 root.ondrop=e=>{if(e.dataTransfer.files.length){e.preventDefault();ingest([...e.dataTransfer.files])}}
 root.addEventListener('focusin',e=>{
   if(e.target.classList.contains('wdAnimated')&&ui.playing)api.play(false)
 })
 root.addEventListener('change',e=>{
   const t=e.target,k=t.dataset.field
   if(!k)return
   try{change({[k]:t.type==='checkbox'?t.checked:t.type==='number'||k==='clip'?Number(t.value):t.value})}catch(e){toast(e.message);inspector()}
 })
 root.addEventListener('input',e=>{if(e.target.id==='meshTime')api.seek(+e.target.value)})
 root.addEventListener('dblclick',e=>{
  const row=e.target.closest('[data-actor]')
  if(row){const a=level().actors.find(a=>a.id===row.dataset.actor);if(a.kind==='fx')workspace('niagara');else if(['rig','model','cache'].includes(a.kind))run('wdModel:'+a.id);else stage?.focus(a.id)}
 })
 root.addEventListener('contextmenu',ev=>{
   const row=ev.target.closest('[data-actor]');if(!row||mode!=='level')return
   ev.preventDefault();const r=row.getBoundingClientRect();pick(row.dataset.actor)
   menu([['wdRename','pen-line','重命名   F2'],['wdFrame','focus','聚焦选择   F'],['wdDup','copy','复制   Ctrl+D'],['wdEye:'+chosen,'eye','切换可见性'],['wdDelete','trash-2','删除']],{getBoundingClientRect:()=>r})
 })
 $('#wdVSplit').onpointerdown=()=>drag(e=>root.style.setProperty(root.hasAttribute('data-mi')?'--miWidth':'--wdRight',clamp(root.getBoundingClientRect().right-e.clientX,190,root.clientWidth*.72)+'px'))
 $('#wdHSplit').onpointerdown=()=>drag(e=>root.style.setProperty('--wdBottom',clamp(root.getBoundingClientRect().bottom-e.clientY-27,110,root.clientHeight*.72)+'px'))
 function handle(op,k,x,anchor){
  if(op==='sq'){sq.action(k,x,anchor);return true}
  if(op==='pa'){pa.action(k,x,anchor);return true}
  if(op.startsWith('mg')&&graph.current().parent&&!['mgAssign','mgApply'].includes(op))return true
  if(op.startsWith('mg'))return graph.handle(op,k,x,anchor)
  const a=actor()
  switch(op){
   case 'vfxShelf':case 'vfxSprites':case 'vfxPick':
    library=shelfState(op==='vfxShelf'?'masters':'fire',op==='vfxPick'?k:undefined);drawer='content';sync();break
   case 'vfxBack':library=null;sync();break
   case 'vfxUse':useVfx(k,x).catch(e=>toast(e.message));break
   case 'workspace':workspace(k);break
   case 'wdMenu':menu(menus(k),anchor);break
   case 'wdObject':componentOnly=k==='component';propertySearch='';inspector();$('#wdProps').scrollTop=0;break
   case 'wdFoldTree':treeFolded=!treeFolded;inspector();break
   case 'wdSelect':if(sample())break;if(mode==='mesh'){previewId=k;chosen=k;sync()}else pick(k);break
   case 'miHierarchy':{
    const rows=[],m=graph.current()
    for(let v=m;v;v=w().materials.find(n=>n.id===v.parent))rows.unshift(['wdMat:'+v.id,v===m?'check':'disc',v.name])
    const children=w().materials.filter(n=>n.parent===m.id)
    if(children.length)rows.push('-','子材质实例',...children.map(v=>['wdMat:'+v.id,'disc',v.name]))
    menu(rows,anchor);break
   }
   case 'miCreate':{
    const base=w().materials.find(m=>m.id===(k||material))||w().materials[0]
    const id='mi'+uid(),name='MI_'+base.name.replace(/^(MI|M)_/,'')+'_'+(w().materials.filter(m=>m.parent===base.id).length+1)
    apply([{op:'materialInstance',parent:base.id,id,name}],'创建材质实例')
    material=id;api.dock?.session.edit(id);workspace('material');break
   }
   case 'miAssign':{
    if(!a||![...primitives,'fx','model','rig'].includes(a.kind))throw Error('请先选择网格体或粒子系统')
    change({material:k});toast('已应用到 '+a.name);break
   }
   case 'miReset':apply([{op:'materialOverride',id:material,node:k,reset:true}],'恢复父材质值');break
   case 'wdNew':newAsset(k);break
   case 'wdEye':if(sample()){change({visible:!specimen.visible});break}change({visible:!level().actors.find(i=>i.id===k).visible},k);break
   case 'wdAdd':add(k);break
   case 'wdPlaceSample':{const {id,kind,...values}=specimen;add('rig',{...values,name:'SK_机械翼',z:302});break}
   case 'wdRig':add('rig',{name:'SK_机械翼',z:302});break
   case 'wdDup':if(a){const {id,kind,...v}=a;add(kind,{...v,x:v.x+75,name:v.name+' 副本'},'复制 Actor')}break
   case 'wdDelete':if(sample()){workspace('level');break}if(a){mode='level';apply([{op:'actor',id:a.id,remove:true}],'移除 '+a.name)}break
   case 'wdDrawer':if(k==='none'&&document.body.dataset.pane==='sequencer'){api.dock.closePane();break}drawer=drawer===k||k==='none'?'':k;sync();break
   case 'wdMat':{
    material=k
    const lib=graph.current().library
    if(lib)preview=['Shield','Fresnel','Dissolve'].includes(lib)?'sphere':'plane'
    api.dock?.session.edit(k);workspace('material');break
   }
   case 'wdModel':pick(k);workspace('mesh');break
   case 'wdLevel':apply([{op:'level',id:k}],'切换关卡');workspace('level');break
   case 'wdShape':preview=k;sync();break
   case 'wdAsset':enterAsset(w().assets.find(v=>v.id===k));break
   case 'wdSort':sortDirection=sortBy===k?-sortDirection:1;sortBy=k;inspector();break
   case 'wdRename':{const el=$('#wdProps [data-field="name"]');el?.focus();el?.select();break}
   case 'wdSnap':stage?.snapAxes({[k]:stage.manual.snaps[k]?0:snapSizes[k]});viewTools();break
   case 'wdSnapList':menu(profile.snap[k].map(v=>['wdSnapValue:'+k+':'+v,mark(v===snapSizes[k]),v+({move:' cm',rotate:'°',scale:''})[k]]),anchor);break
   case 'wdSnapValue':snapSizes[k]=+x;stage?.snapAxes({[k]:+x});viewTools();break
   case 'wdCam':if(drawer==='tracks')sq.unlock();stage?.cameraView(k);viewTools();break
   case 'wdCopyCamera':change(stage.placeCamera());break
   case 'wdGizmo':stage?.setGizmo(k);viewTools();break
   case 'wdToggle':if(stage){if(k==='snap')stage.setSnap(!stage.manual.snap);else stage.manual[k]=!stage.manual[k];viewTools()}break
   case 'wdWire':case 'wdLit':if(stage){stage.manual.wire=op==='wdWire'?!stage.manual.wire:false;stage.invalidate();viewTools()}break
   case 'wdBones':if(a?.skeleton!==undefined)change({skeleton:!a.skeleton});else toast('选择带有骨骼的网格体');break
   case 'wdFocus':case 'wdFrame':if(mode==='level'&&a)stage?.focus(a.id);else stage?.home();break
   case 'wdBackground':modal('关卡背景',`<label>颜色<input name="color" type="color" value="${level().background}"></label>`,d=>apply([{op:'level',background:d.color}],'更改背景'));break
   case 'wdAutoKey':autoKey=!autoKey;lower();break
   case 'wdKeySet':case 'wdKey':{
    if(sample())throw Error('请先将预览模型添加到关卡')
    if(!a)throw Error('请先选择 Actor')
    const keys=op==='wdKey'?[k]:Object.keys(transforms).slice(+k*3,+k*3+3)
    const now=frameLevel(level(),ui.time).actors.find(o=>o.id===a.id)||a
    drawer='tracks';apply(keys.map(p=>keyAction(a.id,p,now[p])),'添加关键帧');sync();break
   }
   case 'wdImport':$('#wdFile').click();break
   case 'wdPack':exportPack(st.p).then(data=>api.download(st.p.name+'.flux.zip',data)).catch(e=>toast(e.message));break
   case 'wdScreenshot':stage?.screen();$('#wdCanvas').toBlob(blob=>{if(blob)api.download(level().name+'.png',blob)});break
   case 'wdHelp':modal('关卡与材质编辑',`<p>拖动旋转，相机平移用中键，滚轮缩放。按 Q/W/E/R 选择、移动、旋转、缩放，F 聚焦。变换以厘米和度为单位。人物和模型预览会按包围盒自动归一化。</p><p>在关卡选中对象，点属性旁的菱形添加关键帧。序列中拖动关键帧，右键编辑或删除。通过摄像机菜单切换机位。</p><p>材质图可拖动节点，连接输出和输入，右键断开输入。材质值即时生效。关卡细节的材质槽也可用于粒子实例。</p><p>可拖入 GLB、glTF 及关联文件、FBX、OBJ、STL、PLY、PNG、JPG、WebP、Houdini ASCII 点缓存 .hjson 或 .geo。导出工程包可带走二进制资源。HDA 不会在浏览器执行。</p>`);break
   default:return false
  }
  return true
 }
 function keydown(e){
  if(mode==='niagara'){
   if(e.key==='Escape'&&drawer){drawer='';sync();return true}
   return false
  }
  if(e.target.matches('input,textarea,select,[contenteditable]')){
    if(e.key==='Enter'&&e.target.tagName==='INPUT'&&e.target.id!=='wdCmd'){
      e.preventDefault()
      const el=e.target
      if(el.type==='number'&&el.value!==''&&el.checkValidity())el.dispatchEvent(new Event('change',{bubbles:true}))
      el.blur()
    }
    return true
  }
  try{
   if((mode==='material'&&graph.keyboard?.(e))||(mode==='mesh'&&pa.keyboard(e))||(mode==='level'&&drawer==='tracks'&&sq.keyboard(e))){e.preventDefault();return true}
  }catch(err){toast(err.message);return true}
  const k=e.key.toLowerCase(),ctrl=e.ctrlKey||e.metaKey
  if(k==='escape'){$('#popup').hidden=true;drawer='';stage?.setGizmo('select');sync();return true}
  const act=ctrl?({s:'save',z:e.shiftKey?'redo':'undo',y:'redo',d:'wdDup',n:'wdNew:level',' ':'wdDrawer:content'})[k]:
   mode==='material'?({delete:'mgDelete',f:'mgFit',' ':'mgMenu'})[k]:({f2:'wdRename',q:'wdGizmo:select',w:'wdGizmo:translate',e:'wdGizmo:rotate',r:'wdGizmo:scale',f:'wdFrame',delete:'wdDelete',' ':'play',home:'restart',arrowleft:'back',arrowright:'next'})[k]
  if(act){e.preventDefault();if(!e.repeat||act==='back'||act==='next')run(act)}
  return true
 }
 function resetProject(){
  chosen=level().actors.find(a=>a.kind==='fx')?.id||level().actors[0]?.id||''
  material=w().materials[0].id;preview='sphere';graph.reset()
  propertySearch=search='';componentOnly=autoKey=false
  if(drawer!=='tracks')drawer=''
  if(mode==='mesh'){
   const a=level().actors.find(a=>['rig','model','cache'].includes(a.kind))
   previewId=a?.id||'@sample';chosen=a?.id||specimen.id
  }
  stage?.home()
 }
 return {start,sync,tick,workspace,handle,keydown,resetProject,mode:modeName,dropTexture:(key,point)=>useVfx(key,'sample',point).catch(e=>toast(e.message)),
  timeline:()=>mode==='level'&&drawer==='tracks'?{time:ui.time,playing:ui.playing,cutLock:sq.info().cutLock}:null,
  record:canvas=>{if(mode==='level'&&drawer==='tracks'&&document.body.dataset.pane==='sequencer')sq.recordFrame(canvas)},
  followTime:()=>{
   const state=mode==='level'&&drawer!=='tracks'?api.dock?.session.timeline():null
   const reset=!!state!==!!linked||state?.cutLock!==linked?.cutLock
   linked=state
   if(reset)sq.lock(mode==='level'&&evaluates(),state?.cutLock)
   if(!state)return false
   const changed=ui.playing!==state.playing
   ui.time=state.time;ui.playing=state.playing
   if(changed)api.controls()
   return true
  },selection:()=>({actor:chosen,material}),
  follow:id=>{if(id&&id!==chosen&&mode==='level'&&level().actors.some(a=>a.id===id))pick(id,true)},
  followMaterial:id=>{if(id&&id!==material&&w().materials.some(m=>m.id===id)){material=id;if(mode==='material')sync()}},animate:dt=>{if(mode==='mesh')pa.advance(dt)},animationPlayback:opts=>mode==='mesh'?pa.playback(opts):null,advance:dt=>mode==='mesh'||(mode==='level'&&drawer==='tracks'&&sq.advance(dt)),screen:()=>!root.hidden&&stage?stage.screen():null,info:()=>({...stage?.inspect(),mode:modeName(),graph:mode==='material'?graph.inspect():undefined,sequence:drawer==='tracks'?sq.info():undefined,animation:mode==='mesh'?pa.info():undefined,selected:chosen,material,drawer,error:renderError,animatedValues:Object.fromEntries((drawer==='tracks'?level().tracks:[]).filter(t=>t.id===chosen).map(t=>[t.prop,frameLevel(level(),ui.time).actors.find(a=>a.id===chosen)[t.prop]]))})}
}
