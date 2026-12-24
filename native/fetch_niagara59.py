"""Fetch the manifest's Niagara content or, with --slate, the editor's local brush and font references."""
import sys
from slate_files import slate_names
from pathlib import Path,PurePosixPath
import concurrent.futures,gzip,hashlib,io,re,os,json,time,urllib.request,xml.etree.ElementTree as ET

root=Path(os.getenv('UE59_SOURCE','E:/UEWork/UnrealEngine-5.9.0-release')).resolve()
manifest=ET.parse(root/'Engine/Build/Commit.gitdeps.xml').getroot()
prefix='Engine/Plugins/FX/Niagara/Content/'
if sys.argv[1:]==['--slate']:
    requested=slate_names()
    files=[f for f in manifest.find('Files') if f.get('Name').lower() in requested]
    if len(files)!=len(requested):raise ValueError('Editor resource missing in release manifest')
    prefix='Engine/'
elif not sys.argv[1:]:
    files=[f for f in manifest.find('Files') if f.get('Name').startswith(prefix)]
else:raise SystemExit('Usage: fetch_niagara59.py [--slate]')
blobs={b.get('Hash'):b for b in manifest.find('Blobs')}
packs={p.get('Hash'):p for p in manifest.find('Packs')}
groups={}
for f in files:
    key=f.get('Hash')
    assert re.fullmatch('[0-9a-f]{40}',key)
    path=PurePosixPath(f.get('Name'))
    assert '..' not in path.parts and '\\' not in str(path) and ':' not in str(path)
    target=(root/path).resolve()
    assert target.is_relative_to(root/prefix)
    if target.is_file():
        if hashlib.sha1(target.read_bytes()).hexdigest()==key:continue
        raise RuntimeError('Existing file differs. Kept unchanged '+str(target))
    groups.setdefault(blobs[key].get('PackHash'),[]).append((target,key))
def install(pk):
    pack=packs[pk]
    folder=pack.get('RemotePath')
    assert re.fullmatch('[A-Za-z0-9_-]+',folder) and re.fullmatch('[0-9a-f]{40}',pk)
    url='https://cdn.unrealengine.com/dependencies/'+folder+'/'+pk
    for i in range(3):
        try:
            with urllib.request.urlopen(url,timeout=18) as resp:
                binary=resp.read(96*1024**2)
            size=int(pack.get('Size'))
            assert size<180*1024**2
            with gzip.GzipFile(fileobj=io.BytesIO(binary)) as stream:buf=stream.read(size+1)
            assert len(buf)==size and hashlib.sha1(buf).hexdigest()==pk
            break
        except Exception as e:
            if i==2:return (pk,str(e))
            time.sleep(1+i)
    for dest,key in groups[pk]:
        blob=blobs[key]
        start=int(blob.get('PackOffset'));data=buf[start:start+int(blob.get('Size'))]
        if hashlib.sha1(data).hexdigest()!=key:raise ValueError('Invalid data '+key)
        dest.parent.mkdir(parents=True,exist_ok=True)
        with dest.open('xb') as out:out.write(data)
    return None
if __name__=='__main__':
    print('Required packs:',len(groups),flush=True)
    with concurrent.futures.ThreadPoolExecutor(8) as pool:
        results=list(pool.map(install,groups))
    failed=list(filter(None,results))
    print('Verified',len(files)-sum(len(groups[pk]) for pk,msg in failed),'of',len(files),'files')
    if failed:print('Failed',len(failed),failed[:2]);raise SystemExit(1)
