"""Apply a Flux detail patch to an explicit Unreal Python target, without saving assets."""
import json
import math
import re
from pathlib import Path
import unreal

def _property(obj, key):
    snake = re.sub(r'(?<!^)(?=[A-Z][a-z])', '_', re.sub('^b(?=[A-Z])', '', key)).lower()
    for name in (key, snake):
        try:
            return name, obj.get_editor_property(name)
        except Exception:
            pass
    raise ValueError('Unreal property unavailable: ' + key)

def _decode(before, value):
    if isinstance(before, unreal.EnumBase):
        enum = type(before)
        if not isinstance(value, str) or not value.isupper() or not isinstance(getattr(enum, value, None), enum):
            raise ValueError('Invalid enumeration value')
        return getattr(enum, value)
    if isinstance(before, (unreal.Color, unreal.LinearColor)):
        if not re.fullmatch(r'#[0-9a-fA-F]{6}', value):
            raise ValueError('Expected sRGB #RRGGBB')
        rgb = [int(value[i:i+2], 16) for i in (1, 3, 5)]
        if isinstance(before, unreal.LinearColor):
            rgb = [n/3294.6 if n <= 10 else ((n/255+.055)/1.055)**2.4 for n in rgb]
        return type(before)(r=rgb[0], g=rgb[1], b=rgb[2], a=before.a)
    if isinstance(before, (unreal.Vector, unreal.Vector2D, unreal.Vector4, unreal.Rotator)):
        keys = ['roll','pitch','yaw'] if isinstance(before, unreal.Rotator) else [k for k in 'xyzw' if hasattr(before, k)]
        if len(keys) != len(value) or not all(math.isfinite(n) for n in value):
            raise ValueError('Invalid vector length or component')
        return type(before)(**dict(zip(keys, value)))
    if isinstance(before, unreal.Name):
        return unreal.Name(value)
    if before is None or isinstance(before, unreal.Object):
        if not value:
            return None
        if not re.fullmatch(r'/(?:Game|Engine|Niagara)/[\w./-]+', value) or '..' in value:
            raise ValueError('Use an existing local asset path')
        loaded = unreal.load_asset(value)
        if not loaded:
            raise ValueError('Asset not found: ' + value)
        return loaded
    if type(before) is bool and type(value) is not bool:
        raise ValueError('Expected boolean')
    if type(before) in (float, int) and (type(value) not in (float, int) or not math.isfinite(value)):
        raise ValueError('Expected a finite number')
    if type(before) not in (float, int, bool, str):
        raise ValueError('Unsupported property type: '+type(before).__name__)
    return type(before)(value)

def _put(target, key, value, quiet=False):
    opts = {'notify_mode':unreal.PropertyAccessChangeNotifyMode.NEVER} if quiet and isinstance(target, unreal.Object) else {}
    parent, dot, tail = key.partition('.')
    name, before = _property(target, parent)
    if dot:
        if before is None or isinstance(before, unreal.Object) or '.' in tail:
            raise ValueError('Object traversal is not supported')
        _put(before, tail, value, quiet)
        target.set_editor_property(name, before, **opts)
    else:
        target.set_editor_property(name, _decode(before, value), **opts)

def apply_patch(target, patch, schema=None, quiet=False):
    """Accept only source-listed properties on a target supplied by the calling editor tool."""
    if schema is None:
        schema = json.loads((Path(__file__).resolve().parents[1]/'src'/'details-profile.json').read_text(encoding='utf-8'))['classes']
    scope = patch['scope']
    if patch.get('format') != 'flux-ue-properties-1' or scope not in schema or not isinstance(target, getattr(unreal, scope)):
        raise ValueError('Mismatched target or property format')
    allowed = set()
    owner = scope
    while owner in schema:
        allowed.update(f['key'] for f in schema[owner]['fields'])
        owner = schema[owner].get('parent')
    out = {'scope':scope,'applied':[],'skipped':{}}
    for key, value in patch['values'].items():
        try:
            if key.split('.')[0] not in allowed or not re.fullmatch(r'\w+(?:\.\w+)?', key):
                raise ValueError('Property is not in the source catalog')
            _put(target, key, value, quiet)
            out['applied'].append(key)
        except Exception as error:
            out['skipped'][key] = str(error)
    return out

def apply_file(target, filename):
    """Example: apply_file(my_component, r'D:\PointLightComponent.ue-details.json')."""
    patches = json.loads(Path(filename).read_text(encoding='utf-8-sig'))
    if not isinstance(patches, list):
        patches = [patches]
    results = []
    for patch in patches:
        if isinstance(target, getattr(unreal, patch['scope'], type(None))):
            results.append(apply_patch(target, patch))
        elif patch['scope'] == 'PostProcessSettings' and isinstance(target, unreal.PostProcessVolume):
            settings = target.get_editor_property('settings')
            results.append(apply_patch(settings, patch))
            target.set_editor_property('settings', settings)
    if not results:
        raise ValueError('No patch matches the supplied target')
    return results
