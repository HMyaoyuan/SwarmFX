import {fields,groups,enums,channels,dynamic,assets,has,colorOK} from './model.js'
import {ops,sources,expression,gradient,rgbHex,clone,clamp} from './math.js'
import {esc,$,$$,icon,cmd,options,grad,precision} from './ui.js'
import {catalog} from './actions.js'

export const input=(k,label,v,t='text',attr='')=>`<label>${esc(label)}<input type="${t}" name="${k}" value="${esc(v)}" ${attr}></label>`
export const choose=(k,label,list,v)=>`<label>${esc(label)}<select name="${k}">${options(list,v)}</select></label>`
const number=(k,label,v,min=-100,max=100)=>input(k,label,v,'number',`step="any" min="${min}" max="${max}" required`)
const targetOpts=Object.fromEntries(dynamic.map(k=>[k,fields[k][0]]))
const funcTips='age 是归一化年龄，time 是秒数，system 是播放进度，input 是基础值，variable 是系统变量，seed 是分段随机数。'
const fnList=()=>`<details><summary>${icon('chevron-right')}函数库 · ${Object.keys(ops).length} 个函数</summary><p>${Object.entries(ops).map(([k,n])=>k+'('+Array.from({length:n},(_,i)=>'abcde'[i]).join(',')+')').join(' · ')}</p></details>`
export function dialogs(api){
 const {st,ui,apply,run,ed,modal,toast,view,upload,download}=api
 const close=()=>$('#dialog').close()
 function show(op,k,x){
  const p=st.p,e=st.e,c=e.curves[ui.channel]
  switch(op){
  case 'system':case 'time':{
   modal('工程与播放设置',input('name','工程名称',p.name,'text','maxlength="60" required')+`<div class="row">${number('time','当前时间（秒）',precision(ui.time),0,60)+number('duration','总时长（秒）',p.duration,1,60)}</div>`+
   input('background','视口底色',p.background,'color')+number('variable','系统变量 variable',p.variable)+number('quality','粒子采样比例',p.quality,.1,1)+`<p>调低比例可减少 GPU 占用，范围为 0.1 到 1。${esc(view.info().reason||'')}</p>`,d=>{
    const dur=+d.duration
    const a=[{op:'system',values:{name:d.name,duration:dur,background:d.background,variable:+d.variable,quality:+d.quality}}]
    for(const v of p.emitters)if(v.end===p.duration)a.push({op:'set',id:v.id,values:{end:dur}})
    apply(a,'工程设置');if(Math.abs(+d.time-atOpen)>.0006)api.seek(+d.time)
   });const atOpen=ui.time;break
  }
  case 'rename':modal('发射器名称',input('name','名称',p.emitters.find(v=>v.id===k).name,'text','required maxlength="60"'),d=>apply([{op:'set',id:k,values:{name:d.name}}],'重命名发射器')||true);break
  case 'search':{
   modal('搜索参数',input('q','参数或模块名称','')+'<div id="match"></div>')
   const q=$('[name=q]')
   function update(){
    const s=q.value.toLowerCase()
    $('#match').innerHTML=Object.entries(groups).flatMap(([key,[label,ic,ks]])=>{
      const names=ks.map(v=>fields[v]?.[0]||enums[v]?.[0]||v)
      return [label,key,...names,...ks].join(' ').toLowerCase().includes(s)?[cmd('found:'+key,ic,label,esc(label)+(e.modules.includes(key)?'':' · 添加模块'),'choice')]:[]
    }).join('')||'<p>没有匹配项</p>'
   }
   q.oninput=update;update();q.focus();break
  }
  case 'found':close();run((e.modules.includes(k)?'go:':'attach:')+k);break
  case 'history':modal('操作历史',`<p>最近的操作排在上面。可通过 Ctrl Z 和 Ctrl Shift Z 逐步撤销或重做。</p>${st.log.map(v=>`<div class="logItem">${esc(v.time)}　${esc(v.label)}</div>`).join('')||'<p>本次打开后还没有编辑。</p>'}`);break
  case 'palette':{
    const stops=clone(e.palette)
    modal('颜色渐变',`<div id="gradientPreview" style="border-radius:6px;height:42px"></div><div id="stops"></div>${cmd('extraStop','plus','添加色标','添加色标','outlined')}<p>位置以粒子年龄、距离、随机值或系统时间为依据，取值范围为 0 到 1。</p>`,
      ()=>{apply([{op:'gradient',stops}],'修改渐变')},'应用')
    function update(){
      $('#gradientPreview').style.background=grad({palette:[...stops].sort((a,b)=>a[0]-b[0])})
    }
    function list(){
      $('#stops').innerHTML=stops.map(([a,b],i)=>`<div class="gradientRow" style="margin:7px 0"><input type="color" title="颜色" value="${b}"><input type="range" min="0" max="1" step=".001" value="${a}"><input type="number" min="0" max="1" step="any" value="${a}"><button type="button" class="ib" title="删除色标">${icon('trash-2')}</button></div>`).join('')
      $$('.gradientRow').forEach((el,i)=>{
        const [color,slider,pos]=el.querySelectorAll('input')
        color.oninput=()=>{stops[i][1]=color.value;update()}
        slider.oninput=()=>{stops[i][0]=+slider.value;pos.value=slider.value;update()}
        pos.oninput=()=>{stops[i][0]=+pos.value;slider.value=pos.value;update()}
        el.querySelector('button').onclick=()=>{if(stops.length>2){stops.splice(i,1);list()}}
      });update()
    }
    $('[data-act=extraStop]').onclick=ev=>{
      ev.stopPropagation();stops.sort((a,b)=>a[0]-b[0]);let i=0
      for(let j=1;j<stops.length-1;j++)if(stops[j+1][0]-stops[j][0]>stops[i+1][0]-stops[i][0])i=j
      const a=precision((stops[i+1][0]+stops[i][0])*.5)
      stops.splice(i+1,0,[a,rgbHex(gradient(stops,a))]);list()
    };list();break
  }
  case 'plugins':{
    modal('函数插件',`<p>将共享表达式保存到工程，在不同发射器上复用。导入和导出使用 JSON，插件仅能调用内置运算。</p>${p.plugins.map((m,i)=>`<div class="row">${cmd('usePlugin:'+i,'play',m.name,esc(m.name),'outlined')+cmd('dropPlugin:'+i,'trash-2','移除插件')}</div>`).join('')}<div class="row">${cmd('loadPlugins','upload','导入插件','导入','outlined')+cmd('savePlugins','download','导出插件','导出','outlined')}</div><hr>${input('name','新插件名称','呼吸脉冲','text','required maxlength="40"')+choose('target','目标属性',targetOpts,'size')}<textarea name="expr" required spellcheck="false">input * (1 + 0.5 * sin(3 * time + age * pi))</textarea><p>${funcTips}</p>${fnList()}`,d=>{
     apply([{op:'install',...d},{op:'bind',key:d.target,value:{mode:'expression',expr:d.expr}}],'保存并应用函数插件');toast('已应用到'+fields[d.target][0])
    },'保存并应用');break
  }
  case 'usePlugin':{const m=p.plugins[+k];apply([{op:'bind',key:m.target,value:{mode:'expression',expr:m.expr}}],'应用插件 '+m.name);close();break}
  case 'dropPlugin':apply([{op:'uninstall',name:p.plugins[+k].name}],'删除函数插件');show('plugins');break
  case 'savePlugins':download('flux.functions.json',p.plugins);break
  case 'loadPlugins':upload('.json',s=>{const a=JSON.parse(s);apply(a.map(({name,target,expr})=>({op:'install',name,target,expr})),'导入函数插件');show('plugins')});break
  case 'newNode':{
    const add=[...sources,...Object.keys(ops)]
    modal('添加函数节点',input('filter','搜索函数','')+`<select name="op" size="9" style="height:206px;background-image:none"></select><p>拖动节点右侧的输出端，连接到下一个节点左侧的输入端。设置输出节点后点击“绑定输出”。</p>`,d=>{
      if(!d.op)throw Error('请选择节点类型')
      const scroll=$('.graphScroll')
      ed.graphEdit(g=>{
        const id=Math.max(...g.nodes.map(v=>v.id))+1
        g.nodes.push({id,x:scroll.scrollLeft+40+((id*29)%160),y:scroll.scrollTop+18+((id*47)%65),op:d.op,value:1,args:Array(ops[d.op]||0).fill(1)})
      })
    },'添加')
    const q=$('[name=filter]'),sel=$('[name=op]')
    q.oninput=()=>{sel.innerHTML=add.filter(o=>o.includes(q.value.toLowerCase())).map(o=>`<option value="${o}">${o}　${ops[o]?ops[o]+' 个输入':'数据源'}</option>`).join('');sel.selectedIndex=0};q.oninput();q.focus();break
  }
  case 'texture':{
    const inputFile=$('#open'),id=e.id
    inputFile.accept='image/png,image/jpeg,image/webp';inputFile.value=''
    inputFile.onchange=async()=>{
      try{
        const file=inputFile.files[0];if(!file)return
        if(file.size>16*1024*1024)throw Error('贴图最大 16 MB')
        const image=await createImageBitmap(file,{resizeWidth:96,resizeHeight:96,resizeQuality:'high'})
        const canvas=document.createElement('canvas');canvas.width=canvas.height=96
        const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,96,96);image.close()
        const texture=btoa(String.fromCharCode(...ctx.getImageData(0,0,96,96).data))
        apply([{op:'set',id,values:{kind:'sprite',material:'texture',texture}}],'导入贴图 '+file.name)
      }catch(err){toast('导入失败 '+err.message)}
    }
    inputFile.click();break
  }
  case 'data':case 'obj':{
    upload(op==='obj'?'.obj':'.json,.csv,.xyz,.txt',(s,file)=>{
      let values=[]
      if(op==='data'){
        if(file.name.toLowerCase().endsWith('.json'))values=JSON.parse(s).flat()
        else values=s.trim().split(/\r?\n/).filter(Boolean).flatMap(line=>line.trim().split(/[,\s]+/).slice(0,3).map(Number))
        if(values.length%3||values.length>60000||!values.every(Number.isFinite))throw Error('请使用每行三个数字的 XYZ 点云，最多 20000 个点')
      }else{
        const verts=[]
        for(const line of s.split(/\r?\n/)){
          const [type,...v]=line.trim().split(/\s+/)
          if(type==='v')verts.push(v.slice(0,3).map(Number))
          if(type==='f'){
            const face=v.map(ref=>{const n=parseInt(ref);return verts[n<0?verts.length+n:n-1]})
            for(let j=1;j<face.length-1;j++)values.push(...face[0],...face[j],...face[j+1])
          }
        }
        if(values.length>4608)throw Error('请使用最多 512 个三角形的 OBJ')
      }
      const scale=values.reduce((n,x)=>Math.max(n,Math.abs(x)),.00001);values=values.map(x=>x/scale)
      apply([{op:'set',values:op==='data'?{shape:'data',data:values}:{kind:'mesh',mesh:values,model:'custom'}}],'导入 '+file.name)
    });break
  }
  case 'api':modal('本机工具与自动化接口',`<div class="agentDoc"><p>AI 可以直接用 CLI 或本机 MCP 制作 .swarmfx.json，并用 render 渲染关卡关键帧。无需打开网页或控制桌面。</p><a href="https://vfx.swarming.cn/llms.txt" target="_blank" rel="noopener">给 AI 的工作说明</a> · <a href="https://vfx.swarming.cn/guide/" target="_blank" rel="noopener">使用指南与安装命令</a> · <a href="https://vfx.swarming.cn/swarmfx.mjs" download="swarmfx.mjs">单文件 CLI</a><code>swarmfx init shot.swarmfx.json --preset basic<br>swarmfx read shot.swarmfx.json --summary<br>swarmfx catalog /workflow<br>swarmfx render shot.swarmfx.json --time 0.5,1,1.5 --out review.png</code><p>已有本机工程请直接读取。若作品只存在当前浏览器草稿中，先用「文件 → 工程另存为」保存，随后把文件路径给 AI。网页连接文件后会在空闲时同步修改。</p>${cmd('schema','file-json','下载接口说明','下载指令目录','outlined')}</div>`);break
  case 'schema':download('swarmfx-api.json',catalog());break
  case 'help':modal('SwarmFX 使用指南',`<p><b>预览</b>　左键拖动旋转，右键或 Shift 拖动平移，滚轮缩放。G 网格，M 最大化，空格重置模拟，方向键逐帧。</p><p><b>系统概览</b>　E 添加发射器，F 聚焦选择，A 适配全部，S 独显，D 禁用，Shift+D 启用。Ctrl+O 折叠堆栈，Ctrl+M 隐藏禁用项，Ctrl+F 查找，Ctrl+1/2/3 切换细节层级。</p>
    <p><b>编辑</b>　拖动发射器或同阶段的模块更改顺序。点击模块定位属性。滑杆旁的函数图标可切换动态输入。Ctrl Z 撤销，Ctrl Shift Z 重做，Ctrl S 本机保存。</p>
    <p><b>曲线</b>　双击添加，单击选择，拖动圆点和切线编辑。Alt 拖动单边切线，右击精确输入，Delete 删除。可追加 RGB、XYZ 通道。</p>
    <p><b>模块与序列示例</b>　文件菜单第一项可打开带 4 个模块和 9 条轨道的示例工程。切换工程前可在文件菜单中下载当前工程。</p><p><b>暂存区</b>　从系统或发射器堆栈的 ＋ 号新建 Module，写入多行表达式。应用后，在细节面板中修改各个实例的输入。点击调试菜单可读回单个粒子的数值。</p><p><b>时间轴与节点</b>　拖动片段及两端调整发射区间。连接节点的左右端口后，选择输出节点和目标参数并绑定。</p>
    <p><b>保存</b>　本机自动保存一个工程。更换浏览器或切换预设前可导出 JSON。工程里包含自定义网格、点云和函数。</p>
    <p><b>渲染</b>　${esc(view.info().backend)} · ${view.info().count||0} 个粒子槽。流体使用 20³ 网格，碰撞使用水平面。限流时降低采样比例。${esc(view.info().reason)}</p>
    <div class="row">${cmd('api','braces','操作接口','自动化接口','outlined')+cmd('plugins','blocks','自定义函数','函数插件','outlined')}</div>`);break
  default:throw Error('未知操作 '+op)
  }
 }
 return {show}
}
