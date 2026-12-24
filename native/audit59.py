"""Reproducible, private UE 5.9 source/catalog comparison. No engine content is bundled."""
from pathlib import Path
from collections import Counter
from slate_files import slate_names
import os, json, re, hashlib, datetime, xml.etree.ElementTree as ET, subprocess
project=Path(__file__).resolve().parents[1]
root=Path(os.getenv('UE59_SOURCE','E:/UEWork/UnrealEngine-5.9.0-release'))
old=Path(os.getenv('UE58_ENGINE','D:/Program Files/Epic Games/UE_5.8/Engine'))
audit=Path(os.getenv('FLUX_PROJECT','E:/UEWork/FluxNiagara58'))/'Audit'
out=project/'test-output'
engine=root/'Engine'
ng=engine/'Plugins/FX/Niagara'
def read(p):return p.read_text('utf-8-sig',errors='replace')
def load(p):return json.loads(read(p))
def dump(o):return json.dumps(o,ensure_ascii=False,separators=(',',':'))
def rel(p):return p.relative_to(engine).as_posix()
def digest(p):return hashlib.sha1(p.read_bytes()).hexdigest()
def emit(lane,group,key,source,status='仅目录',evidence='',**more):
    rows.append(dict(lane=lane,group=group,key=key,source=source,status=status,evidence=evidence,**more))
def active(text):
    return re.sub(r'/\*.*?\*/|//[^\n]*',lambda m:'\n'*m.group().count('\n'),text,flags=re.S)
def norm(s):return ' '.join(s.split())
ver=load(engine/'Build/Build.version')
if (ver['MajorVersion'],ver['MinorVersion'])!=(5,9):raise RuntimeError('Expected UE 5.9')
rows=[]
audit.mkdir(parents=True,exist_ok=True)
reports={f:load(out/(f+'.json')) for f in ('production','particle-gpu','material-gpu','stage-gpu')}
checks=[{**r,'file':k} for k,o in reports.items() for r in o['rows']]
native=load(audit/'Inventory.json')
native_load=load(audit/'loads-5.8.0.json')['items']
if any('kind' not in v for v in native_load.values()):raise ValueError('Native package load failures remain')
olditems={r['path']:r for r in native['rows'] if 'path' in r}
curveRef=load(audit/'curve-provenance.json') if (audit/'curve-provenance.json').is_file() else {'hashes':{}}
curves={r['key']:r for r in checks if r['group']=='默认曲线' and 'error' in r}
configured=re.findall(r'^\+CurveTemplates=.*?/Templates/(\w+)\.',read(ng/'Config/DefaultNiagara.ini'),re.M)
if not configured or len(set(configured))!=len(configured):raise ValueError('Missing or duplicate templates in 5.9 ini')
prefix='Engine/Plugins/FX/Niagara/Content/'
manifest=ET.parse(engine/'Build/Commit.gitdeps.xml').getroot()
files={f.get('Name'):f.get('Hash') for f in manifest.find('Files') if f.get('Name').startswith(prefix)}
if not files:raise ValueError('No Niagara files in manifest')
stats=Counter()
requested=slate_names()
brushes={f.get('Name'):f.get('Hash') for f in manifest.find('Files') if f.get('Name').lower() in requested}
if len(brushes)!=len(requested):raise ValueError('Editor resource missing from dependency manifest')
for resource,expected in sorted(brushes.items()):
    file=root/resource
    use_source=file.is_file()
    candidate=file if use_source else old/rel(file)
    observed=digest(candidate) if candidate.is_file() else ''
    matches=observed==expected
    stats['slateFiles']+=1
    if matches:stats['slateVerified']+=1
    note=('5.9 源码目录' if use_source else '本机安装目录')+'。仅核对资源文件内容，尺寸、颜色和交互需另行验证。'
    emit('Slate 资源','字体' if file.suffix.lower()=='.ttf' else '图标',file.name,rel(file),'文件校验' if matches else '待验证',note,sha1=observed,expected=expected)
natives={}
for name,expected in sorted(files.items()):
    file=root/name
    h=digest(file) if file.is_file() else ''
    if h!=expected:raise ValueError('Missing or mismatched 5.9 file '+name)
    stats['manifest']+=1
    path=name[len(prefix):]
    if not file.suffix.lower()=='.uasset':
        emit('Niagara 内容','配套文件',path,rel(file),'文件校验','与 Epic 清单一致，未验证用途',sha1=h)
        continue
    if file.read_bytes()[:4]!=bytes.fromhex('c1832a9e'):raise ValueError('Not a UE asset '+name)
    stats['assets']+=1
    alias='/Niagara/'+path[:-7]
    older=old/'Plugins/FX/Niagara/Content'/path
    oldhash=digest(older) if older.is_file() else ''
    same=h==oldhash
    stats['same' if same else 'changed']+=1
    kind={'DynamicInputs':'动态输入','Modules':'模块','Functions':'函数','ParameterDefinitions':'参数定义'}.get(path.split('/')[0],path.split('/')[0])
    key=file.stem
    previous=olditems.get(alias) if same else None
    load58=native_load.get(alias,{})
    if oldhash!=load58.get('digest'):raise ValueError('Missing or stale 5.8 load evidence for '+alias)
    stats['redirected' if load58.get('redirectTarget') else 'direct']+=1
    info='与 5.8 文件相同' if same else '与 5.8 文件不同，不能沿用旧版签名'
    state='仅目录' if same else '版本差异'
    args={'sha1':h,'oldSha1':oldhash,'asset':alias,'load58':load58}
    info+='。5.8 '+('读取重定向的目标' if load58.get('redirectTarget') else '直接载入')+' '+load58['kind']
    if previous and previous.get('versions'):
        args['versions58']=previous['versions']
        stats['known']+=1
        info+='。可展开查看 5.8 命令行导出的参数与版本'
    if path.startswith('DefaultAssets/Curves/Templates/') and key in configured:
        kind='默认曲线'
        if key in curves and same and curveRef['hashes'].get(key)==h:
            state='数值对照'
            info=curves[key]['test']+'。两版资产哈希相同，未对照原生 5.9 编辑器'
            stats['numeric']+=1
        natives[key]=h
    emit('Niagara 内容',kind,key,rel(file),state,info,**args)
if set(configured)!=set(natives):raise ValueError('Curve template references do not resolve')
actual=set(p.relative_to(root).as_posix() for p in (ng/'Content').rglob('*.uasset'))
requested=set(k for k in files if k.endswith('.uasset'))
if actual!=requested:raise ValueError('Local files differ from manifest '+str(actual^requested)[:500])
scope='NiagaraEditor Niagara NiagaraShader MaterialEditor LevelEditor CurveEditor StaticMeshEditor SkeletalMeshEditor Persona AnimationEditor AnimationEditorWidgets AnimationBlueprintEditor AnimGraph AnimationModifiers AnimationEditMode SkeletonEditor Sequencer SequencerCore SequencerWidgets MovieSceneTools MovieSceneCaptureDialog SceneOutliner PropertyEditor ContentBrowser ContentBrowserData EditorViewport GraphEditor BlueprintGraph MaterialUtilities AssetTools UnrealEd Kismet WorkspaceMenuStructure'.split()
paths={name:(ng/'Source'/name if name.startswith('Niagara') else engine/'Source/Editor'/name) for name in scope}
for d in ('Runtime/Engine/Classes','Runtime/Engine/Public','Runtime/CinematicCamera','Runtime/MovieSceneTracks','Runtime/MovieScene'):
    paths[d]=engine/'Source'/d
for d in ('MovieScene/MovieRenderPipeline','MovieScene/SequencerScripting','FX/NiagaraExtras','FX/NiagaraSimCaching','FX/NiagaraFluids','Animation/ControlRig','Interchange/Editor'):
    path=engine/'Plugins'/d/'Source'
    if path.exists():paths[d]=path
op_map={'Color':'Constant3Vector','Scalar':'Constant','Parameter':'ScalarParameter','Lerp':'LinearInterpolate','NormalWS':'VertexNormalWS','CameraVector':'CameraVectorWS','ParticleAlpha':'ParticleColor'}
tested_ops={op_map.get(r['key'],r['key']):r for r in checks if r['group']=='材质表达式'}
tested_variables={r['key'] for r in checks if r['group']=='内置变量'}
cmds={r['key']:r['web'] for r in native['rows'] if r['kind']=='编辑器命令'}
classpattern=re.compile(r'\bclass\s+(?:\w+_API\s+)?((?:UMaterialExpression|UNiagaraDataInterface|UNiagara\w+RendererProperties|UNiagaraStatelessModule|UMovieScene\w+Track|UAnimGraphNode|UAnimNotify|UAnimModifier|UInterchange\w*Factory|UMoviePipeline\w+Setting)\w*)\s*(?:final\s*)?:\s*public\s+(\w+)')
def classify(key):
    for k,kind in [('UMaterialExpression','材质表达式类'),('UNiagaraDataInterface','Niagara 数据接口类'),('UNiagaraStatelessModule','轻量模块类'),('UMovieScene','序列轨道类'),('UAnimGraphNode','动画图节点类'),('UAnim','动画通知和修饰类'),('UInterchange','导入工厂类'),('UMoviePipeline','Movie Pipeline 设置类')]:
        if key.startswith(k):return kind
    return 'Niagara 渲染器类'
seen=set()
for name,folder in paths.items():
    if not folder.exists():continue
    for path in sorted(folder.rglob('*')):
        if path.suffix not in ('.cpp','.h','.inl') or path in seen:continue
        seen.add(path)
        raw=read(path)
        if not any(t in raw for t in ('UI_COMMAND','AddTab(','UMaterialExpression','UNiagara','UMovieScene','UAnim','UInterchange','UMoviePipeline','FPostProcessSettings')):continue
        code=active(raw)
        def ref(m):return rel(path)+'#L'+str(code.count('\n',0,m.start())+1)
        if path.name=='NiagaraModule.cpp':
            for m in re.finditer(r'(\w+)\s*=\s*FNiagaraVariable\(\s*([^;\n]*?),\s*TEXT\("([\w.]+)"\)\s*\)',code):
                emit('Niagara 变量',m[3].split('.')[0],m[3],ref(m),'相关实现已测' if m[3] in tested_variables else '仅目录',('Web 同名变量通过 CPU 与 GPU 标量读回，UE 语义待核对。' if m[3] in tested_variables else '')+m[1]+' · '+m[2].replace('FNiagaraTypeDefinition::',''))
        if 'UI_COMMAND' in code:
            for m in re.finditer(r'\bUI_COMMAND(?:_EXT)?\s*\(\s*([^;]{1,2000}?)\s*\)\s*;',code):
                a=norm(m[1])
                args=a.split(',',2)
                key=args[1].strip() if '_EXT' in m[0][:16] and len(args)>1 else args[0].strip()
                if not re.fullmatch(r'[\w.>\-:\[\]]+',key):continue
                label=re.search(r'"([^"]+)"',a)
                chord=re.findall(r'FInputChord\s*\(([^)]*)\)',a)
                note=(label[1] if label else '')+'　'+' / '.join(v.replace('EKeys::','').replace('EModifierKey::','') for v in chord if v)
                state='仅目录'
                if name=='NiagaraEditor' and cmds.get(key) in ('有对应操作','部分对应'):
                    state='有相关操作';note+='。快捷键和上下文仍待逐项对照'
                emit('编辑器命令',name,key,ref(m),state,note)
        if 'AddTab' in code:
            for m in re.finditer(r'\bAddTab\(\s*([^,\n]{1,160}),\s*ETabState::(\w+)',code):
                emit('面板布局',name,norm(m[1]),ref(m),'仅目录',m[2])
        if path.suffix!='.h':continue
        for m in classpattern.finditer(code):
            key,base=m.groups()
            if key in ('UNiagaraDataInterface','UMaterialExpression'):continue
            kind=classify(key)
            match=tested_ops.get(key[len('UMaterialExpression'):]) if kind=='材质表达式类' else None
            state='相关实现已测' if match else '仅目录'
            note='基类 '+base
            if match:note+='。Web 实现 '+match['key']+' 已运行，未核对 UE 输入、默认值或色彩空间'
            emit('引擎类型',kind,key,ref(m),state,note)
        if path.name in ('Scene.h','PostProcessVolume.h','CineCameraComponent.h','CameraComponent.h','LightComponent.h','PointLightComponent.h','SkyLightComponent.h','LightComponentBase.h','DirectionalLightComponent.h','SpotLightComponent.h','ExponentialHeightFogComponent.h','NiagaraSystem.h','NiagaraEmitter.h','NiagaraComponent.h','NiagaraEffectType.h','NiagaraRendererProperties.h','Material.h','MaterialInstance.h') or ('Niagara' in path.name and path.name.endswith('RendererProperties.h')):
            for m in re.finditer(r'\bUPROPERTY\s*\(([^;{}]{0,1800})\)\s*([^;{}]{1,400});',code):
                declaration=norm(m[2]).split('=')[0].split(' : ')[0].strip()
                ident=re.search(r'(\w+)\s*(?:\[[^\]]*\])?(?:\s*:\s*\d+)?$',declaration)
                if ident:emit('属性声明',path.stem,ident[1],ref(m),'仅目录',declaration[:130])
stats['sourceFiles']=len(seen)
for item in checks:
    testfile={'production':'production.test','particle-gpu':'particle-grid','material-gpu':'material-gpu','stage-gpu':'stage-gpu'}[item['file']]
    state='GPU 回读' if item['file']!='production' else '程序测试'
    emit('Web 运行用例',item['group'],item['key'],'tests/'+testfile+'.mjs',state,item['test'],result=item)
for what,note in [
('UE 5.9 原生会话','未编译 5.9 编辑器，未做同版本截图、布局、交互回放和运行时差分。'),
('Niagara 栈与脚本','Web 支持部分模块、参数和表达式。未执行全部脚本版本、数据接口、事件、渲染器或 HLSL。'),
('材质','每项 GPU 用例对应一个输入场景，未覆盖所有引脚组合、纹理采样、材质函数、Substrate 或跨后端数值。'),
('关卡与摄影机','有自建预览场景。光照、曝光、雾、焦距、后期和默认关卡外观均未与 UE 逐帧对照。'),
('动画与导入','小型测试夹具不能证明任意 FBX、骨骼重定向、动画蓝图、约束或 Control Rig 一致。'),
('Houdini','仅验证 ASCII 点缓存测试数据。未验证 HDA、Houdini Engine 或二进制缓存。'),
('完整性边界','扫描指定源码目录里的显式声明，包含内部、抽象或废弃项。运行时注册、宏展开、插件、用户内容、继承和本地化不一定完整。')]:
    emit('未完成项','待验证',what,'', '待验证',note)
meta={'timestamp':datetime.datetime.now().isoformat(timespec='seconds'),'engine':'5.9.0','curveEngine':curveRef.get('version'),'stats':dict(stats),'configured':configured,'sourceRoots':[rel(p) for p in paths.values() if p.exists()],'gpu':reports['particle-gpu']['device'],'testedVariables':len(tested_variables),'counts':dict(Counter(r['lane'] for r in rows)),'kinds':dict(Counter(r['group'] for r in rows if r['lane']=='引擎类型'))}
data=dump({'meta':meta,'rows':rows})
(audit/'UE59.json').write_text(data,encoding='utf-8')
template=read(Path(__file__).with_name('audit59.html'))
doc=template.replace('/*REPORT*/null',data.replace('<',r'\u003c'))
(audit/'UE59.html').write_text(doc,encoding='utf-8')
if (audit/'Inventory.html').exists():
    olddoc=read(audit/'Inventory.html')
    if 'id="ue59-audit"' not in olddoc:(audit/'Inventory58.html').write_text(olddoc,encoding='utf-8')
if (audit/'Inventory58.html').exists():
    olddoc=read(audit/'Inventory58.html')
    doc=doc.replace('/*LEGACY*/null',dump(olddoc).replace('<',r'\u003c'))
(audit/'Inventory.html').write_text(doc,encoding='utf-8')
print(dump({k:v for k,v in meta.items() if k!='sourceRoots'}))

