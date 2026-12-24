"""Local editor commandlet. Keep the reference data outside the web bundle."""
import json, os, hashlib
from pathlib import Path
import unreal
out=Path(os.getenv('FLUX_PROJECT','E:/UEWork/FluxNiagara58'))/'Audit'
root=Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.engine_dir()))/'Plugins/FX/Niagara/Content/DefaultAssets/Curves/Templates'
result={}
meta={}
for file in sorted(root.glob('*.uasset')):
    name=file.stem
    curve=unreal.load_asset('/Niagara/DefaultAssets/Curves/Templates/'+name+'.'+name)
    if not isinstance(curve,unreal.CurveFloat):
        continue
    result[name]=[curve.get_float_value(i/256) for i in range(257)]
    meta[name]=hashlib.sha1(file.read_bytes()).hexdigest()
if not result:
    raise RuntimeError('No curve assets loaded')
out.mkdir(exist_ok=True,parents=True)
(out/'curve-samples.json').write_text(json.dumps(result),encoding='utf-8')
(out/'curve-provenance.json').write_text(json.dumps({'version':unreal.SystemLibrary.get_engine_version(),'hashes':meta}),encoding='utf-8')
print('Flux curve reference count',len(result))
