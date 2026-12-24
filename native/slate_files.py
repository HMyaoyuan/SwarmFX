"""List the specific editor file references consumed by the loopback stylesheet."""
import json
import re
from pathlib import Path

def slate_names():
    base = Path(__file__).resolve().parent
    source = (base/'appearance.mjs').read_text('utf-8')
    profile = json.loads((base.parent/'src/editor-profile.json').read_text('utf-8'))
    paths = {b['path'] for b in profile['brushes'].values()}
    for key, folder in re.findall(r"\b([ncs])=from\('([\w/-]+)'\)", source):
        paths.update(folder+'/'+p for p in re.findall(r"\b"+key+r"\('([\w./-]+)'\)", source))
    paths.update('Content/Slate/Fonts/Roboto-'+w+'.ttf' for w in ['Regular', 'Bold'])
    paths.add('Content/Editor/Slate/Fonts/FontAwesome.ttf')
    roots = ('Content/Slate/', 'Content/Editor/Slate/', 'Plugins/FX/Niagara/Content/Slate/')
    if not all(p.startswith(roots) and '..' not in p and p.endswith(('.ttf','.png','.svg')) for p in paths):
        raise ValueError('Unexpected editor resource path')
    return {('Engine/'+p).lower() for p in paths}
