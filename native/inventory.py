"""Build a local, searchable catalog from this UE installation. No source bodies are copied."""
from pathlib import Path
import collections, os, re, json

engine=Path(os.getenv("UE58_ENGINE", "D:/Program Files/Epic Games/UE_5.8/Engine"))
root=Path(os.getenv("FLUX_PROJECT", "E:/UEWork/FluxNiagara58"))
ng=engine/"Plugins/FX/Niagara"
ed=ng/"Source/NiagaraEditor/Private"
rt=ng/"Source/Niagara"
audit=root/'Audit'
folder=max((p for p in audit.iterdir() if p.is_dir() and any(p.rglob("*.xml"))),key=lambda p:p.name)
def read(file):return file.read_text(encoding='utf-8-sig',errors='replace')
def source(file):return re.sub(r'/\*.*?\*/|//[^\n]*','',read(file),flags=re.S)
def tag(txt,k):
    m=re.search('<'+k+r'>(.*?)</'+k+'>',txt,re.S)
    return m.group(1).strip() if m else ''
def indexed(names):return set(names.split())
menus=indexed('ApplyScratchPadChanges Compile OpenAddEmitterMenu ResetSimulation TogglePreviewGrid ToggleBounds ToggleOrbit SaveThumbnailImage ToggleAutoPlay ToggleResetSimulationOnChange ToggleResimulateOnChangeWhilePaused CollapseStackToHeaders IsolateSelectedEmitters EnableSelectedEmitters DisableSelectedEmitters HideDisabledModules FindInCurrentView ZoomToFit ZoomToFitAll')
partial=indexed('ToggleStatPerformance OpenAttributeSpreadsheet ToggleParticleCounts ToggleMemoryInfo TogglePreviewBackground ToggleGpuTickInformation')
panels=indexed('ViewportTabID SystemParametersTabID UserParametersTabID ScratchPadScriptsTabID SystemOverviewTabID Document SequencerTabID CurveEditorTabID MessageLogTabID ScriptStatsTabID DetailsTabID PreviewSettingsTabId GeneratedCodeTabID BakerTabID')
mapped=indexed('EmitterState SpawnRate SpawnBurst_Instantaneous InitializeParticle ShapeLocation AddVelocity ParticleState GravityForce Drag CurlNoiseForce VortexForce SolveForcesAndVelocity')
rows=[]
def add(kind,key,status='原生',**extra):
    rows.append(dict(kind=kind,key=key,web=status,**extra))
commands=source(ed/'NiagaraEditorCommands.cpp')
for m in re.finditer(r'UI_COMMAND\(\s*(\w+)\s*,(.*?)\);',commands,re.S):
    name,body=m.groups()
    inp=re.search(r'FInputChord\(([^)]+)\)',body)
    chord=re.sub(r'(?:EKeys|EModifierKey)::|None,\s*','',inp.group(1)).replace(', ',' + ') if inp else ''
    add('编辑器命令',name,'有对应操作' if name in menus else '部分' if name in partial else '原生',chord=chord)
for mode in ['Default','Scalability']:
    f=ed/'Toolkits/SystemToolkitModes'/('NiagaraSystemToolkitMode_'+mode+'.cpp')
    for name,state in re.findall(r'AddTab\("?(\w+)"?,\s*ETabState::(\w+)',source(f)):
        add('面板 · '+mode,name,'部分' if name in panels else '原生',state=state)
for f in sorted(rt.rglob('Niagara*RendererProperties.h')):
    if f.stem!='NiagaraRendererProperties':
        add('渲染器',f.stem,'部分' if re.search(r'Sprite|Ribbon|Mesh',f.stem) else '原生')
interfaces=set()
for f in sorted(rt.rglob('*.h')):
    if 'NiagaraDataInterface' not in f.stem:continue
    for name in re.findall(r'class\s+(?:\w+_API\s+)?(UNiagaraDataInterface\w+)\s*(?::|final\s*:)',source(f)):
        interfaces.add(name)
for name in sorted(interfaces):add('数据接口',name)
scripts={}
unidentified=[]
for f in folder.rglob('*.xml'):
    txt=read(f)
    path=tag(txt,'Path').split(':')[0].split('.')[0]
    if not path:
        unidentified.append(str(f.relative_to(folder)))
        continue
    version=tag(txt,'VersionNumber').replace(' ','')
    inputs={}
    for b in re.findall('<ScriptVar>(.*?)</ScriptVar>',txt,re.S):
        name=tag(b,'Name')
        if name.startswith(('Module.','StaticSwitch.')):inputs[name]=tag(b,'Type')
    scripts.setdefault(path,[]).append(dict(version=version,deprecated=tag(txt,'Deprecated')=='true',inputs=inputs))
for path,versions in sorted(scripts.items()):
    name=path.split('/')[-1]
    group=path.split('/')[2] if path.startswith('/Niagara/') else 'Other'
    kind={'Modules':'模块','DynamicInputs':'动态输入','Functions':'函数','ParameterDefinitions':'参数定义'}.get(group,group)
    add(kind,name,'部分' if name in mapped and group=='Modules' else '原生',path=path,versions=versions)
build=json.loads(read(engine/'Build/Build.version'))
counts=collections.Counter(x['kind'] for x in rows)
meta=dict(build=build['Changelist'],engine='.'.join(str(build[x+'Version']) for x in ('Major','Minor','Patch')),audit=folder.name,counts=counts,xml=sum(map(len,scripts.values()))+len(unidentified),unidentified=unidentified,paths=len(scripts),cpp=len(list((ng/'Source').rglob('*.cpp'))),content=len(list((ng/'Content').rglob('*.uasset'))))
data=json.dumps(dict(meta=meta,rows=rows),ensure_ascii=False)
(audit/'Inventory.json').write_text(data,encoding='utf-8')
page="""<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>Niagara · 本机源码索引</title><style>
*{box-sizing:border-box}body{margin:0;background:#191919;color:#ddd;font:13px/1.7 'Segoe UI','Microsoft YaHei UI',sans-serif}
header{position:sticky;top:0;background:#242424;padding:16px 4vw;border-bottom:1px solid #080808}h1{font-size:20px;margin:0}p{color:#aaa;margin:4px 0 12px}input,select{font:inherit;padding:4px 10px;background:#111;color:#ddd;border:1px solid #484848;margin:3px 10px 2px 0;border-radius:3px}input{width:min(420px,60vw)}main{padding:10px 4vw}article{display:grid;grid-template-columns:15em minmax(0,1fr) 9em;gap:8px;padding:6px 8px;border-bottom:1px solid #292929}article:hover{background:#222}summary{cursor:pointer;color:#89c4fa}small{color:#aaa;overflow-wrap:anywhere}pre{white-space:pre-wrap}em{font-style:normal;color:#b9b9b9}</style>
<header><h1>Niagara · 本机源码索引</h1><p></p><input placeholder="搜索模块、输入、命令、类型或路径"><select id="kind"><option value="">全部分类</option></select><select id="state"><option value="">全部 WebGPU 状态</option><option>有对应操作</option><option>部分</option><option>原生</option></select><b></b></header><main></main><script>
const {meta,rows}=CATALOG,el=t=>document.querySelector(t);
el('p').textContent='UE '+meta.engine+' · CL '+meta.build+'　'+meta.xml+' 份审计记录　'+meta.paths+' 条唯一路径。原生表示尚未核实独立版等效实现。部分表示功能或参数覆盖有限。点击条目查看版本和输入。';
for(const [k,n] of Object.entries(meta.counts))el('#kind').add(new Option(k+' · '+n,k))
function render(){
const q=el('input').value.trim().toLowerCase(),kind=el('#kind').value,state=el('#state').value,main=el('main');main.replaceChildren()
const filtered=rows.filter(r=>(!kind||r.kind===kind)&&(!state||r.web===state)&&(!q||JSON.stringify(r).toLowerCase().includes(q)))
el('b').textContent=filtered.length+' 条'
for(const r of filtered){
const article=document.createElement('article');article.innerHTML='<span></span><details><summary></summary><small></small><pre></pre></details><em></em>'
article.querySelector('span').textContent=r.kind;article.querySelector('summary').textContent=r.key+(r.chord?'     '+r.chord:'');article.querySelector('em').textContent=r.web
article.querySelector('small').textContent=r.path||r.state||r.chord||r.key
article.querySelector('pre').textContent=(r.versions||[]).map(v=>('v'+v.version+(v.deprecated?' · 已弃用':'')+'\\n'+Object.entries(v.inputs).map(([key,type])=>key+'   '+type).join('\\n'))).join('\\n\\n')
main.append(article)
}}
document.addEventListener('input',render);render()
</script></html>"""
(audit/'Inventory.html').write_text(page.replace('CATALOG',data.replace('<',r'\u003c')),encoding='utf-8')
print(json.dumps({**meta,'unidentified':len(unidentified)},ensure_ascii=False))

