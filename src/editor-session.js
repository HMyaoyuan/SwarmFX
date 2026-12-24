// A record is published only after Studio validates a change. Each view owns
// its selection, camera, playhead and in-progress drag. Undo order is shared.
export function makeSession(){
 const clients=new Set()
 let current=null,actor='',material='',emitter='',revision=0
 function send(omit,fn){
  for(const c of clients)if(c!==omit){
   try{if(c.closed())clients.delete(c);else fn(c)}catch(err){console.warn('Editor window',err)}
  }
 }
 return {
  connect(client){
   if(current)client.restore(current,revision)
   else{current=structuredClone(client.snapshot());actor=client.actor();material=client.material();emitter=client.emitter?.()||''}
   clients.add(client)
   return {
    initial:()=>({actor,material,emitter}),
    selectEmitter(id){emitter=id;send(client,c=>c.selectEmitter?.(id))},
    // A detached Sequencer drives the level viewport, including reverse
    // playback, range loops, scrubbing, camera cuts and the thumbnail strip.
    timeline(){
     if(clients.size>1)for(const c of clients){
      if(c===client||c.closed())continue
      const state=c.timeline?.()
      if(state)return state
     }
     return null
    },
    transport(time,playing){send(client,c=>c.transport?.(time,playing))},
    frame(canvas){send(client,c=>c.frame?.(canvas))},
    publish(change){
     if(change.base!==revision){client.restore(current,revision);return false}
     const delta=structuredClone(change)
     mergeRecord(current,delta)
     if(delta.op==='open'){
      const w=delta.p.production
      const level=w.levels.find(l=>l.id===w.level)
      actor=level.actors.find(a=>a.kind==='fx')?.id||level.actors[0]?.id||''
      material=w.materials[0].id;emitter=delta.p.emitters[0].id
     }
     revision++
     send(client,c=>c.receive(delta,revision))
     return true
    },
    pick(id){actor=id;send(client,c=>c.select(id))},
    edit(id){material=id;send(client,c=>c.edit(id))},
    leave:()=>clients.delete(client),
    status:()=>({editors:clients.size,revision})
   }
  }
 }
}
export function mergeRecord(state,{p,record,op,checkpoint}){
 if(op==='open'){state.p=p;state.past=[];state.future=[];state.log=[record];return}
 if(op==='combine'){state.past.pop();if(checkpoint)state.past[state.past.length-1]=checkpoint;return}
 if(op==='undo'){state.past.pop();state.future.push(checkpoint)}
 else{
  if(op==='redo')state.future.pop()
  else state.future=[]
  state.past.push(checkpoint)
  if(state.past.length>64)state.past.shift()
 }
 state.log.unshift(record);state.log.length=Math.min(state.log.length,80)
 state.p=p
}
export function attachSession(hub,api,replace){
 const {st}=api
 let revision=0,leaving=false
 function update(data,r){
  revision=r
  if(data.op==='open'||!st.p.emitters.some(e=>e.id===st.selected))st.selected=st.p.emitters[0].id
  st.rev++
  replace(data)
 }
 const handle=hub.connect({
  closed:()=>leaving||window.closed,
  snapshot:()=>({p:st.p,past:st.past,future:st.future,log:st.log}),
  emitter:()=>st.selected,
  selectEmitter:id=>{
   if(st.selected!==id&&st.p.emitters.some(e=>e.id===id)){
    st.selected=id;st.rev++;api.ui.point=null
    if(api.desk.mode()==='niagara')api.refresh()
   }
  },
  timeline:()=>api.desk.timeline(),
  transport:(time,playing)=>{
   if(api.desk.mode()!=='level')return
   api.ui.time=time;api.ui.playing=playing;api.view.invalidate();api.controls()
  },
  frame:canvas=>api.desk.record(canvas),
  actor:()=>api.desk.selection().actor,material:()=>api.desk.selection().material,
  select:id=>api.desk.follow(id),edit:id=>api.desk.followMaterial(id),
  restore:(state,r)=>{Object.assign(st,structuredClone(state));update(state,r)},
  receive:(d,r)=>{mergeRecord(st,structuredClone(d));update(d,r)}
 })
 st.onRecord=op=>{
  const checkpoint=(op==='undo'?st.future:st.past).at(-1)
  if(!handle.publish({base:revision,p:st.p,record:st.log[0],checkpoint,op}))throw Error('另一窗口已更新工程，已同步新版本，请重试')
  revision++
 }
 window.addEventListener('pagehide',e=>{if(!e.persisted){leaving=true;handle.leave()}})
 return handle
}
