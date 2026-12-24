import {limit,revisionOf} from './project-file.js'
const read=async handle=>{
 const file=await handle.getFile()
 if(file.size>limit)throw Error('工程超过 128 MiB，请使用工程包')
 const text=await file.text()
 return {text,hash:await revisionOf(text),stamp:[file.lastModified,file.size].join(':')}
}
export class FileSession{
 constructor({encode,decode,receive,notify=()=>{},busy=()=>false}){
  Object.assign(this,{encode,decode,receive,notify,busy,handle:null,dirty:false,conflict:false,generation:0,queue:Promise.resolve(),hash:'',stamp:'',message:'',state:'draft',lastProbe:0})
 }
 status(){
  return {name:this.handle?.name||'',revision:this.hash,dirty:this.dirty,conflict:this.conflict,state:this.state,message:this.message}
 }
 report(state,message){this.state=state;this.message=message;this.notify(this.status());return this.status()}
 run(fn){
  const x=this.queue.then(fn)
  this.queue=x.catch(e=>{this.report(this.conflict?'conflict':'error',e.message)})
  return x
 }
 changed(){
  this.generation++
  if(!this.handle)return
  this.dirty=true
  if(!this.conflict)this.report('dirty','正在等待保存')
 }
 disconnect(){
  this.generation++;this.handle=null;this.hash=this.stamp='';this.dirty=this.conflict=false
  this.report('draft','本机草稿')
 }
 collision(){
  this.conflict=true
  throw Error('磁盘和编辑器都有改动。请另存副本，或重新载入磁盘版本。')
 }
 load(handle,{reload=false}={}){
  return this.run(async()=>{
   if(this.dirty&&!reload)throw Error('请先保存或另存编辑器中的改动')
   const version=this.generation
   const data=await read(handle),p=await this.decode(data.text)
   if(version!==this.generation||this.busy())throw Error('编辑尚未结束，请稍后再打开')
   this.receive(p,false)
   this.handle=handle;this.hash=data.hash;this.stamp=data.stamp;this.generation++
   this.dirty=this.conflict=false
   return this.report('saved','已打开')
  })
 }
 save(as=null){
  const requested=as||this.handle
  return this.run(async()=>{
   if(!requested||(!as&&requested!==this.handle))throw Error('未连接本机文件')
   const same=requested===this.handle||this.handle&&await requested.isSameEntry?.(this.handle)
   if(same&&this.conflict)this.collision()
   if(this.busy())throw Error('请先完成当前编辑')
   const version=this.generation
   const before=await read(requested)
   if(same&&before.hash!==this.hash){
    if(this.dirty)this.collision()
    return this.pull(before)
   }
   if(same&&!this.dirty)return this.report('saved','已保存')
   const text=await this.encode(),hash=await revisionOf(text)
   if(!as&&requested!==this.handle)throw Error('文件连接已变化')
   let writer
   try{
    writer=await requested.createWritable({mode:'exclusive'})
    await writer.write(text)
    // createWritable stages bytes separately until close. Recheck after
    // staging, so a concurrent agent edit does not get silently replaced.
    if((await read(requested)).hash!==before.hash){
     if(same)this.collision()
     throw Error('目标文件刚刚更改，请重新选择')
    }
    if(!as&&requested!==this.handle)throw Error('文件连接已变化')
    await writer.close();writer=null
   }finally{if(writer)await writer.abort().catch(()=>{})}
   const after=await read(requested)
   if(after.hash!==hash){if(same)this.collision();throw Error('写入后文件再次改变，请核对磁盘版本')}
   this.handle=requested;this.hash=hash;this.stamp=after.stamp;this.conflict=false
   this.dirty=this.generation!==version
   return this.report(this.dirty?'dirty':'saved',this.dirty?'正在等待保存':'已保存')
  })
 }
 async pull(data){
  if(this.busy())return this.status()
  const version=this.generation
  const p=await this.decode(data.text)
  if(this.dirty||version!==this.generation)this.collision()
  if(this.busy())return this.status()
  this.receive(p,true);this.generation++;this.hash=data.hash;this.stamp=data.stamp
  return this.report('saved','已同步外部修改')
 }
 poll(force=false){
  return this.run(async()=>{
   if(!this.handle||this.conflict||this.busy())return this.status()
   const h=this.handle,file=await h.getFile()
   if(!force&&this.stamp===[file.lastModified,file.size].join(':')&&Date.now()-this.lastProbe<12000)return this.status()
   this.lastProbe=Date.now()
   const data=await read(h)
   if(h!==this.handle)return this.status()
   if(data.hash===this.hash){this.stamp=data.stamp;return this.status()}
   if(this.dirty)this.collision()
   return this.pull(data)
  })
 }
}
