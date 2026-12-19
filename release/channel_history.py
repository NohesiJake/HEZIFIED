"""Enumerate reachable manifest transitions. Use object IDs, never installed files."""
import json
import re
import subprocess
from pathlib import Path
from store_check import retained_choice

CHANNELS = ('stable','overnight/v0.1.0-beta','development/v0.3.2',
            'development/v0.3.3','release/0.3.4-candidate')
TESTING = 'release/0.5.0-candidate'
DEV04_BRANCH = 'release/0.5.2-candidate'
DEV05_BRANCH = 'release/0.5.3-candidate'
DEV03_BRANCH = 'release/0.5.1-candidate'
REPO = 'NohesiJake/HEZIFIED'
REMOTE = 'https://github.com/'+REPO+'.git'
STORE = 'b744890f90ada37226336b132d726242be85c177'
SPEC = 'apps/hezified/app.json'
R02 = 'b4d0c07e2d68fbc40d9d1d84322e743712f9f1a7'


def need(condition, message):
    if not condition:
        raise ValueError(message)


def git(*args, data=None, cwd=None):
    return subprocess.run(['git','--no-replace-objects',*args],input=data,
                          stdout=subprocess.PIPE,cwd=cwd,check=True).stdout


def resolve(rev):
    return git('rev-parse','--verify','--end-of-options',rev+'^{commit}').decode().strip()


def full(rev):
    need(re.fullmatch('[0-9a-f]{40}',rev) and resolve(rev)==rev, 'Expected a full commit SHA')
    return rev


def history(refs, extras=()):
    """Check every reachable snapshot, including merges, for moved/renamed apps."""
    heads=list(dict.fromkeys(list(refs.values())+list(extras)))
    commits=git('rev-list','--topo-order',*heads).decode().splitlines()
    # Batch the per-commit lookups to avoid spawning a process per blob.
    files=['apps/hezified_play/app.json',SPEC,'kit/runtime/mgu.js','mgu-repo.json']
    names=git('log','-m','--format=','--name-only','--no-renames',*heads,'--','apps/*/app.json').decode().splitlines()
    need(set(names)-{''}<=set(files),'Additional app identity needs manual review')
    queries=[c+':'+f for c in commits for f in files]
    lines=git('cat-file','--batch-check=%(objectname)',data=('\n'.join(queries)+'\n').encode()).decode().splitlines()
    need(len(lines)==len(queries),'Incomplete manifest enumeration')
    ids=dict(zip(queries,lines))
    objects=sorted({x for x in lines if not x.endswith(' missing')})
    import io
    stream=io.BytesIO(git('cat-file','--batch',data=('\n'.join(objects)+'\n').encode()))
    blobs={}
    for oid in objects:
        name,kind,size=stream.readline().decode().split()
        need(oid==name and kind=='blob','Invalid historical object')
        blobs[oid]=stream.read(int(size))
        need(stream.read(1)==b'\n','Truncated historical object')
    public={k:set(git('rev-list',v).decode().splitlines()) for k,v in refs.items()}
    records={}
    for sha in commits:
        paths=[p for p in files[:2] if ids[sha+':'+p] in blobs]
        if not paths:
            need(ids[sha+':mgu-repo.json'] not in blobs,'Historical catalog missing application '+sha)
            continue
        need(len(paths)==1,'Multiple historical app manifests')
        path=paths[0]
        oid=ids[sha+':'+path]
        meta=json.loads(blobs[oid])
        runtime=blobs[ids[sha+':'+files[2]]]
        cat=json.loads(blobs[ids[sha+':'+files[3]]])
        need(b"path.join(DATA_DIR, 'settings.json')" in runtime and b"path.join(APP_ROOT, 'data')" in runtime,
             'Unknown historical settings namespace '+sha)
        need(cat['apps']['path']=='apps/*' and cat['apps']['manifest']=='app.json','Historical discovery changed')
        identity=meta['id']
        expected={'hezified':('HZ01','HEZIFIED'),'hezified_play':('HZPL','HEZIFIED PLAY')}
        need(identity in expected and expected[identity]==(meta['loggingId'],meta['title']) and
             meta['vendor']=='HEZIFIED' and path=='apps/'+identity+'/app.json','Unexpected historical identity '+sha)
        row=records.setdefault(oid,dict(sha=sha,manifest=oid,path=path,id=identity,loggingId=meta['loggingId'],
            title=meta['title'],vendor=meta['vendor'],numeric=meta['version'],requires=meta.get('requires'),
            version=meta.get('releaseVersion',meta['version'])+'-'+sha[:8],settings=meta['settings'],
            channels=[],commits=[],namespace='data/settings.json'))
        row['commits'].append(sha)
        row['channels']=sorted(set(row['channels'])|{k for k,h in public.items() if sha in h})
    return list(records.values())


def validate(rows, candidate):
    ver=lambda v:tuple(int(x) for x in v.split('.'))
    after={s['key']:s for s in candidate['settings']}
    for old in rows:
        if old['id']!='hezified':
            continue
        if old['channels']:
            need(ver(old['numeric'])<ver(candidate['version']),'Already distributed version '+old['numeric'])
        for item in old['settings']:
            key=item['key']
            if key in ('demo','vehicleSession'):
                need(key not in after,'Retired demo field')
                continue
            now=after.get(key)
            need(now and now['type']==item['type'],'Historical field changed '+key)
            lost={x[0] for x in item.get('options',[]) if not retained_choice(now,x[0])}
            need(not lost,'Historical option missing '+key+': '+str(sorted(lost)))


if __name__=='__main__':
    import sys
    dest=Path(sys.argv[1])
    rows=history({b:resolve('origin/'+b) for b in (*CHANNELS, TESTING, DEV03_BRANCH, DEV04_BRANCH, DEV05_BRANCH)},[resolve(x) for x in sys.argv[2:]])
    dest.write_text(json.dumps(rows),'utf8')
    print(len(rows),'manifests for',sum(len(r['commits']) for r in rows),'application commits')
    validate(rows,json.loads(Path(SPEC).read_text('utf8')))
