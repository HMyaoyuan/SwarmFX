import {mkdirSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const root=resolve(process.env.FLUX_PROJECT||'E:/UEWork/FluxNiagara58')
const engine=resolve(process.env.UE58_ENGINE||'D:/Program Files/Epic Games/UE_5.8/Engine')
const run=(exe,args)=>{
 const job=spawnSync(exe,args,{stdio:'inherit',windowsHide:true})
 if(job.error)throw job.error
 if(job.status!==0)throw Error('Exit '+job.status)
}
mkdirSync(join(root,'Audit'),{recursive:true})
run(join(engine,'Binaries/Win64/UnrealEditor-Cmd.exe'),[join(root,'FluxNiagara58.uproject'),'-unattended','-NoP4','-NoSound','-nullrhi','-run=NiagaraDumpModuleInfo','-PackagePaths=/Niagara','-AuditOutputFolder='+join(root,'Audit'),'-abslog='+join(root,'Saved/ModuleAudit.log')])
run(join(engine,'Binaries/ThirdParty/Python3/Win64/python.exe'),[fileURLToPath(new URL('./inventory.py',import.meta.url))])

