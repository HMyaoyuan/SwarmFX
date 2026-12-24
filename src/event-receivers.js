// One receiver layer re-evaluates the source trajectory with the same particle
// IDs. Its parent slots remain invisible. This also works for timeline seeking.
export function validateReceivers(emitters){
 for(const e of emitters)if(e.receiver){
  const source=emitters.find(n=>n.id===e.receiver.source)
  if(!source||source===e||source.receiver)throw Error('事件源需要是当前系统中另一个独立发射器')
  if(!['hit','death'].includes(e.event))throw Error('请选择碰撞或消亡事件')
  const min=e.receiver.minimum
  if(typeof e.receiver.random!=='boolean')throw Error('随机生成数量必须为布尔值')
  if(!Number.isInteger(min)||min<0||min>e.eventCount)throw Error('最小生成数量需在 0 和子粒子数之间')
 }
}
export function bindReceivers(layers){
 for(const [i,e] of layers.entries())if(e.receiver){
  const src=layers.find(x=>x.id===e.receiver.source)
  const active=(n,k)=>n.modules.includes(k)&&!n.muted.includes(k)
  const visible=src.enabled&&src._visible&&e.enabled&&e._visible&&active(e,'render')&&(e.event==='death'||active(src,'collision'))
  const props=['id','name','receiver','event','eventCount','eventLife','eventSize','eventSpeed','eventColor','kind','blend','material','model','mesh','texture','spriteAsset','sharpness','rotation','uvSpin','trail','_vars']
  const layer={...src,...Object.fromEntries(props.map(k=>[k,e[k]])),_visible:visible,enabled:visible,modules:[...src.modules.filter(x=>x!=='render'),'render'],muted:src.muted.filter(x=>x!=='render')}
  if(!e.receiver.random)layer.receiver={...e.receiver,minimum:e.eventCount}
  layer._vars['Emitter.NumParticles']=[visible?src._vars['Emitter.NumParticles'][0]*e.eventCount:0]
  layers[i]=layer
 }
}
