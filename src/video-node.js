import {spawn} from 'node:child_process'
import {Buffer} from 'node:buffer'
import {randomUUID} from 'node:crypto'
import {constants} from 'node:fs'
import fs from 'node:fs/promises'
import {join,delimiter,isAbsolute} from 'node:path'
import {createRequire} from 'node:module'
import process from 'node:process'
import {videoOptions} from './render-options.js'
import {renderProject} from './render-node.js'

export async function encoderPath(){
 if(process.env.SWARMFX_FFMPEG){
  const exe=process.env.SWARMFX_FFMPEG
  if(!isAbsolute(exe))throw Error('Set SWARMFX_FFMPEG to the absolute path of ffmpeg')
  await fs.access(exe,constants.X_OK)
  return exe
 }
 const win=process.platform==='win32',dirs=(process.env.PATH||'').split(delimiter).filter(isAbsolute)
 for(const base of dirs){
  const exe=join(base,win?'ffmpeg.exe':'ffmpeg')
  try{await fs.access(exe,constants.X_OK);return exe}catch{ /* next PATH directory */ }
 }
 try{return createRequire(import.meta.url)('@ffmpeg-installer/ffmpeg').path}catch{ /* optional local package */ }
 if(win)for(const base of dirs){
  // Reuse imageio's private executable without starting a Python process.
  const dir=join(base,'Lib','site-packages','imageio_ffmpeg','binaries')
  const exe=(await fs.readdir(dir).catch(()=>[])).find(n=>/^ffmpeg-win-[a-z0-9_.-]+\.exe$/i.test(n))
  if(exe)return join(dir,exe)
 }
 throw Error('MP4 needs FFmpeg with libx264. Install ffmpeg on PATH or set SWARMFX_FFMPEG to its absolute path. PNG rendering remains available.')
}

export async function exportMovie(snapshot,args,file){
 const {width,height,videoFps,times}=videoOptions(snapshot.project,args)
 const executable=await encoderPath()
 if(await fs.lstat(file).catch(e=>{if(e.code!=='ENOENT')throw e}))throw Error('Output already exists. Use a new MP4 filename.')
 const tmp=file+'.'+randomUUID()+'.swarmfx-tmp'
 const child=spawn(executable,['-nostdin','-hide_banner','-loglevel','error','-n','-f','rawvideo','-pix_fmt','rgba','-s:v',width+'x'+height,'-framerate',String(videoFps),'-i','pipe:0','-an','-c:v','libx264','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-movflags','+faststart','-f','mp4',tmp],{stdio:['pipe','ignore','pipe'],windowsHide:true})
 let message='',failure,frames=0
 child.stderr.setEncoding('utf8')
 child.stderr.on('data',s=>{message=(message+s).slice(-1200)})
 child.on('error',e=>{failure=e})
 child.stdin.on('error',e=>{failure=e})
 const closed=new Promise(resolve=>child.once('close',code=>resolve(code)))
 const cuts=[]
 try{
  const report=await renderProject(snapshot,args,{async frame(rgba,time,camera){
   if(failure||child.exitCode!==null)throw failure||Error('FFmpeg exited early')
   if(!cuts.length||cuts.at(-1).camera!==camera)cuts.push({frame:frames,time,camera})
   await new Promise((resolve,reject)=>child.stdin.write(Buffer.from(rgba.buffer,rgba.byteOffset,rgba.byteLength),e=>e?reject(e):resolve()))
   frames++
  }})
  child.stdin.end()
  const code=await closed
  if(failure||code!==0||frames!==times.length)throw failure||Error('Unexpected FFmpeg exit '+code)
  const {size}=await fs.stat(tmp)
  if(!size)throw Error('FFmpeg did not produce a video')
  // Publish a finished file exclusively. A concurrent export must never be replaced.
  try{await fs.link(tmp,file)}catch(e){
   if(!['EPERM','EOPNOTSUPP','ENOTSUP','EXDEV'].includes(e.code))throw e
   await fs.copyFile(tmp,file,constants.COPYFILE_EXCL)
  }
  return {...report,file,format:'mp4',codec:'h264',bytes:size,frames,fps:videoFps,duration:frames/videoFps,range:args.range,cuts}
 }catch(e){
  if(child.exitCode===null){child.stdin.destroy();child.kill()}
  await closed
  throw Error(message.trim()?'FFmpeg: '+message.trim():e.message)
 }finally{await fs.unlink(tmp).catch(()=>{})}
}
