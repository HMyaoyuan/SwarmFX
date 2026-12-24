import {$,esc,icon,cmd,options} from './ui.js'
import {ownsParameter} from './user-schema.js'
import {compileModule,stages,examples,availableWrites,scriptOps,typeMap} from './modules.js'
import {uid} from './model.js'
export function scratchPad(api){
 const {st,apply,ui,toast,download,upload}=api
 let draft=null,original='',dirty=false,wire=null
 const current=()=>st.p.library.find(m=>m.id===draft?.id)
 const title={particleUpdate:'粒子波动',particleSpawn:'径向初速度',emitterUpdate:'脉冲生成率',emitterSpawn:'初始半径',systemSpawn:'系统时钟',systemUpdate:'系统脉冲'}
 function create(stage='particleUpdate'){
   draft={id:'fx_'+uid(),name:title[stage],stage,source:examples[stage]};original='';dirty=true
 }
 function setDef(def){draft={...def};original=JSON.stringify(def);dirty=false}
 function sync(){
   if(!$('#fxSource'))return
   Object.assign(draft,{name:$('#fxName').value,source:$('#fxSource').value,stage:$('#fxStage').value})
   if($('#fxBothStages').checked){
    const scope=draft.stage.replace(/Spawn|Update/,'')
    draft.usages=[scope+'Spawn',scope+'Update']
   }else delete draft.usages
   dirty=JSON.stringify(draft)!==original
 }
 function open(def,stage){
   wire=null
   if(def)setDef(def);else if(!draft&&!stage&&st.p.library.length)setDef(st.p.library[0]);else if(stage||!draft)create(stage)
   ui.scratch=true;ui.library=false
   if(innerWidth<=840)api.mobile('overview')
   api.refresh()
 }
 function graph(){
   const out=$('#fxFlow')
   if(!out)return
   try{
     const parsed=compileModule(draft,st.p)
     const pin=(v,output)=>`<button type="button" data-act="${output?'fxDest':'fxOrigin'}:${esc(v)}" title="${output?'选择写入目标':'选择输入，随后点击 Map Set 连接'} ${esc(v)}" class="${wire===v?'blue':''}" draggable="true" data-pin="${esc(v)}"><i></i>${esc(v)}</button>`
     const get=Array.from(new Set([...Object.keys(parsed.params).map(k=>'Module.'+k),...parsed.refs]))
     out.innerHTML=`<div class="mapNode mapIn"><b>Input Map</b><span>Parameter Map</span></div><div class="mapNode get"><b>Map Get</b>${get.filter(k=>!k.startsWith('Local.')).map(v=>pin(v,false)).join('')||'<span>常量</span>'}</div><div class="mapNode calc"><b>${esc(draft.name)}</b>${parsed.lines.map(a=>`<button data-act="goLine:${a.line}" title="${esc(a.source)}">ƒ　${esc(a.source)}</button>`).join('')}</div><div class="mapNode set"><b>Map Set</b>${[...new Set(parsed.lines.filter(l=>!l.target.startsWith('Local.')).map(l=>l.target))].map(v=>pin(v,true)).join('')}</div><div class="mapNode mapOut"><b>Output Module</b><span>${stages[draft.stage]}</span></div>`
     $('#fxMessage').textContent=(dirty?'尚未应用　':'已应用　')+parsed.lines.length+' 条写入 · '+Object.keys(parsed.params).length+' 个输入'
     $('#fxMessage').className='valid'
     return parsed
   }catch(err){$('#fxMessage').className='invalid';$('#fxMessage').textContent=err.message;out.innerHTML=`<span class="invalid">${esc(err.message)}</span>`}
 }
 function draw(){
   if(!draft)create()
   if(!dirty&&current())setDef(current())
   const scroll=$('#fxFlow')?.scrollLeft||0
   const node=$('#board')
   node.innerHTML=`<div class="scratchTools">${cmd('fxNew','plus','新建模块')}<select id="fxLibrary" aria-label="暂存区模块">${!current()?'<option value="">新模块草稿</option>':''}${options(Object.fromEntries(st.p.library.map(m=>[m.id,m.name])),draft.id)}</select>
    ${cmd('fxApply','check','编译并应用模块','应用','blue')+cmd('fxMount','link','再添加一个模块实例')+cmd('fxExport','file-down','导出模块')+cmd('fxImport','file-up','导入模块')+cmd('fxDelete','trash-2','删除模块及所有引用')+cmd('boardFull','maximize-2','展开或还原暂存区')}</div>
    <div id="fxFlow" class="scroll"></div>
    <div class="scratchTools"><input id="fxName" aria-label="模块名称" value="${esc(draft.name)}" maxlength="60"><select id="fxStage" aria-label="模块阶段">${options(stages,draft.stage)}</select><label class="fxUsage" title="同时允许拖到所属范围的生成和更新阶段"><input type="checkbox" id="fxBothStages" ${draft.usages?.some(s=>s!==draft.stage)?'checked':''}>生成和更新</label>${cmd('fxTemplate','file-code','载入此阶段的示例','示例')}</div>
    <div class="scratchTools">${cmd('fxInput','plus','新增可覆盖输入','输入')+cmd('fxGet','database','插入读取参数','Map Get')+cmd('fxSet','pen-line','追加参数写入','Map Set')+cmd('fxFunc','square-function','插入内置函数','函数')+cmd('fxHelp','circle-help','语法帮助')}</div>
    <textarea id="fxSource" aria-label="模块源码" autocomplete="off" spellcheck="false" wrap="off">${esc(draft.source)}</textarea><div id="fxMessage"></div>`
   $('#fxFlow').ondragstart=ev=>{const src=ev.target.closest('.get [data-pin]');if(src){wire=src.dataset.pin;ev.dataTransfer.setData('text/plain',wire)}}
   $('#fxFlow').ondragover=ev=>{if(ev.target.closest('.set [data-pin]'))ev.preventDefault()}
   $('#fxFlow').ondrop=ev=>{
     const target=ev.target.closest('.set [data-pin]')
     if(!target)return
     ev.preventDefault()
     const path=ev.dataTransfer.getData('text/plain')
     if(!Object.hasOwn(typeMap(st.p),path)&&path!==wire)return
     wire=path;api.run('fxDest:'+target.dataset.pin)
   }
   $('#fxLibrary').onchange=ev=>{const d=st.p.library.find(m=>m.id===ev.target.value);if(d)open(d)}
   $('#fxSource').onkeydown=e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();api.run('fxApply')}}
   for(const k of ['#fxSource','#fxStage','#fxName','#fxBothStages'])$(k).oninput=()=>{sync();graph()}
   graph();$('#fxFlow').scrollLeft=scroll
 }
 function mount(def,save=false){
   const host=def.stage.startsWith('system')?'system':st.selected
   const target=host==='system'?st.p:st.e
   const prev=target.scripts.find(a=>a.script===def.id)
   const actions=save?[{op:'defineModule',module:def}]:[]
   if(!save||!prev)actions.push({op:'instance',script:def.id,id:host,instance:uid()})
   apply(actions,save?'编译并应用 '+def.name:'添加模块实例 '+def.name)
   setDef(st.p.library.find(m=>m.id===def.id))
   ui.inspection=host==='system'?'system':'emitter'
   api.refresh();api.workbench.focusInstance(def.id)
   toast(save?'已编译并应用到'+(host==='system'?'系统':st.e.name):'已新增实例')
 }
 function insert(text,atEnd=false){
   const el=$('#fxSource')
   if(!el)return
   el.focus()
   if(atEnd)el.setSelectionRange(el.value.length,el.value.length)
   el.setRangeText(text,el.selectionStart,el.selectionEnd,'end')
   sync();graph()
 }
 function handle(op,k,x){
  if(!op.startsWith('fx')&&op!=='insertPin'&&op!=='goLine')return false
  switch(op){
   case 'fxOrigin':{
    wire=wire===k?null:k;graph()
    if(wire)$('#fxMessage').textContent='已选择 '+k+'，点击 Map Set 目标连接'
    break
   }
   case 'fxDest':{
    if(!wire){insert(k);break}
    const from=wire;wire=null
    api.modal('连接参数',`<p>${esc(from)} → ${esc(k)}</p><label>运算<select name="op">${options({'=':'替换','+=':'相加','*=':'相乘','-=':'相减'},'=')}</select></label><label>读取表达式<input name="expression" required value="${esc(from)}"></label><p>新语句追加到当前模块末尾。可以在这里编辑分量或加入函数。</p>`,d=>{
      const source=draft.source+'\n'+k+' '+d.op+' '+d.expression
      compileModule({...draft,source},st.p)
      draft.source=source;dirty=true;draw()
    },'连接')
    break
   }
   case 'fxNew':api.menu(Object.entries(stages).map(([stage,name])=>['fxCreate:'+stage,'file-plus-2',name]));break
   case 'fxCreate':open(null,k);break
   case 'fxOpen':open(st.p.library.find(m=>m.id===k));break
   case 'fxApply':if(!draft){open();break}sync();if(!compileModule(draft,st.p))break;mount(draft,true);break
   case 'fxMount':if(!current()||dirty)throw Error('请先应用草稿');mount(current());break
   case 'fxTemplate':draft.source=examples[draft.stage];dirty=true;draw();break
   case 'fxDelete':{
    if(!current()){create();draw();break}
    const id=draft.id
    api.modal('删除 '+draft.name,'<p>将同时移除系统和发射器上的全部实例。可撤销。</p>',()=>{apply([{op:'deleteModule',script:id}],'移除模块');create();draw()},'删除')
    break
   }
   case 'fxExport':compileModule(draft,st.p);download(draft.name+'.module.json',{version:1,type:'module',module:draft});break
   case 'fxImport':upload('.json',str=>{const m=JSON.parse(str).module;compileModule(m,st.p);draft={...m,id:'fx_'+uid()};dirty=true;draw()});break
   case 'fxInput':api.modal('添加模块输入','<label>输入名称<input name="key" required pattern="[A-Za-z_][A-Za-z0-9_]*" value="Strength"></label><label>默认值，向量用逗号分隔<input name="val" value="1"></label>',d=>{
     const nums=d.val.split(',').map(Number);if(nums.length>4||!nums.every(Number.isFinite))throw Error('请填写 1–4 个数值')
     draft.source='input '+(nums.length===1?'float':'vec'+nums.length)+' '+d.key+' = '+nums.join(', ')+'\n'+draft.source
     dirty=true;draw()
   });break
   case 'fxGet':{
    const scope=draft.stage.replace(/Spawn|Update/,'')
    const names=Object.keys(typeMap(st.p)).filter(a=>!(scope!=='particle'&&a.startsWith('Particles.')||scope==='system'&&a.startsWith('Emitter.')))
    for(const m of draft.source.matchAll(/input\s+\w+\s+(\w+)\s*=/g))names.unshift('Module.'+m[1])
    api.menu(names.map(v=>['insertPin:'+v,'dot',v]));break
   }
   case 'fxSet':{
    const scope=draft.stage.replace(/Spawn|Update/,'')
    api.menu([...availableWrites[scope],...Object.keys(typeMap(st.p)).filter(k=>ownsParameter(st.p,k,scope)||scope==='system'&&k.startsWith('User.'))].map(v=>['fxWrite:'+v,'dot',v]));break
   }
   case 'fxWrite':insert('\n'+k+' = '+k,true);break
   case 'fxFunc':api.menu(scriptOps.map(k=>['insertPin:'+k+'()','square-function',k]));break
   case 'goLine':{const el=$('#fxSource'),a=el.value.split('\n'),offset=a.slice(0,+k-1).join('\n').length+(+k>1?1:0);el.focus();el.setSelectionRange(offset,offset+a[+k-1].length);break}
   case 'insertPin':insert(k);break
   case 'fxHelp':api.modal('Scratch Pad · Module',`<p>选择执行阶段，在下方编写受限的参数表达式。或用上方的 Map Get、Map Set 选择参数。选择 Map Get 端口再点击 Map Set 端口即可连接，或把左侧参数拖到 Map Set。点击公式可定位到对应行。</p><pre>${esc(examples.particleUpdate)}</pre><p>用 let float V = 1 声明 Local.V。Particles.Custom0 到 Custom3 可在同一粒子的生成和更新阶段间共享向量。支持 float、vec2/3/4、xyzw 与 rgba 分量，算术、比较和 select(条件, 真值, 假值)。用 // 写注释。每个模块最多 32 条写入、16 个输入。</p><p>按 Ctrl + Enter 应用。首次应用会自动挂到当前对象，选择面板可独立覆盖各个输入。修改后会更新引用该模块的全部实例。不能直接运行原生 HLSL。</p><p>${scriptOps.join('　')}</p>`);break
   default:return false
  }
  return true
 }
 return {open,draw,handle,insert,get dirty(){return dirty},reset(){draft=null;dirty=false}}
}
