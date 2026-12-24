import {curveTypes,userChannels,curveLabels,arrayTypes,objectTypes,objectChoices,elementWidth,elementType,enumTypes,defaultUser,userFields,names,general} from './user-schema.js'
import {layerCurveUsers} from './layer-review.js'
import {stackCurves} from './stack-curves.js'
import {scoreAction} from './niagara-search.js'
import {inputChild,replaceChild,uniformKeys,allocateChannel,snapshotInput,pasteInput} from './links.js'
import {$,$$,cmd,icon,options,esc,precision,miniCurve} from './ui.js'
import {fields,emitter,inputKeys} from './model.js'
import {initialValues,fieldLabels,functions,safePath,readLink,dim,inferred,userKinds,timingLimits,counts,evalInput} from './links.js'
import {typeMap,compileModule} from './modules.js'
import {defaults} from './pipeline.js'
import {clamp,clone} from './math.js'
const nsLabels={System:'系统',Emitter:'发射器',Particles:'粒子',User:'用户',Engine:'引擎'}
const origin=emitter(),formulaNames=Object.keys(functions)
const typeColor={int:'#13998a',bool:'#990000',float:'#92e029',color:'#6487ff',vec2:'#e0ca20',vec3:'#ffcc20',vec4:'#ffcc20',position:'#f6bd1b',quat:'#bd91fc'}
const tag=(path)=>{
 const [ns,...rest]=path.split('.')
 return '<small class="niTag n'+ns+'">'+esc(nsLabels[ns])+'</small><span>'+esc(rest.join('.'))+'</span>'
}
const str=n=>Number.isInteger(n)?n+'.0':String(+n.toFixed(6))
const input=(k,name,v,index=0,attr='',type='float')=>`<input class="spinBox" type="number" step="any" aria-label="${esc(name)}" title="${esc(name)}" data-num="${esc(k)}" data-component="${index}" value="${type==='int'?v:str(v)}" style="--stripe:${typeColor[type]||typeColor.float}" ${attr}>`
const components=(k,name,v,type='float')=>{
 if(type==='bool')return `<input type="checkbox" data-num="${esc(k)}" aria-label="${esc(name)}" ${v?'checked':''}>`
 if(!Array.isArray(v))return input(k,name,v,0,'',type)
 const labels=type==='color'?'RGBA':'XYZW'
 return '<div class="niVec">'+v.map((a,i)=>input(k,name+' '+(labels[i]||i),a,i,'',type)).join('')+'</div>'
}
const valueOf=(e,key)=>Object.hasOwn(timingLimits,key)?e.timing[key]:Object.hasOwn(initialValues,key)?e.initial[key]??initialValues[key]:e[key]
const labelOf=(e,k)=>k==='radius'?({sphere:'Sphere Radius',ring:'Ring Radius',galaxy:'Ring Radius',cone:'Cone Radius',box:'Box Size'})[e.shape]||'Radius':k==='width'&&e.shape==='sphere'?'Sphere Surface Distribution':fieldLabels[k]||k
const dimOf=key=>dim(initialValues[key])
const fnName=b=>b?.mode==='function'?b.fn:({random:'Random Range Float',curve:'Float from Curve',expression:'表达式',graph:'动态输入节点图',variable:'系统变量'})[b?.mode]
export function parameterEditor(api,revealNamespace){
 const {ui,st,apply,menu,run,toast}=api
 const inline=stackCurves(api)
 let selected='',activeDrag='',userQuery='',pinCopy
 const live=()=>api.live?.emitters.find(e=>e.id===st.selected)
 const host=()=>ui.inspection==='system'?st.p:st.e
 const hostId=()=>ui.inspection==='system'?'system':st.selected
 const source=pin=>{
   const [key,...path]=pin.split('|'),e=st.e
   let instance,inputName,root,scope,v,n,def,caption
   if(key==='module'){
     instance=path.shift();inputName=path.shift()
     const ins=host().scripts.find(a=>a.id===instance)
     const script=st.p.library.find(m=>m.id===ins.script),compiled=compileModule(script,st.p)
     const fallback=compiled.params[inputName],values=ins.inputs[inputName]||fallback
     scope=compiled.scope;n=fallback.length;caption=inputName;v=n===1?values[0]:values
     root=ins.links?.[inputName]?{mode:'parameter',path:ins.links[inputName]}:ins.bindings?.[inputName]
   }else{
     root=e.bindings[key];scope=uniformKeys.includes(key)?'emitter':'particle';v=valueOf(e,key);n=dimOf(key);caption=labelOf(e,key)
   }
   let b=root
   for(const part of path){
     if(!b)throw Error('输入已变化 '+pin)
     const child=inputChild(b,part)
     if(b.mode==='random'){
       caption=part==='lo'?'Minimum':'Maximum';def=part==='lo'?0:1
     }else if(b.mode==='array'){
       caption='Index';def=0
     }else if(b.mode==='curve'){
       caption=part==='index'?'CurveIndex':'Scale Curve'
       def=part==='index'?{mode:'parameter',path:scope==='particle'?'Particles.NormalizedAge':scope==='system'?'System.NormalizedLoopAge':'Emitter.NormalizedLoopAge'}:1
     }else{
       caption=part;def=functions[b.fn][part]
     }
     n=def?.mode?1:dim(def)
     b=child?.mode?child:null
     v=b?(def?.mode?0:def):(child??(def?.mode?0:def))
   }
   return {key,path,sub:path[0],instance,inputName,name:caption,b,root,v,n,scope,def}
 }
 const assign=(pin,b,v,extra=[])=>{
   const {key,sub,name,instance,inputName,root,path,def}=source(pin)
   const actions=[...extra]
   if(key==='module'){
     const value=sub?replaceChild(root,path,b??v??clone(def)):b
     const linked=value?.mode==='parameter'
     const link={op:'instance',id:hostId(),instance,links:{[inputName]:linked?value.path:null},bindings:{[inputName]:linked?null:value??null}}
     if(!sub&&v!==undefined)link.inputs={[inputName]:[v].flat()}
     actions.push(link)
   }else if(sub){
     actions.push({op:'bind',key,value:replaceChild(root,path,b??v??clone(def))})
   }else{
     actions.push({op:'bind',key,value:b})
     if(v!==undefined)actions.push(Object.hasOwn(initialValues,key)?{op:'initial',key,value:v}:Object.hasOwn(timingLimits,key)?{op:'timing',values:{[key]:key==='kill'?!!v:v}}:{op:'set',values:{[key]:v}})
   }
   apply(actions,'修改 '+name)
 }
 const reset=pin=>{
   const {key,sub,name,instance}=source(pin)
   if(sub){assign(pin,null);return}
   if(key==='module'){apply([{op:'instance',id:hostId(),instance,reset:name}],'重置 '+name);return}
   assign(pin,null,Object.hasOwn(initialValues,key)?null:Object.hasOwn(timingLimits,key)?defaults[key]:key==='rate'?1:origin[key])
 }
 const pathList=pin=>{
   const {n,scope,key}=source(pin),map=typeMap(st.p),out=[]
   for(const path of Object.keys(map)){
     if(safePath(path,map,n,scope,key!=='module'))out.push(path)
     if(n===1&&map[path]>1&&safePath(path,map,map[path],scope,key!=='module')){
       const names=st.p.userTypes[path.slice(5)]==='color'||path==='Particles.Color'?'rgba':'xyzw'
       for(let i=0;i<map[path];i++)out.push(path+'.'+names[i])
     }
   }
   return out
 }
 const curveLabel=(key,n)=>n===1?'Float':key==='initialColor'?'Color':n===3?'Vector':'Vector'+(n===2?'2D':'4')
 const control=(pin,{label='',toggle='',disabled=false,flat=false}={})=>{
   const {b,v,key,name,sub,n,def}=source(pin)
   label||=name
   const title=esc(label+' · '+(sub?name:fields[key]?.[0]||name)),mode=b?.mode
   const type=sub?inferred(v):key==='kill'?'bool':key==='initialColor'?'color':fields[key]?.[3]===1&&key!=='rate'?'int':inferred(v)
   const fn=mode==='array'?b.fn+' · '+b.path:mode==='curve'?curveLabel(key,n)+' from Curve':fnName(b)
   const value=mode==='parameter'?cmd('pinLocate:'+pin,'',b.path,tag(b.path),'niLinked'):b?cmd('pinExpand:'+pin,'square-function',fn,'<span>'+esc(fn)+'</span>','niFunction'):components(pin,label,v,type)
   const changed=key==='module'||(sub?JSON.stringify(b??v)!==JSON.stringify(def):b||Object.hasOwn(initialValues,key)&&Object.hasOwn(st.e.initial,key)||Object.hasOwn(fields,key)&&v!==(key==='rate'?1:origin[key])||Object.hasOwn(timingLimits,key)&&v!==defaults[key])
   let nested=''
   if(b&&!ui.fold['pin_'+pin]){
    if(mode==='random'){
      nested=control(pin+'|lo')+control(pin+'|hi')
      if(key!=='life')nested+='<div class="niParam"><div class="niRowTitle"><span title="Evaluation Type">Evaluation Type</span></div><div class="niValue"><select aria-label="Evaluation Type" data-evaluation="'+esc(pin)+'">'+options({once:'Spawn Only',frame:'Every Frame'},b.everyFrame?'frame':'once')+'</select></div><i></i>'+(b.everyFrame?cmd('pinEval:'+pin,'rotate-ccw','重置 Evaluation Type'):'')+'</div>'
      if(source(pin).scope==='emitter'&&key!=='life')nested+='<div class="niParam"><div class="niRowTitle"><span title="Recalculate Random Each Loop">Recalculate Random Each Loop</span></div><div class="niValue"><input type="checkbox" aria-label="Recalculate Random Each Loop" data-recalc="'+esc(pin)+'" '+(b.recalculate?'checked':'')+'></div></div>'
    }
    if(mode==='array')nested=cmd('pinLocate:'+pin,'database',b.path,tag(b.path),'diArrayName')+(b.fn==='Get'?control(pin+'|index'):'')
    if(mode==='curve'){
      const label=curveLabel(key,n),keys=b.channels||[b.channel]
      const index=b.index!=null?control(pin+'|index'):''
      const shared=keys[0]?.startsWith('User.')?keys[0].split('.').slice(0,2).join('.'):''
      nested=(shared?cmd('pinLocate:'+pin,'database',shared,tag(shared),'diArrayName'):'')+inline.row(pin,keys,label)+(index)+(b.scale==null?'':control(pin+'|scale'))
    }
    if(mode==='function')nested=Object.keys(b.args).map(arg=>arg==='Float Selection Array'?'<label class="niArray">'+arg+'<input data-array="'+esc(pin)+'" value="'+esc(b.args[arg].join(', '))+'"></label>':control(pin+'|'+arg)).join('')
    if(mode==='expression')nested='<input class="niExpr" data-expr="'+esc(pin)+'" aria-label="表达式" value="'+esc(b.expr)+'">'
   }
   const expandable=b&&!['parameter','variable','graph'].includes(mode)
   return '<div class="niParam '+(disabled?'dimmed':'')+' '+(flat?'flat':'')+'" data-pin="'+esc(pin)+'" title="'+title+'"><div class="niRowTitle">'+toggle+(expandable?cmd('pinExpand:'+pin,ui.fold['pin_'+pin]?'chevron-right':'chevron-down','折叠或展开动态输入','','pinArrow'):'')+'<span>'+esc(label)+'</span></div>'+
    '<div class="niValue" '+(disabled?'inert':'')+'>'+value+'</div>'+cmd('pinMenu:'+pin,'chevron-down',label+' 动态输入','','pinMenu',disabled?'disabled':'')+(changed?cmd('pinReset:'+pin,'rotate-ccw','重置 '+label,'','pinReset',disabled?'disabled':''):'<i></i>')+'</div>'+(nested?'<div class="niNested" '+(disabled?'inert':'')+'>'+nested+'</div>':'')
 }
 function parameter(path,d,ref){
   const user=path.startsWith('User.'),attr=st.p.parameters[path],type=user?st.p.userTypes[path.slice(5)]:attr?attr.type:/ExecutionState|LoopCount|NumParticles|RandomSeed|TickCount|UniqueID/.test(path)?'int':d===1?'float':'vec'+d
   const title=path+' · '+userKinds[type]?.[0]+'\n读取 '+(ref?.reads.join('，')||'0')+'\n写入 '+(ref?.writes.join('，')||'0')
   return `<button data-act="param:${esc(path)}" class="paramRow ${selected===path?'picked':''}" draggable="true" data-path="${esc(path)}" title="${esc(title)}"><i style="background:${typeColor[type]||'#89bcef'}"></i>${tag(path)}${user||attr?'':icon('lock',11)}<em><b>${ref?.reads.length||0}</b> | <strong>${ref?.writes.length||0}</strong></em></button>`
 }
 function userRow(k,v,leftPanel=false){
    const type=st.p.userTypes[k],desc=userKinds[type][0],fields=userFields(type,v)
    const path='User.'+k
    const folded=ui.fold['value_'+k]!==false
    let value=arrayTypes[type]||objectTypes[type]||curveTypes[type]?'':fields.length?cmd('userFold:'+k,folded?'chevron-right':'chevron-down','展开 '+k,esc(desc),'userRecord'):enumTypes[type]?'<select aria-label="'+esc(k)+'" data-user-enum="'+esc(k)+'">'+options(enumTypes[type],v)+'</select>':components('user|'+k,k,v,type)
    let entries=''
    if(curveTypes[type]){
      value=cmd('userFold:'+k,folded?'chevron-right':'chevron-down','展开 '+k,esc(desc),'userRecord')
      if(!folded){
        const pin=(leftPanel?'leftUser|':'rightUser|')+k
        const users=layerCurveUsers(st.p),targets=userChannels(k,type).flatMap(channel=>users.get(channel)||[])
        const links=targets.map(({host,instance,pin,label,enabled})=>{
         const title=host+'/'+instance+' · '+label+'.'+pin
         return cmd('pick:'+host+':script-'+instance,'link-2',title,esc(label+' · '+pin),enabled?'':'muted')
        })
        entries='<div class="niUserCurve" data-owner="'+esc(path)+'">'+inline.row(pin,userChannels(k,type),curveLabels[type])+(links.length?'<div class="layerUsers"><small>使用此曲线的模块</small>'+links.join('')+'</div>':'')+'</div>'
      }
    }
    if(objectTypes[type])value='<select aria-label="'+esc(k)+'" data-resource="'+esc(k)+'">'+options(objectChoices(type,st.p.production),v)+'</select>'
    if(arrayTypes[type]){
      const width=elementWidth(type),count=v.length/width
      value=cmd('userFold:'+k,folded?'chevron-right':'chevron-down','展开 '+k,esc(desc)+' ('+count+')','userRecord')+cmd('arrayAdd:'+k,'circle-plus','添加数组元素')
      if(!folded)for(let i=0;i<count;i++){
        const fields=v.slice(i*width,(i+1)*width).map((a,j)=>type==='ArrayBool'?'<input type="checkbox" aria-label="'+esc(k)+' '+i+'" data-num="user|'+esc(k)+'" data-component="'+i+'" '+(a?'checked':'')+'>':input('user|'+k,k+' '+i+' '+j,a,i*width+j,'',elementType(type))).join('')
        entries+='<div class="niUser niEntry" data-path="'+esc(path)+'"><span>['+i+']</span><div class="niValue">'+fields+'</div>'+cmd('arrayRemove:'+k+':'+i,'trash-2','删除数组元素 '+i)+'</div>'
      }
    }
    const name='<button class="niUserName" data-path="'+esc(path)+'" data-act="param:'+esc(path)+'" draggable="true" title="'+esc(path)+' · '+desc+' · F2 重命名">'+esc(k)+'</button>'
    const row='<div class="niUser '+(selected===path?'picked':'')+'" data-path="'+esc(path)+'">'+name+'<div class="niValue">'+value+'</div>'+(ui.userOrder?cmd('userStep:'+k+':-1','chevron-up','上移 '+k)+cmd('userStep:'+k+':1','chevron-down','下移 '+k):cmd('userActions:'+k,'ellipsis','用户参数操作 '+k))+'</div>'
    const children=folded?'':fields.map(f=>'<div class="niUser niSubUser" data-path="'+esc(path)+'"><span draggable="true" title="'+esc(path+'.'+f.name)+'" data-path="'+esc(path+'.'+f.name)+'">'+esc(f.name)+'</span><div class="niValue"><div class="niVec">'+f.value.map((v,i)=>input('user|'+k,k+' '+f.name+(f.n>1?' '+'XYZW'[i]:''),v,f.index+i,'',f.integer?'int':'float')).join('')+'</div></div></div>').join('')
    return row+children+entries
 }
 function userPanel(node,tabs){
    const old=node.querySelector('.paramBody')?.scrollTop||0
    node.innerHTML=tabs+'<label class="searchline">'+icon('search',14)+'<input id="findUser" placeholder="搜索" aria-label="搜索用户参数" value="'+esc(userQuery)+'"></label><div class="paramBody scroll">'+
    '<div class="nsTitle"><span>用户参数</span><div class="grow"></div>'+cmd('userSort','list-tree','编辑层级','编辑层级',ui.userOrder?'blue':'')+cmd('userNew','plus','添加用户参数')+'</div>'+Object.entries(st.p.user).map(([k,v])=>userRow(k,v,true)).join('')+'</div>'
    const filter=()=>{userQuery=$('#findUser').value;for(const el of node.querySelectorAll('.niUser,.niUserCurve'))el.hidden=!(el.dataset.path||el.dataset.owner).toLowerCase().includes(userQuery.toLowerCase())}
    $('#findUser').oninput=filter;filter();node.querySelector('.paramBody').scrollTop=old
 }
 function rename(path){
   const [ns,k]=path.split('.'),user=ns==='User'
   if(!user&&!Object.hasOwn(st.p.parameters,path))return
   const row=$$('[data-path]').find(el=>el.dataset.path===path&&el.matches('button')&&el.getClientRects().length)
   if(!row)return
   const box=document.createElement('input')
   box.className='niRename';box.value=k;box.setAttribute('aria-label','参数名称')
   row.replaceWith(box);box.scrollIntoView({block:'nearest'});box.focus();box.select()
   let cancel=false
   box.onkeydown=ev=>{
    ev.stopPropagation()
    if(ev.key==='Escape'){cancel=true;box.blur()}
    if(ev.key==='Enter'){ev.preventDefault();box.blur()}
   }
   box.onblur=()=>{
    if(!box.isConnected)return
    const raw=box.value.trim(),next=raw.startsWith(ns+'.')?raw.slice(ns.length+1):raw
    if(cancel||k===next){box.replaceWith(row);return}
    try{selected=ns+'.'+next;apply([user?{op:'user',name:k,rename:next}:{op:'attribute',path,rename:next}],'重命名 '+k)}
    catch(err){toast(err.message);selected=path;box.replaceWith(row)}
   }
 }
 const unique=base=>{const names=Object.keys(st.p.user).map(n=>n.toLowerCase());let k=base,i=1;while(names.includes(k.toLowerCase()))k=base+'_'+i++;return k}
 function create(type,copy,ns='User',inTree=false){
   const base=copy||'New'+(names[type]||type)
   if(inTree)revealNamespace(ns)
   if(ns!=='User'){
     const paths=Object.keys(typeMap(st.p)).concat(Object.keys(st.p.parameters)).map(k=>k.toLowerCase())
     let path=ns+'.'+base,i=1
     while(paths.includes(path.toLowerCase()))path=ns+'.'+base+'_'+i++
     selected=path
     apply([{op:'attribute',path,type,value:copy?st.p.parameters[ns+'.'+copy].value:defaultUser(type)}],'新建 '+ns+' 属性')
     rename(path);return
   }
   const key=unique(base)
   const v=copy?clone(st.p.user[copy]):defaultUser(type)
   selected='User.'+key;userQuery='';if(!inTree)ui.leftTab='user'
   apply([{op:'user',name:key,type,value:v}],'新建用户参数')
   rename(selected)
 }
 function contextMenu(path,el){
   const user=path.startsWith('User.'),k=path.slice(5),v=live()?._vars?.[path]
   selected=path
   if(Object.hasOwn(st.p.parameters,path)){
     menu([path,v?'当前值　'+v.map(x=>precision(x)).join(', '):'逐粒子读取',['attrRename:'+path,'pencil','重命名　F2'],['attrCopy:'+path,'copy','创建副本　Ctrl+D'],['copyPath:'+path,'link','复制引用'],['pinScratch:'+path,'file-code','在暂存区中插入'],['attrDelete:'+path,'trash-2','删除　Delete']],el);return
   }
   menu([path,v?'当前值　'+v.map(x=>precision(x)).join(', '):'逐粒子读取',user&&['userEdit:'+k,'pen-line','编辑值'],user&&['renameParam:'+k,'pencil','重命名　F2'],user&&['copyParam:'+k,'copy','创建副本　Ctrl+D'],['copyPath:'+path,'link','复制引用'],['pinScratch:'+path,'file-code','在暂存区中插入'],user&&['userTrack:'+k,'diamond-plus','添加序列轨道'],user&&['userDel:'+k,'trash-2','删除　Delete']],el)
 }

 function chooser(groups,el,wide=false){
   const popup=$('#popup')
   const tree=(name,items,open=false)=>`<details class="pinCategory" ${open?'open':''}><summary>${icon('chevron-right',12)}${esc(name)}</summary>${items.filter(Boolean).map(a=>Array.isArray(a[1])?tree(...a):`<button data-act="${esc(a[0])}" data-label="${esc(a[1])}" data-search="${esc(a[3]||'')}">${esc(a[1])}<small>${esc(a[2]||'')}</small></button>`).join('')}</details>`
   popup.innerHTML=`<div class="pinChooser ${wide?'wide':''}">${wide?'<div class="libTitle">源过滤<div class="grow"></div>库过滤</div><div class="libFilters"><button data-origin="all">显示所有</button><button data-origin="Niagara">Niagara</button><button data-origin="User">Game</button><button data-origin="Plugins">Plugins</button><button data-origin="Local">Developer</button><label><input type="checkbox" checked id="libraryFilter">仅库</label></div>':''}<label class="searchline">${icon('search',14)}<input id="pinQuery" aria-label="搜索输入" placeholder="搜索" autocomplete="off"></label><div class="scroll pinTree">${groups.map(g=>tree(...g)).join('')}</div></div>`
   popup.hidden=false
   const pos=()=>{
     const rect=el?.getBoundingClientRect?.()||{left:innerWidth*.5,top:130,bottom:150,right:innerWidth*.5}
     popup.style.left=clamp(wide?rect.right-popup.offsetWidth:rect.left,5,innerWidth-popup.offsetWidth-5)+'px'
     popup.style.top=clamp(rect.bottom+popup.offsetHeight>innerHeight&&rect.top>popup.offsetHeight?rect.top-popup.offsetHeight:rect.bottom,5,innerHeight-popup.offsetHeight-5)+'px'
   }
   const q=$('#pinQuery')
   let filter='all'
   const rows=$$('.pinTree button')
   const categories=$$('.pinTree details')
   for(const d of categories){d.dataset.open=+d.open;d.ontoggle=()=>{if(q.isConnected)pos()}}
   const update=()=>{
     const lib=$('#libraryFilter')?.checked
     let best=null,highest=-1
     for(const b of rows){
       const cath=[]
       for(let d=b.parentElement;d?.matches('details');d=d.parentElement)cath.unshift(d.firstElementChild.textContent.trim())
       const score=scoreAction(q.value,b.dataset.label,b.dataset.search,cath,b.dataset.act.startsWith('newType:')?names[b.dataset.act.split(':')[1]]||'':'')
       const tag=b.querySelector('small')?.textContent
       b.hidden=score===null||filter!=='all'&&filter!==tag||lib&&tag==='Local'
       if(!b.hidden&&score>highest){best=b;highest=score}
       b.classList.remove('hi')
     }
     for(const d of categories){
       d.hidden=!d.querySelector('button:not([hidden])')
       d.open=q.value||filter!=='all'?!d.hidden:!!+d.dataset.open
     }
     if(q.value)best?.classList.add('hi')
     pos()
     if(q.value)best?.scrollIntoView({block:'nearest'})
   }
   for(const b of $$('.libFilters button'))b.onclick=()=>{filter=b.dataset.origin;if(filter==='Local')$('#libraryFilter').checked=false;for(const el of $$('.libFilters button'))el.classList.toggle('on',el===b);update();q.focus()}
   if($('#libraryFilter'))$('#libraryFilter').onchange=update
   q.oninput=update
   q.onkeydown=ev=>{
     ev.stopPropagation()
     if(ev.key==='Escape'){popup.hidden=true;el?.focus();return}
     const visible=rows.filter(b=>!b.hidden&&b.getClientRects().length),i=visible.findIndex(b=>b.classList.contains('hi'))
     if(ev.key==='Enter'){ev.preventDefault();visible[Math.max(0,i)]?.click()}
     if(['ArrowDown','ArrowUp'].includes(ev.key)){
       ev.preventDefault();const j=clamp(i+(ev.key==='ArrowUp'?-1:1),0,visible.length-1)
       visible[i]?.classList.remove('hi');visible[j]?.classList.add('hi');visible[j]?.scrollIntoView({block:'nearest'})
     }
   }
   update();q.focus()
 }
 function choices(pin,el){
   const {n,scope,key,sub,b}=source(pin)
   const param=pathList(pin),canBind=source(pin).path.length<12,simple=n===1&&canBind
   const linked=Object.keys(nsLabels).map(ns=>[ns,param.filter(v=>v.startsWith(ns+'.')).map(v=>['pinLink:'+pin+':'+v,v,ns==='User'?'User':'Niagara'])]).filter(g=>g[1].length)
   const candidates=formulaNames.map((name,i)=>[i,name]).filter(([,name])=>simple).map(([i,name])=>['pinFn:'+pin+':'+i,name,'Niagara'])
   if(canBind&&n>1&&!sub)candidates.push(['pinCurve:'+pin,curveLabel(key,n)+' from Curve','Niagara'])
   const data=Object.entries(st.p.userTypes).filter(([,type])=>arrayTypes[type]&&canBind).flatMap(([name,type])=>['Get','Length','LastIndex'].filter(fn=>(fn==='Get'?elementWidth(type):1)===n).map(fn=>['pinArray:'+pin+':'+fn+'|'+name,fn+' · User.'+name,'User',arrayTypes[type]]))
   for(const [name,type] of Object.entries(st.p.userTypes)){
     const di=curveTypes[type]
     if(canBind&&di&&di.fields.length===n&&(!sub||n===1))data.push(['pinSharedCurve:'+pin+':'+name,di.sample+' · User.'+name,'User',di.title+' '+di.exposed])
   }
   const groups=[]
   if(candidates.length)groups.push(['Suggested',candidates.slice(0,10),true])
   groups.push(['General',[
     linked.length&&['Link Inputs',linked],data.length&&['数据接口',data],['创建',[['pinPromote:'+pin,'从新用户参数读取','User','User Parameter']]],
     candidates.length&&['动态输入',candidates],['pinLocal:'+pin,'新本地值','Niagara','New Local Value'],simple&&key!=='module'&&['pinExpr:'+pin,'新表达式','Niagara','New Expression'],simple&&!sub&&key!=='module'&&['pinGraph:'+pin,'动态输入节点图','Local'],
     b&&['pinReset:'+pin,'重置为默认值','Niagara']
   ],true])
   chooser(groups,el,true)
 }
 const setCurve=pin=>{
    const {n,scope,key}=source(pin)
    const system=scope==='system',pool=system?st.p.systemCurves:st.e.curves
    const reserved=new Set()
    const keys=Array.from({length:n},(_,i)=>allocateChannel(pin+(n===1?'':'_'+'xyzw'[i]),pool,reserved,system))
    const extra=keys.map(k=>({op:'curve',key:k,value:{points:[[0,1],[1,0]],type:'linear',source:'age',wrap:'clamp',cycles:1,reverse:false}}))
    const index={mode:'parameter',path:scope==='particle'?'Particles.NormalizedAge':scope==='system'?'System.NormalizedLoopAge':'Emitter.NormalizedLoopAge'}
    ui.fold['pin_'+pin]=false
    inline.clear(pin)
    assign(pin,{mode:'curve',...(n===1?{channel:keys[0]}:{channels:keys}),index,...(n===4||key==='initialColor'?{}:{scale:1})},undefined,extra)
 }
 function userEdit(k){
   ui.leftTab='user';userQuery='';run('leftTab:user')
   const el=$$('#left .niUser').find(el=>el.dataset.path==='User.'+k)
   el?.scrollIntoView({block:'nearest'});el?.querySelector('input')?.focus();el?.querySelector('input[type=number]')?.select()
 }
 function handle(op,k,x,anchor){
   if(inline.handle(op,k,x,anchor))return true
   switch(op){
   case 'pinCurve':setCurve(k);break
   case 'pinEval':assign(k,{...source(k).b,everyFrame:false});break
   case 'param':
    if(ui.scratch)return false
    selected=k;for(const el of $$('[data-path]'))el.classList.toggle('picked',el.dataset.path===k)
    if(k.startsWith('User.')&&ui.leftTab==='user')userEdit(k.slice(5))
    break
   case 'userNew':case 'namespaceAdd':{
     const ns=op==='namespaceAdd'?k:'',act=t=>'newType:'+t+(ns?':'+ns:''),user=!ns||ns==='User'
     const aliases={float:'Float',int:'Integer Int',bool:'Boolean',color:'Linear Color',position:'Position',vec3:'Vector3',vec2:'Vector2',vec4:'Vector4',quat:'Quaternion'}
     const list=general.map(t=>[act(t),userKinds[t][0],'',t+' '+(aliases[t]||names[t]||'')])
     const enums=Object.keys(enumTypes).map(t=>[act(t),t,'','Enum'])
     const arrays=Object.keys(arrayTypes).map(t=>[act(t),arrayTypes[t],'',t+' 数组 '+(({ArrayFloat:'浮点数组',ArrayFloat3:'向量数组',ArrayBool:'布尔数组',ArrayColor:'颜色数组',ArrayPosition:'位置数组'})[t]||'')])
     const curves=Object.entries(curveTypes).map(([t,di])=>[act(t),di.title,'',di.exposed+' '+t+' 曲线 '+({Curve:'浮点',ColorCurve:'颜色',VectorCurve:'向量',Vector2DCurve:'二维向量',Vector4Curve:'四维向量'})[t]])
     const objects=Object.entries(objectTypes).map(([t,[name]])=>[act(t),name,'',t])
     chooser([['新建',[['枚举',enums],user&&['数据接口',[...arrays,...curves].sort((a,b)=>a[1].localeCompare(b[1],'en'))],['通用',list],user&&['Object',objects]]]],anchor);break
   }
   case 'newType':create(k,null,x||'User',!!x);break
   case 'attrRename':rename(k);break
   case 'attrCopy':create(st.p.parameters[k].type,k.split('.')[1],k.split('.')[0],true);break
   case 'attrDelete':{
     const refs=counts(st.p,null)[k]
     if(refs?.reads.length||refs?.writes.length)throw Error('属性仍在使用，请先解除引用　'+[...refs.reads,...refs.writes].join('、'))
     apply([{op:'attribute',path:k,remove:true}],'删除 '+k);break
   }
   case 'userEdit':userEdit(k);break
   case 'userActions':contextMenu('User.'+k,anchor);break
   case 'pinSharedCurve':{
     const {scope,n}=source(k),type=st.p.userTypes[x],keys=userChannels(x,type)
     const index={mode:'parameter',path:scope==='particle'?'Particles.NormalizedAge':scope==='system'?'System.NormalizedLoopAge':'Emitter.NormalizedLoopAge'}
     ui.fold['pin_'+k]=false;inline.clear(k)
     assign(k,{mode:'curve',...(n===1?{channel:keys[0]}:{channels:keys}),index,...(type==='ColorCurve'?{}:{scale:1})});break
   }
   case 'pinArray':{
     const [fn,name]=x.split('|')
     assign(k,{mode:'array',fn,path:'User.'+name,index:0});break
   }
   case 'arrayAdd':case 'arrayRemove':{
     const type=st.p.userTypes[k],value=clone(st.p.user[k]),width=elementWidth(type)
     if(op==='arrayAdd')value.push(...[defaultUser(elementType(type))].flat())
     else value.splice(+x*width,width)
     ui.fold['value_'+k]=false
     apply([{op:'user',name:k,type,value}],'更改数组元素');break
   }
   case 'userFold':ui.fold['value_'+k]=ui.fold['value_'+k]===false;api.refresh();break
   case 'userSort':ui.userOrder=!ui.userOrder;api.refresh();break
   case 'userStep':{
      const order=Object.keys(st.p.user),i=order.indexOf(k),j=i+Number(x)
      if(i>=0&&j>=0&&j<order.length){order.splice(j,0,...order.splice(i,1));apply([{op:'userOrder',names:order}],'用户参数排序')}
      break
   }
   case 'userTrack':if(dim(st.p.user[k])!==1)throw Error('请使用标量创建此轨道');run('seqNew:user:'+k);break
   case 'renameParam':rename('User.'+k);break
   case 'copyParam':create(st.p.userTypes[k],k);break
   case 'userDel':{
     const refs=counts(st.p,null)['User.'+k]
     if(refs?.reads.length||refs?.writes.length)throw Error('参数仍在使用，请先解除引用　'+[...refs.reads,...refs.writes].join('、'))
     apply([{op:'user',name:k,remove:true}],'删除用户参数');break
   }
   case 'bind':case 'pinMenu':choices(k,anchor);break
   case 'pinLink':assign(k,{mode:'parameter',path:x});break
   case 'pinLocate':{
      const b=source(k).b,path=b.path||b.channel||b.channels?.[0]
      if(path.startsWith('User.')){if(path.split('.').length>2)ui.fold['value_'+path.split('.')[1]]=false;userEdit(path.split('.')[1])}
      else{run('leftTab:parameters');const el=$('#findParam');el.value=path;el.oninput();el.focus()}
      break
   }
   case 'pinLocal':{
     const {b,v}=source(k);let current=v
     if(b?.mode==='parameter'&&live()?._vars&&!b.path.startsWith('Particles.')){
       const val=readLink(live()._vars,b.path);current=val.length===1?val[0]:val
     }
     assign(k,null,current);break
   }
   case 'pinPromote':{
     const {name,v,key}=source(k),base=name.replace(/[^\p{L}\d_]/gu,'')||'Value',id=unique(/^\d/.test(base)?'New'+base:base)
     const type=key==='initialColor'?'color':key==='kill'?'bool':inferred(v)
     assign(k,{mode:'parameter',path:'User.'+id},undefined,[{op:'user',name:id,value:v,type}]);userEdit(id);break
   }
   case 'pinExpand':ui.fold['pin_'+k]=!ui.fold['pin_'+k];api.renderRight();break
   case 'pinReset':reset(k);break
   case 'pinFn':{
      const fn=formulaNames[+x],{v}=source(k)
      if(fn==='Float from Curve'){setCurve(k);break}
      if(fn==='Random Range Float'){assign(k,{mode:'random',lo:0,hi:1,recalculate:source(k).scope==='emitter',everyFrame:false});break}
      const args=clone(functions[fn]);if('A'in args&&!Array.isArray(args.A))args.A=v
      assign(k,{mode:'function',fn,args});break
   }
   case 'pinExpr':assign(k,{mode:'expression',expr:'input'});break
   case 'pinGraph':ui.graphTarget=k;assign(k,{mode:'graph'});run('tab:nodes');break
   case 'pinCopy':pinCopy=snapshotInput(source(k),source(k).scope==='system'?st.p.systemCurves:st.e.curves);break
   case 'pinPaste':{
     const dest=source(k)
     if(!pinCopy||pinCopy.n!==dest.n)throw Error('输入类型不匹配')
     const sys=dest.scope==='system'
     const {b,v,actions}=pasteInput(pinCopy,k,sys?st.p.systemCurves:st.e.curves,sys)
     inline.clear(k);assign(k,b,b?undefined:v,actions);break
   }
   case 'pinUse':assign(k,{mode:'parameter',path:selected});break
   default:return false
   }
   return true
 }
 function editNumber(t){
   const k=t.dataset.num,index=+t.dataset.component||0,user=k.startsWith('user|'),name=k.slice(5)
   const v=user?st.p.user[name]:source(k).v
   const value=t.type==='checkbox'?+t.checked:t.valueAsNumber
   if(!Number.isFinite(value))throw Error('请输入数值')
   const next=Array.isArray(v)?v.map((a,i)=>i===index?value:a):value
   if(user)apply([{op:'user',name,value:next}],'修改 User.'+name)
   else assign(k,null,next)
 }
 function mount(){
   const root=$('#right'),left=$('#left')
   inline.mount(root);inline.mount(left)
   const attempt=fn=>{try{fn()}catch(e){toast(e.message);api.refresh()}}
   // SNumericEntryBox commits on enter/focus loss, and reverts on Escape.
   // Autofill and accessibility clients may emit input without an ensuing change.
   const original=new WeakMap(),dirty=new WeakSet()
   const editable=t=>t.matches('input.spinBox,input[data-di-field],input[data-array],input[data-expr]')
   document.addEventListener('focusin',({target:t})=>{if(editable(t))original.set(t,t.value)})
   document.addEventListener('input',({target:t})=>{if(editable(t))dirty.add(t)})
   document.addEventListener('change',({target:t})=>dirty.delete(t),true)
   const finish=t=>{
     if(t.isConnected&&dirty.has(t)){
       dirty.delete(t)
       if(t.value!==original.get(t))t.dispatchEvent(new Event('change',{bubbles:true}))
     }
   }
   document.addEventListener('focusout',({target:t})=>{if(editable(t))finish(t)})
   document.addEventListener('keydown',ev=>{
     const t=ev.target
     if(!editable(t)||ev.isComposing||!['Enter','Escape'].includes(ev.key))return
     ev.preventDefault();ev.stopPropagation()
     if(ev.key==='Escape'){dirty.delete(t);t.value=original.get(t)??t.defaultValue}
     else finish(t)
     t.blur()
   },true)
   document.addEventListener('change',ev=>{
     const t=ev.target
     if(t.dataset.num&&t.isConnected)attempt(()=>editNumber(t))
     if(t.dataset.resource)attempt(()=>apply([{op:'user',name:t.dataset.resource,value:t.value}],'修改资源引用'))
     if(t.dataset.userEnum)attempt(()=>apply([{op:'user',name:t.dataset.userEnum,value:+t.value}],'修改枚举值'))
     if(t.dataset.evaluation)attempt(()=>assign(t.dataset.evaluation,{...source(t.dataset.evaluation).b,everyFrame:t.value==='frame'}))
     if(t.dataset.recalc)attempt(()=>assign(t.dataset.recalc,{...source(t.dataset.recalc).b,recalculate:t.checked}))
     if(t.dataset.array)attempt(()=>{const value=clone(source(t.dataset.array).b);value.args['Float Selection Array']=t.value.split(/[,，]/).map(Number);assign(t.dataset.array,value)})
     if(t.dataset.expr)attempt(()=>assign(t.dataset.expr,{mode:'expression',expr:t.value}))
   })
   document.addEventListener('pointerdown',ev=>{
     const t=ev.target
     if(!t.matches('.spinBox')||ev.button!==0)return
     const k=t.dataset.num,start=t.valueAsNumber,step=fields[k]?.[3]??(k.startsWith('user|')&&st.p.userTypes[k.slice(5)]==='int'?1:.01)
     let sliding=false
     const client=ev.clientX
     const preview=!k.includes('|')&&Object.hasOwn(fields,k)
     api.drag(e=>{
        if(!t.isConnected||!sliding&&Math.abs(e.clientX-client)<3)return
        sliding=true
        const scale=e.shiftKey?10:e.ctrlKey?.1:1,delta=(e.clientX-client)*step*scale
        let value=+(start+delta).toFixed(5)
        if(fields[k])value=clamp(value,fields[k][1],fields[k][2])
        if(step===1)value=Math.round(value)
        t.value=value
        if(preview)api.preview(em=>em[k]=value)
     },()=>{
       if(!sliding)return
       if(preview)api.endPreview('调整 '+k)
       else if(t.isConnected)attempt(()=>editNumber(t))
     })
   })
   left.addEventListener('dragstart',e=>{
     const row=e.target.closest('[data-path]');activeDrag=row?.dataset.path||''
     if(!activeDrag)return
     e.dataTransfer.setData('text/plain',activeDrag);e.dataTransfer.effectAllowed='copyLink'
     for(const el of $$('.niParam:not(.dimmed)'))if(pathList(el.dataset.pin).includes(activeDrag))el.classList.add('niAccept')
   })
   const clear=()=>{activeDrag='';for(const el of $$('.niAccept,.niOver'))el.classList.remove('niAccept','niOver')}
   document.addEventListener('dragend',clear)
   root.addEventListener('dragover',ev=>{
     const dest=ev.target.closest('[data-pin]')
     if(activeDrag&&dest){ev.preventDefault();ev.dataTransfer.dropEffect=dest.classList.contains('niAccept')?'link':'none';dest.classList.add('niOver')}
   })
   root.addEventListener('dragleave',ev=>ev.target.closest('[data-pin]')?.classList.remove('niOver'))
   root.addEventListener('drop',ev=>{
     const dest=ev.target.closest('[data-pin]')
     if(!dest||!activeDrag)return
     ev.preventDefault()
     const path=activeDrag,pin=dest.dataset.pin,allow=dest.classList.contains('niAccept');clear()
     if(!allow){toast('类型或作用域不兼容');return}
     attempt(()=>assign(pin,{mode:'parameter',path}))
   })
   left.addEventListener('contextmenu',ev=>{
      const r=ev.target.closest('[data-path]');if(!r)return
      ev.preventDefault();contextMenu(r.dataset.path,r)
   })
   left.addEventListener('dblclick',ev=>{
      const path=ev.target.closest('[data-path]')?.dataset.path
      if(path?.startsWith('User.')&&!ev.target.matches('input'))userEdit(path.slice(5))
   })
   left.addEventListener('keydown',ev=>{
     const path=ev.target.closest('[data-path]')?.dataset.path
     const attr=Object.hasOwn(st.p.parameters,path)
     if(!attr&&!path?.startsWith('User.')||ev.target.matches('input,select,textarea'))return
     const op=ev.key==='F2'?attr?'attrRename':'renameParam':ev.key==='Delete'?attr?'attrDelete':'userDel':ev.ctrlKey&&ev.key.toLowerCase()==='d'?attr?'attrCopy':'copyParam':''
     if(op){ev.preventDefault();ev.stopPropagation();run(op+':'+(attr?path:path.slice(5)))}
   })
   root.addEventListener('contextmenu',ev=>{
      const el=ev.target.closest('[data-pin]');if(!el)return
      ev.preventDefault()
      const k=el.dataset.pin,allow=selected&&pathList(k).includes(selected)
      menu([source(k).name,['pinMenu:'+k,'chevron-down','赋值…'],allow&&['pinUse:'+k,'link','链接到 '+selected],['pinCopy:'+k,'copy','复制'],pinCopy&&['pinPaste:'+k,'clipboard','粘贴'],['pinLocal:'+k,'unlink','转换为本地值'],['pinReset:'+k,'rotate-ccw','重置为默认值']],el)
   })
 }
 function tick(){
    for(const el of $$('.niLinked')){
     if(el.closest('[hidden]'))continue
     const path=source(el.closest('[data-pin]').dataset.pin).b?.path
     if(!path||path.startsWith('Particles.')||!live()?._vars)continue
     try{el.title=path+' = '+readLink(live()._vars,path).map(precision).join(', ')}catch{el.title=path}
    }
 }
 return {mount,handle,tick,control,parameter,userPanel,userRow,channel:key=>inline.row('track_'+key,[key],'Float')}
}
