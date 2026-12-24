import {prepareVfx} from './vfx-materials.js'
import {$} from './ui.js'
import {describeDetails} from './detail-rules.js'
import {catalog,localRequest} from './actions.js'
import {clone,clamp} from './math.js'
export function registerAutomation(api){
    const {st,ui,apply}=api
    let registry='未检测到 WebMCP'
    function capture(){return api.desk?.screen()||api.view.snapshot(736).toDataURL('image/jpeg',.88)}
    const tools={
      file:()=>api.files.status(),save:()=>api.files.flush(),
      details:params=>clone(describeDetails(st.p.production,params)),
      read:()=>({...st.read(),workspace:api.desk?.info(),live:clone(api.live?.emitters.find(e=>e.id===st.selected)?._vars||{}),camera:{...api.liveCam}}),catalog:()=>clone(catalog()),
      stats:()=>({...api.view.info(),webMCP:registry,revision:st.rev}),
      layout:params=>api.dock.action(params),workspace:mode=>{if(mode)api.desk.workspace(mode);return api.desk.info()},capture:()=>capture(),inspect:params=>api.view.inspect(params),
      apply:(a,rev=st.rev)=>{
       const commit=()=>{if(!!document.querySelector('dialog[open]'))throw Error('请先关闭正在编辑的对话框');apply(a,'外部工具 · '+a.length+' 条指令',rev);api.view.draw(0,true);return {ok:true,revision:st.rev,selected:st.selected}}
       return Array.isArray(a)&&a.some(v=>v?.op==='vfx')?prepareVfx(a).then(commit):commit()
      },
      undo:()=>{api.history(false);return st.read()},redo:()=>{api.history(true);return st.read()},
      playback:({time,playing,speed,cam}={})=>{
        const animation=api.desk?.animationPlayback({time,playing,speed})
        if(animation)return animation
        if(Number.isFinite(time))api.seek(time)
        if(typeof playing==='boolean')api.play(playing)
        if(Number.isFinite(speed)){ui.speed=clamp(speed,.1,2);$('[data-prop=speedFactor]').value=ui.speed}
        if(cam)for(const k of ['pitch','yaw','roll','zoom','panX','panY'])if(Number.isFinite(cam[k]))api.view.cam[k]=k==='zoom'?clamp(cam[k],.15,8):clamp(cam[k],-5000,5000)
        api.view.draw(0,true);return api.view.info()
      },
      command:q=>tools.apply(localRequest(String(q),st))
    }
    if(api.slate.native)Object.assign(tools,{native:api.slate.native,nativeSearch:api.slate.nativeSearch})
    window.SwarmFX=window.FluxStudio=Object.freeze(tools)
    const registryAPI=document.modelContext||navigator.modelContext
    if(!registryAPI?.registerTool||window.frameElement?.dataset.fluxUrl)return
    const defs=[
      ['file','Check local project file connection and pending changes.',{},tools.file,true],
      ['save','Flush pending edits to the file already selected by the user.',{},tools.save,false],
      ['redo','Redo the last undone operation.',{},tools.redo,false],
      ['layout','Inspect, split, stack, float, maximize, resize or close editor panes. Target is home or a returned pane id. Popout may need a user gesture.',{action:{type:'string',enum:['inspect','split','stack','float','popout','focus','close','maximize','ratio','example','restore','return']},mode:{type:'string',enum:['level','niagara','material','mesh','animation','sequencer','viewport','details','graph','outliner','curves','stack']},target:{type:'string'},source:{type:'string'},side:{type:'string',enum:['left','right','top','bottom']},ratio:{type:'number'},index:{type:'integer'}},d=>tools.layout(d),false],
      ['workspace','Inspect or switch the active level, Niagara, material, skeletal mesh, animation or sequencer work area. Mesh mode previews an unplaced sample rig when no mesh exists.',{mode:{type:'string',enum:['level','niagara','material','mesh','animation','sequencer']}},d=>tools.workspace(d.mode),false],
      ['details','Inspect UE property values, available scopes, defaults, edit conditions and web preview support. Supply actor id or material id and optional node id. Use setDetails through swarmfx_apply to edit.',{id:{type:'string'},material:{type:'string'},node:{type:'string'},scope:{type:'string'},query:{type:'string'}},p=>tools.details(p),true],
      ['read','Read the complete particle project, selected emitter and revision',{},()=>tools.read(),true],
      ['catalog','Available particle commands, modules, node operations, parameter ranges and examples',{},()=>tools.catalog(),true],
      ['apply','Apply a validated batch atomically. Read the catalog and project first.',{actions:{type:'array',items:{type:'object'}},revision:{type:'integer'}},d=>tools.apply(d.actions,d.revision),false,['actions','revision']],
      ['inspect','Read back a parent particle slot from the current simulation frame. Returns position, age, normalized age, lifetime, color, IDs, random, glow and visibility.',{id:{type:'string'},index:{type:'integer',minimum:0}},tools.inspect,true],
      ['capture','Current particle preview as a JPEG data URL and runtime metrics',{},()=>({image:tools.capture(),stats:tools.stats()}),true],
      ['playback','Seek or play the preview',{time:{type:'number'},playing:{type:'boolean'},speed:{type:'number'},cam:{type:'object'}},tools.playback,false],
      ['undo','Undo the latest project operation',{},()=>tools.undo(),false]]
    if(api.slate.native)defs.push(
      ['native_search','Search the local UE script and input inventory by name or path.',{query:{type:'string'}},d=>tools.nativeSearch(d.query),true,['query']],
      ['native','Check local UE status, open the latest system or sequence, or convert the current project to NEW .uassets. Use convert only when the user requests creating native assets. Optional nativeModules adds typed inputs from native_search. Pass exact audited path and version. Input keys omit the Module. prefix.',{action:{type:'string',enum:['status','asset','sequence','convert']},nativeModules:{type:'array',maxItems:64,items:{type:'object',properties:{id:{type:'string'},stage:{type:'string',enum:['particleSpawn','particleUpdate','emitterUpdate']},path:{type:'string'},version:{type:'string'},inputs:{type:'object'}},required:['id','stage','path','version'],additionalProperties:false}}},d=>tools.native(d.action,d.nativeModules),false,['action']])
    Promise.all(defs.map(async([name,description,properties,execute,readOnlyHint,required=[]])=>{
      await registryAPI.registerTool({name:'swarmfx_'+name,description,inputSchema:{type:'object',properties,required,additionalProperties:false},annotations:{readOnlyHint},execute:async args=>execute(args)})
    })).then(()=>registry='已注册 '+defs.length+' 个 WebMCP 工具',e=>registry='WebMCP 注册失败 '+e.message)
}
