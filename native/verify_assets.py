"""Load each stock Niagara package in an unattended editor without modifying or saving assets."""
from pathlib import Path
import unreal, json, os, hashlib, re
engine=Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.engine_dir()))
content=engine/'Plugins/FX/Niagara/Content'
out=Path(os.getenv('FLUX_PROJECT','E:/UEWork/FluxNiagara58'))/'Audit'
out.mkdir(exist_ok=True,parents=True)
version=unreal.SystemLibrary.get_engine_version()
report={'version':version,'items':{}}
path=out/('loads-'+version.split('-')[0]+'.json')
for i,file in enumerate(sorted(content.rglob('*.uasset'))):
    name='/Niagara/'+file.relative_to(content).with_suffix('').as_posix()
    row=report['items'][name]={'digest':hashlib.sha1(file.read_bytes()).hexdigest()}
    try:
        asset=unreal.load_asset(name+'.'+file.stem)
        if asset is None:
            raw=file.read_bytes()
            if b'ObjectRedirector' in raw:
                dest=next((s.decode() for s in re.findall(rb'/Niagara/[\w/]+\.\w+',raw) if not s.startswith((name+'.').encode())),None)
                if dest:
                    asset=unreal.load_asset(dest)
                    row['redirectTarget']=dest
        if asset is None:raise RuntimeError('Failed to load by object path')
        row.update(kind=asset.get_class().get_name(),resolved=asset.get_path_name())
    except Exception as error:row['error']=str(error)[:200]
    if (i+1)%100==0:
        print('Flux Niagara package load count',i+1)
        path.write_text(json.dumps(report),encoding='utf-8')
path.write_text(json.dumps(report),encoding='utf-8')
print('Flux Niagara package load result',len(report['items']),sum('error' in row for row in report['items'].values()))
