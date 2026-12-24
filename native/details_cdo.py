"""Read-only reference pass in a private 5.8 commandlet project. No asset edits."""
import json, math, os, re
from pathlib import Path
import unreal

root = Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()))
schema = json.loads((root / 'details-schema.json').read_text(encoding='utf-8'))
data = {'version':unreal.SystemLibrary.get_engine_version(),'classes':{},'enums':{},'unreadable':{}}
def get(obj,key):
    for name in [key, re.sub(r'(?<!^)(?=[A-Z][a-z])','_',re.sub('^b(?=[A-Z])','',key)).lower()]:
        try:
            return obj.get_editor_property(name)
        except Exception:
            pass
    raise ValueError(key)
def serialize(value):
    if value is None: return None
    if isinstance(value, (str,bool,int)): return value
    if isinstance(value, float): return value if math.isfinite(value) else 0
    if isinstance(value, unreal.EnumBase):
        cls=type(value)
        name=cls.__name__
        if name not in data['enums']:
            data['enums'][name]=[k for k in dir(cls) if k.isupper() and not k.startswith('_') and isinstance(getattr(cls,k),cls)]
        return {'enum': name,'value':value.name}
    if isinstance(value,(unreal.Color,unreal.LinearColor)): return [getattr(value,k) for k in 'rgba']
    if isinstance(value,(unreal.Vector,unreal.Vector2D,unreal.Vector4)): return [getattr(value,k) for k in 'xyzw' if hasattr(value,k)]
    if isinstance(value,unreal.Rotator):return [value.roll,value.pitch,value.yaw]
    if isinstance(value,unreal.Name):return str(value)
    if isinstance(value,unreal.Object):return {'asset':value.get_path_name()}
    if isinstance(value,unreal.Array):return {'count':len(value)}
    if hasattr(value,'export_text'):
        s=value.export_text()
        if len(s)<800:return {'struct':s}
    return {'type':type(value).__name__}
for owner,entry in schema.items():
    cls=getattr(unreal,owner,None)
    if not cls:continue
    try:
        obj=cls() if owner=='PostProcessSettings' else unreal.get_default_object(cls)
    except Exception:
        continue
    if not obj:continue
    d={}
    parent=owner
    while parent in schema:
        for prop in schema[parent]['fields']:
            key=prop['key']
            try:d[key]=serialize(get(obj,key))
            except Exception as err:data['unreadable'].setdefault(owner,[]).append([key,str(err)[:75]])
        parent=schema[parent].get('parent')
    data['classes'][owner]=d
(root/'details-defaults.json').write_text(json.dumps(data,ensure_ascii=False,allow_nan=False),encoding='utf-8')
print('Flux reference', len(data['classes']),len(data['enums']),sum(map(len,data['classes'].values())))
