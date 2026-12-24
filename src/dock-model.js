import profile from './widget-profile.json' with {type:'json'}
// Binary split tree and tab stacks. Floating areas use normalized positions so
// restoring on another monitor never leaves a title bar off screen.
export const modes=['level','niagara','material','mesh','animation','sequencer','details','outliner','viewport','graph','curves','stack']
export const editorOf=mode=>({details:'level',outliner:'level',viewport:'level',graph:'material',curves:'niagara',stack:'niagara'})[mode]||mode
export const sides=['left','right','top','bottom']
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v))
export function initialDock(){return {root:{id:'home'},floating:[],next:1}}
export function leaves(tree){return tree.axis?[...leaves(tree.a),...leaves(tree.b)]:[tree]}
export const areas=layout=>[...leaves(layout.root),...layout.floating]
const area=(model,id)=>areas(model).find(a=>a.id===id)
function replace(tree,id,sub){
 if(!tree.axis)return tree.id===id?sub:tree
 const a=replace(tree.a,id,sub),b=replace(tree.b,id,sub)
 return !a?b:!b?a:{...tree,a,b}
}
function remove(model,source,mode){
 const obj=area(model,source)
 if(!obj?.tabs)return
 const i=obj.tabs.indexOf(mode)
 if(i<0)return
 obj.tabs.splice(i,1)
 if(obj.tabs.length){if(mode===obj.active)obj.active=obj.tabs[Math.min(i,obj.tabs.length-1)];return}
 model.floating=model.floating.filter(a=>a!==obj)
 model.root=replace(model.root,obj.id,null)
}
export function arrange(input,{source,mode,target='home',side='right',rect,ratio=.5}){
 const model=structuredClone(input)
 if(!modes.includes(mode))throw Error('未知窗口类型')
 if(source&&source!=='home'&&!area(model,source)?.tabs.includes(mode))throw Error('未找到来源标签页')
 if(source===target&&side==='center')return model
 if(source===target&&sides.includes(side)&&area(model,source)?.tabs?.length===1)return model
 if(source)remove(model,source,mode)
 if(side==='close')return model
 const dest=area(model,target)
 if(side==='center'&&dest){
  if(dest.tabs){if(!dest.tabs.includes(mode))dest.tabs.push(mode);dest.active=mode}
  return model
 }
 if(areas(model).length>=12)throw Error('当前已打开 12 个视图，请先合并标签页')
 const leaf={id:'p'+model.next++,tabs:[mode],active:mode}
 if(side==='float'){
  const delta=model.floating.length%5*.04
  model.floating.push({...leaf,rect:rect||[.12+delta,.09+delta,.67,.73]})
 }else{
  if(!dest||dest.rect||!sides.includes(side)||!Number.isFinite(ratio))throw Error('无效的停靠目标')
  const before=side==='left'||side==='top'
  model.root=replace(model.root,target,{axis:['top','bottom'].includes(side)?'y':'x',ratio:clamp(ratio,.1,.9),a:before?leaf:dest,b:before?dest:leaf})
 }
 return model
}
export function exampleDock(){
 let m=arrange(initialDock(),{mode:'material',side:'right',ratio:.615})
 m=arrange(m,{mode:'details',target:'p1',side:'center'})
 return arrange(m,{mode:'sequencer',side:'bottom',ratio:.65})
}
export function restoreDock(raw){
 try{
  const model=JSON.parse(raw),seen=new Set()
  if(!Number.isSafeInteger(model.next)||model.next<1||model.next>1e7||!Array.isArray(model.floating))throw Error()
  const read=(n,depth=0,float=false)=>{
   if(depth>12)throw Error()
   if(!float&&['x','y'].includes(n.axis)&&Number.isFinite(n.ratio))return {axis:n.axis,ratio:clamp(n.ratio,.1,.9),a:read(n.a,depth+1),b:read(n.b,depth+1)}
   if(seen.has(n.id)||seen.size>=12)throw Error()
   seen.add(n.id)
   if(n.id==='home'&&!float)return {id:'home'}
   if(typeof n.id!=='string'||!/^p[1-9]\d*$/.test(n.id)||+n.id.slice(1)>=model.next||!Array.isArray(n.tabs)||!n.tabs.includes(n.active)||!n.tabs.every(x=>modes.includes(x)))throw Error()
   const out={id:n.id,tabs:[...new Set(n.tabs)],active:n.active}
   if(float){
    if(!Array.isArray(n.rect)||n.rect.length!==4||!n.rect.every(Number.isFinite))throw Error()
    out.rect=n.rect.map(v=>clamp(v,0,1))
   }
   return out
  }
  const root=read(model.root)
  if(!seen.has('home'))throw Error()
  return {root,floating:model.floating.map(n=>read(n,0,true)),next:model.next}
 }catch{return initialDock()}
}
// SDockingCross::ComputeDropZone, expressed without a division by zero at x = 0.
export function dropZone(x,y,w,h,{fraction,min,max}=profile.dock){
 if(!(w>0&&h>0)||x<0||y<0||x>w||y>h)return null
 if(Math.min(x,w-x)>=clamp(w*fraction,min,max)&&Math.min(y,h-y)>=clamp(h*fraction,min,max))return 'center'
 const right=x/w+y/h>1
 return y/h>x/w?right?'bottom':'left':right?'right':'top'
}
export function layoutPixels(model,width,height,zoom){
 const rects={},bars=[]
 const fill=(n,x,y,w,h)=>{
  if(!n.axis){rects[n.id]={x,y,w,h};return}
  const vertical=n.axis==='x',length=vertical?w:h,gap=Math.min(length,5),total=length-gap
  const min=Math.min(total/2,vertical?260:156),a=Math.round(clamp(n.ratio*total,min,total-min)),b=total-a
  bars.push({node:n,base:vertical?x:y,total,x:vertical?x+a:x,y:vertical?y:y+a,w:vertical?gap:w,h:vertical?h:gap})
  fill(n.a,x,y,vertical?a:w,vertical?h:a)
  fill(n.b,vertical?x+a+gap:x,vertical?y:y+a+gap,vertical?b:w,vertical?h:b)
 }
 fill(model.root,0,0,width,height)
 for(const a of model.floating){
  const [u,v,p,q]=a.rect,w=clamp(Math.round(p*width),Math.min(328,width),width),h=clamp(Math.round(q*height),Math.min(182,height),height)
  rects[a.id]={x:clamp(Math.round(u*width),0,width-w),y:clamp(Math.round(v*height),0,height-h),w,h}
 }
 if(rects[zoom])return {rects:{[zoom]:{x:0,y:0,w:width,h:height}},bars:[]}
 return {rects,bars}
}
