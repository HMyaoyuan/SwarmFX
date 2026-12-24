"""Run in the isolated CurveReview commandlet. Only transient objects are created."""
import json
import math
import sys
from pathlib import Path
import unreal
root = Path(unreal.Paths.convert_relative_path_to_full(unreal.Paths.project_dir()))
sys.path.insert(0, str(root))
import apply_details
data = json.loads((root/'details-probe.json').read_text(encoding='utf-8'))
schema = json.loads((root/'details-schema.json').read_text(encoding='utf-8'))
report = []
for patch in data:
    cls = getattr(unreal,patch['scope'])
    target = cls()
    # Empty scratch meshes have no render LODs. Avoid invoking their rebuild code.
    result = apply_details.apply_patch(target, patch, schema, quiet=patch['scope']=='SkeletalMesh')
    result['verified'] = []
    for key in result['applied']:
        actual = target
        for path in key.split('.'):
            _, actual = apply_details._property(actual,path)
        expected = patch['values'][key]
        if isinstance(actual,unreal.EnumBase):actual = actual.name
        elif isinstance(actual,unreal.Name):actual = str(actual)
        elif isinstance(actual,unreal.Color):actual = '#%02x%02x%02x'%(actual.r,actual.g,actual.b)
        elif isinstance(actual,unreal.LinearColor):
            rgb = [round(255*(12.92*x if x <= .0031308 else 1.055*x**(1/2.4)-.055)) for x in [actual.r,actual.g,actual.b]]
            actual = '#%02x%02x%02x'%tuple(rgb)
        elif isinstance(actual,(unreal.Vector,unreal.Vector4)):actual = [getattr(actual,x) for x in 'xyzw' if hasattr(actual,x)]
        if isinstance(actual,float):ok = math.isclose(actual,expected,abs_tol=1e-5,rel_tol=1e-5)
        elif isinstance(actual,list):ok = all(abs(x-y)<1e-5 for x,y in zip(actual,expected))
        else:ok = actual==expected
        if ok:result['verified'].append(key)
        else:result['skipped'][key] = 'read back '+str(actual)+' expected '+str(expected)
    report.append(result)
(root/'details-readback.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
assert not any(r['skipped'] for r in report), str([r['skipped'] for r in report if r['skipped']])
print('Transient details readback',sum(len(r['verified']) for r in report))
