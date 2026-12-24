// Dedicated, unsaved UE 5.8 commandlet project. Never use the live editor session.
import {copyFileSync,mkdirSync,existsSync,readdirSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
const base=dirname(fileURLToPath(import.meta.url)),cwd=dirname(base)
const env={...process.env,PYTHONIOENCODING:'utf-8'}
const root=resolve(env.FLUX_PROJECT||'E:/UEWork/FluxNiagara58'),audit=join(root,'Audit')
const engine=resolve(env.UE58_ENGINE||'D:/Program Files/Epic Games/UE_5.8/Engine')
const check=resolve(env.FLUX_AUDIT_PROJECT||root+'Audit'),editor=join(engine,'Binaries/Win64/UnrealEditor-Cmd.exe')
const python=join(engine,'Binaries/ThirdParty/Python3/Win64/python.exe')
const run=(exe,args)=>{
 const p=spawnSync(exe,args,{cwd,env,windowsHide:true,stdio:'inherit'})
 if(p.error)throw p.error
 if(p.status!==0)throw Error(exe+' exited '+p.status)
}
mkdirSync(audit,{recursive:true});mkdirSync(check,{recursive:true})
const project=join(check,'CurveReview.uproject')
if(!existsSync(project))copyFileSync(join(base,'FluxNiagara58.uproject'),project)
if(!existsSync(join(audit,'Inventory.json')))run(process.execPath,['native/audit.mjs'])
for(const [script,proof] of [['curve_reference','curve-provenance.json'],['verify_assets','loads-5.8.0.json']]){
 const file=join(check,script+'.py')
 copyFileSync(join(base,script+'.py'),file)
 const start=Date.now()
 run(editor,[project,'-run=pythonscript','-script='+file,'-unattended','-NoP4','-nullrhi','-nosound','-nosplash','-nopause','-abslog='+join(check,script+'.log')])
 const {mtimeMs}=await (await import('node:fs/promises')).stat(join(audit,proof))
 if(mtimeMs<start-1500)throw Error('No fresh evidence from '+script)
}
env.FLUX_CURVE_SAMPLES=join(audit,'curve-samples.json')
run(process.execPath,['node_modules/eslint/bin/eslint.js','src','tests','native','*.mjs'])
run(process.execPath,['build.mjs'])
run(process.execPath,['native/detail-probe.mjs'])
run(process.execPath,['--test',...readdirSync(join(cwd,'tests')).filter(f=>f.endsWith('.test.mjs')).map(f=>'tests/'+f)])
for(const id of ['dawn','load','particle-grid','material-gpu','stage-gpu'])run(process.execPath,['tests/'+id+'.mjs'])
run(python,[join(base,'audit59.py')])
console.log('Local source comparison:',join(audit,'UE59.html'))

