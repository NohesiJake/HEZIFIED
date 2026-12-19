"""Prepare a sealed five-branch proposal. No network unless requested explicitly."""
import argparse
import hashlib
import io
import json
import os
import re
import subprocess
import sys
import tempfile
import uuid
import zipfile
from pathlib import Path

from channel_history import (CHANNELS, TESTING, DEV03_BRANCH, DEV04_BRANCH, DEV05_BRANCH, REPO, REMOTE, STORE, SPEC, R02, git, full,
                             resolve, history, validate, need)
import store_check as gate

ROOT=Path(__file__).resolve().parents[1]
RELEASE_EMAIL='357148148+NohesiJake@users.noreply.github.com'
DEFAULTS={'stable','release/0.3.4-candidate'}
QUALIFICATIONS={'id7','id8','factory_handback','legacy_in_place','second_update',
                'one_tile','ci','private_material_review','release_approval'}


def checksum(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def write(p, data):
    with p.open('x', encoding='utf-8', newline='\n') as output:
        json.dump(data,output,indent=2,sort_keys=True)
        output.write('\n')


def load(p):
    return json.loads(p.read_text(encoding='utf-8'))


def identity():
    for command in (['remote','get-url','--all','origin'],['remote','get-url','--push','--all','origin']):
        need(git(*command).decode().splitlines()==[REMOTE],'Unexpected origin')
    need(git('rev-parse','--is-shallow-repository').strip()==b'false','Need full history')
    need(not sys.flags.optimize and not os.environ.get('PYTHONOPTIMIZE'),'Tests require assertions')
    need(Path.cwd().resolve()==ROOT,'Run from checkout root')
    need(not git('status','--porcelain','--untracked-files=all'),'Dirty checkout')
    need(not git('for-each-ref','refs/replace'),'Replacement objects are not release evidence')


def pins_ok(pins):
    need(set(pins)=={'repository','refs','default'} and pins['repository']==REPO,'Wrong repository')
    need(pins['default'] in DEFAULTS,'Unreviewed default source')
    need(set(pins['refs'])==set(CHANNELS),'Incomplete or unexpected destination list')
    for oid in pins['refs'].values():
        full(oid)
    git('merge-base','--is-ancestor',R02,pins['refs']['release/0.3.4-candidate'])


def remote_state():
    lines=git('ls-remote','--symref',REMOTE,'HEAD','refs/heads/*','refs/tags/*').decode().splitlines()
    need(gate.DEV02+'\trefs/heads/'+TESTING in lines,'Frozen DEV02 reference missing or changed')
    need(gate.DEV03+'\trefs/heads/'+DEV03_BRANCH in lines,'Frozen DEV03 reference missing or changed')
    need(gate.DEV04+'\trefs/heads/'+DEV04_BRANCH in lines,'Frozen DEV04 reference missing or changed')
    need(gate.DEV05+'\trefs/heads/'+DEV05_BRANCH in lines,'Frozen DEV05 reference missing or changed')
    refs={}
    default=None
    for line in lines:
        obj,name=line.split('\t')
        if name=='HEAD' and obj.startswith('ref: refs/heads/'):
            default=obj.split('refs/heads/',1)[1]
        if name.startswith('refs/heads/') and name[11:] in CHANNELS:
            refs[name[11:]]=obj
        need(not name.startswith('refs/tags/'),'New tag sources require review')
    return {'repository':REPO,'default':default,'refs':refs}


def local_state(pins):
    need(resolve('refs/remotes/origin/'+TESTING)==gate.DEV02,'Frozen DEV02 reference changed')
    need(resolve('refs/remotes/origin/'+DEV03_BRANCH)==gate.DEV03,'Frozen DEV03 reference changed')
    need(resolve('refs/remotes/origin/'+DEV04_BRANCH)==gate.DEV04,'Frozen DEV04 reference changed')
    need(resolve('refs/remotes/origin/'+DEV05_BRANCH)==gate.DEV05,'Frozen DEV05 reference changed')
    return dict(pins,refs={b:resolve('refs/remotes/origin/'+b) for b in CHANNELS})


def scan(tree):
    # The candidate's dev ancestors are deliberately NOT parents of the release.
    # Inspect every file, including blobs reused from a different destination.
    sys.path.insert(0,str(ROOT/'tools'))
    import privacy_check as policy
    entries=git('ls-tree','-rz',tree).rstrip(b'\0').split(b'\0')
    files={}
    allowed={'.png','.jpg','.jpeg','.gif','.ico','.woff','.woff2','.ttf','.otf','.webp'}
    for entry in entries:
        header,name=entry.split(b'\t',1)
        mode,kind,oid=header.decode().split()
        need(kind=='blob' and mode in ('100644','100755'),'Links or submodules forbidden')
        path=Path(name.decode())
        need(not path.is_absolute() and '\\' not in name.decode() and ':' not in name.decode()
             and '..' not in path.parts,'Unsafe path')
        need(not ({x.lower() for x in path.parts} & (policy.FORBIDDEN_DIRS|{'.ssh','.aws','.codex','coordination'}))
             and path.suffix.lower() not in policy.FORBIDDEN_EXTENSIONS|{'.zip','.bundle','.exe','.heapsnapshot','.jsonl','.pcap','.sqlite','.db'}
             and not path.name.lower().startswith(('.env','id_rsa','id_ed25519','credentials.','master_backlog','claude_')),
             'Forbidden outgoing path')
        files.setdefault(oid,[]).append(path)
    stream=io.BytesIO(git('cat-file','--batch',data=('\n'.join(files)+'\n').encode()))
    patterns=list(policy.PATTERNS.items())+[
        ('secret',re.compile(r'(?:(?i:bearer)\s+[a-z0-9_.-]{24,}|\bAKIA[A-Z0-9]{16}\b|sk-(?:proj-)?[\w-]{32,})')),
        ('assignment',re.compile(r'''(?i)\b(?:password|access_token|api_key|client_secret)\s*[:=]\s*["'][^"'\s]{12,}["']'''))]
    for oid,paths in files.items():
        actual,kind,size=stream.readline().decode().split()
        need(oid==actual and kind=='blob','Bad Git blob')
        data=stream.read(int(size))
        need(len(data)==int(size) and stream.read(1)==b'\n','Truncated blob')
        if b'\0' in data:
            need(all(p.suffix.lower() in allowed for p in paths),'Unknown binary '+str(paths[0]))
        for desc,pattern in patterns:
            if pattern.search(data.decode('utf8','replace')):
                raise ValueError('Review '+desc+' in '+str(paths[0]))
    return {'files':len(entries),'blobs':len(files)}


def contract(candidate, pins, rows):
    spec=gate.read(candidate,SPEC)
    validate(rows,spec)
    paths=gate.files(candidate)
    repo=gate.read(candidate,'mgu-repo.json')
    need({'AGENTS.md','release/store_check.py','release/channels.py','.github/workflows/hezified-store.yml',
          'release/CHECKLIST.md','apps/hezified/NOTICE'}<=paths,'Missing release controls')
    for branch,parent in pins['refs'].items():
        for baseline in gate.baselines(parent):
            old=gate.read(baseline,SPEC)
            gate.check(old,spec,repo,paths)
        need(branch=='stable' or SPEC in gate.files(parent),'Unexpected empty legacy branch')
    return spec['version']


def snapshot_refs(refs):
    # Create-only local names under a fresh namespace. No branch is checked out or moved.
    git('update-ref','--stdin',data=('start\n'+''.join('create '+ref+' '+sha+'\n'
        for ref,sha in refs.items())+'prepare\ncommit\n').encode())


def single_parent(tree,base,version):
    return git('-c','user.name=HEZIFIED Release','-c','user.email='+RELEASE_EMAIL,
               'commit-tree',tree,'-p',base,'-m','HEZIFIED '+version+' reviewed source snapshot').decode().strip()


def verify_shape(plan):
    need(set(plan['targets'])==set(CHANNELS),'Target set changed')
    expected=git('rev-parse',full(plan['sha'])+'^{tree}').decode().strip()
    need(plan['tree']==expected,'Candidate tree mismatch')
    for branch,target in plan['targets'].items():
        full(target)
        old=plan['pins']['refs'][branch]
        meta=git('show','-s','--format=%T%n%P%n%an%n%ae%n%B',target).decode().strip()
        need(meta=='\n'.join([expected,old,'HEZIFIED Release',RELEASE_EMAIL,
             'HEZIFIED '+plan['version']+' reviewed source snapshot']),'Unexpected parent, tree or metadata')
        need(git('rev-list',old+'..'+target).decode().splitlines()==[target],'Unexpected outgoing history')
        # Scan the entire raw commit too. Reject injected headers, tags or trailers.
        raw=git('cat-file','commit',target).decode().split('\n\n',1)[0].splitlines()
        need(len(raw)==4 and all(re.fullmatch(k+r' HEZIFIED Release <'+re.escape(RELEASE_EMAIL)+r'> \d+ [+-]\d{4}',v)
             for k,v in zip(['author','committer'],raw[2:])),'Unreviewed headers')


def recover(plan, out, sha):
    base='refs/hezified/snapshots/'+uuid.uuid4().hex+'/'
    refs={base+'before/'+b:v for b,v in plan['pins']['refs'].items()}
    refs[base+'R02']=R02
    refs[base+'DEV02']=gate.DEV02
    refs[base+'DEV03']=gate.DEV03
    refs[base+'DEV04']=gate.DEV04
    refs[base+'DEV05']=gate.DEV05
    refs[base+'candidate-input']=sha
    refs.update({base+'proposal/'+b:v for b,v in plan['targets'].items()})
    snapshot_refs(refs)
    bundle=out/'recovery.bundle'
    git('bundle','create',str(bundle),*refs)
    git('bundle','verify',str(bundle))
    with tempfile.TemporaryDirectory() as tmp:
        git('init','--bare','-q',tmp)
        git('fetch','-q',str(bundle),base+'*:'+base+'*',cwd=tmp)
        git('fsck','--full','--strict','--no-progress',cwd=tmp)
        for ref,tip in refs.items():
            need(git('rev-parse',ref,cwd=tmp).decode().strip()==tip,'Recovery ref mismatch')
    return {'refs':refs,'sha256':checksum(bundle)}


def refs_to_push(refs):
    need(set(refs)==set(CHANNELS),'Incomplete publication')
    return [refs[b]+':refs/heads/'+b for b in CHANNELS]


def sandbox_transaction(plan):
    """Real local receive-pack. No remote URLs, no hooks or user checkouts changed."""
    with tempfile.TemporaryDirectory() as tmp:
        git('init','-q','--bare',tmp)
        def tips():
            return {name[11:]:oid for oid,name in (line.split('\t') for line in
                git('ls-remote','--heads',tmp).decode().splitlines())}
        old=plan['pins']['refs']
        git('push','--no-follow-tags','--atomic','-q',tmp,*refs_to_push(old))
        need(tips()==old,'Local seeding failed')
        proposal=plan['targets']
        git('push','--no-follow-tags','--atomic','-q',tmp,*refs_to_push(proposal))
        need(tips()==proposal,'Local atomic update failed')
        # Simulate an independent advancement after checking the advertised refs.
        next_set={b:single_parent(plan['tree'],oid,'next') for b,oid in proposal.items()}
        peer=single_parent(plan['tree'],proposal['stable'],'concurrent')
        git('push','--no-follow-tags','-q',tmp,peer+':refs/heads/stable')
        stale=tips()
        need(stale==dict(proposal,stable=peer),'Race fixture not seeded')
        race=subprocess.run(['git','push','--no-follow-tags','--atomic',tmp,*refs_to_push(next_set)],
                            capture_output=True,env=dict(os.environ,LC_ALL='C'))
        need(race.returncode!=0 and b'rejected' in race.stderr and tips()==stale,
             'Stale tip did not refuse the complete transaction')
    return {'atomic_update':True,'competing_tip_rejected':True,'partial_changes':0}


def verify_store(store):
    need(git('rev-parse','HEAD',cwd=store).decode().strip()==STORE and
         not git('status','--porcelain','--untracked-files=all',cwd=store),'Need clean, audited Store commit')
    need(Path(git('rev-parse','--show-toplevel',cwd=store).decode().strip()).resolve()==store,
         'Need Store checkout root')


def validate_build(out, plan, store, rows):
    candidate=plan['sha']
    archive=out/'source.zip'
    git('-c','core.autocrlf=false','archive','--format=zip','--output='+str(archive),candidate)
    root=out/'tested'
    with zipfile.ZipFile(archive) as z:
        need(z.testzip() is None and z.comment.decode()==candidate,'Source archive mismatch')
        need({x.filename for x in z.infolist() if not x.is_dir()}==gate.files(candidate),'Incomplete export')
        # Compare Git blob hashes as well. Reject export-subst and line ending filters.
        for item in git('ls-tree','-rz',candidate).rstrip(b'\0').split(b'\0'):
            header,path=item.split(b'\t',1)
            data=z.read(path.decode())
            digest=hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()
            need(header.decode().split()[-1]==digest,'Exported content mismatch')
        z.extractall(root)
    write(out/'history.json',rows)
    write(out/'upgrades.json',[r for r in rows if r['id']=='hezified'])
    write(out/'input.json',plan)
    env=dict(os.environ,HEZIFIED_UPGRADE_FIXTURES=str(out/'upgrades.json'),
             PYTHONIOENCODING='utf-8',PYTHONDONTWRITEBYTECODE='1')
    results={}
    def run(name,*args,cwd=root):
        print('Checking',name,flush=True)
        with (out/name).open('xb') as log,(out/(name+'.stderr')).open('xb') as errors:
            subprocess.run(args,cwd=cwd,env=env,stdout=log,stderr=errors,check=True)
        results[name]=checksum(out/name)
    py=sys.executable
    run('stable.log',py,'release/store_check.py',plan['pins']['refs']['stable'],candidate,cwd=ROOT)
    run('privacy.log',py,'tools/privacy_check.py')
    run('package.log',py,'tools/check_store_source.py')
    run('planner.json','node','release/test_channels.js',store,out/'history.json',out/'input.json')
    run('suite.log',py,'tools/validate.py','--full-gallery')
    run('migration.json','node','release/test_install_identity.js',out/'history.json')
    run('simulator.log','node','tools/simulator/smoke.js')
    run('label.log','node','-e',"console.log(require('./apps/hezified/hz_build').label(require('./apps/hezified/app.json')))")
    return results


def prepare(args):
    identity()
    sha=full(args.sha)
    need(resolve('HEAD')==sha,'Prepare from exact clean HEAD')
    pins=load(args.pins)
    pins_ok(pins)
    need((remote_state() if args.online else local_state(pins))==pins,'Unexpected starting tips')
    store=args.store.resolve()
    verify_store(store)
    out=args.out.resolve()
    need(not out.is_relative_to(ROOT) and not out.is_relative_to(store),'Use independent output directory')
    out.mkdir(parents=True,exist_ok=False)
    comparisons=[resolve(r) for r in args.comparison]
    rows=history({**pins['refs'], TESTING:gate.DEV02, DEV03_BRANCH:gate.DEV03, DEV04_BRANCH:gate.DEV04, DEV05_BRANCH:gate.DEV05},comparisons)
    version=contract(sha,pins,rows)
    tree=git('rev-parse',sha+'^{tree}').decode().strip()
    plan={'sha':sha,'tree':tree,'pins':pins,'version':version,'store':STORE,
          'comparison':comparisons,'checked_online':args.online,
          'targets':{b:single_parent(tree,base,version) for b,base in pins['refs'].items()}}
    verify_shape(plan)
    plan['scan']=scan(tree)
    plan['recovery']=recover(plan,out,sha)
    plan['local_test']=sandbox_transaction(plan)
    plan['checks']=validate_build(out,plan,store,rows)
    verify_store(store)
    identity()
    need((remote_state() if args.online else local_state(pins))==pins,'Tips changed while validating')
    plan['label']=(out/'label.log').read_text().strip()
    plan['artifacts']={p.name:checksum(p) for p in out.iterdir() if p.is_file()}
    write(out/'plan.json',plan)
    print('DRY RUN ONLY',sha,plan['label'],checksum(out/'plan.json'))


def authorize(plan, digest, record):
    need(plan['label'] in (plan['version'],'v'+plan['version']),'Development build is not publishable')
    need(record.get('sha')==plan['sha'] and record.get('plan_sha256')==digest and
         record.get('targets')==plan['targets'] and record.get('version')==plan['version'],
         'Approval must cover this exact plan')
    evidence=record.get('evidence',{})
    need(set(evidence)==QUALIFICATIONS and
         all(isinstance(v,str) and len(v.strip())>=12 for v in evidence.values()),
         'Missing qualification or approval references')


def publish(args):
    # Separate human-operated path. Never invoked by prepare or CI.
    identity()
    out=args.out.resolve()
    plan=load(out/'plan.json')
    digest=checksum(out/'plan.json')
    need(args.digest==digest,'Review digest changed')
    record=load(args.approval)
    authorize(plan,digest,record)
    pins=plan['pins']
    pins_ok(pins)
    sha=full(plan['sha'])
    need(sha==resolve('HEAD') and plan['store']==STORE,'Unexpected candidate or Store')
    verify_shape(plan)
    need(scan(plan['tree'])==plan['scan'],'Scan mismatch')
    need(contract(sha,pins,history({**pins['refs'], TESTING:gate.DEV02, DEV03_BRANCH:gate.DEV03, DEV04_BRANCH:gate.DEV04, DEV05_BRANCH:gate.DEV05},plan['comparison']))==plan['version'],'Release changed')
    need(contract(sha,pins,history({**pins['refs'], TESTING:gate.DEV02, DEV03_BRANCH:gate.DEV03, DEV05_BRANCH:gate.DEV05},plan['comparison']))==plan['version'],'Release changed')
    for name,expected in plan['artifacts'].items():
        need(Path(name).name==name and checksum(out/name)==expected,'Evidence changed '+name)
    need({'stable.log','suite.log','planner.json','migration.json','simulator.log','package.log',
          'privacy.log','label.log'}==set(plan['checks']) and
          all(checksum(out/n)==v for n,v in plan['checks'].items()),'Incomplete tests')
    need(checksum(out/'recovery.bundle')==plan['recovery']['sha256'],'Recovery changed')
    git('bundle','verify',str(out/'recovery.bundle'))
    for ref,value in plan['recovery']['refs'].items():
        need(resolve(ref)==value,'Missing checkpoint')
    print(json.dumps(dict(pins=pins,targets=plan['targets'],evidence=record['evidence']),indent=2))
    need(sys.stdin.isatty() and input('Owner confirmation (PUBLISH followed by plan digest) ').strip()
         =='PUBLISH '+digest,'Interactive owner confirmation required')
    # No automatic retry or non-atomic fallback. Git also checks the advertised
    # tips for fast-forward eligibility and the server compares old IDs at commit.
    need(git('ls-remote','--get-url',REMOTE).decode().strip()==REMOTE,'URL rewrite')
    need(remote_state()==pins,'Remote changed, prepare a new review')
    ticket=out/('promotion-'+uuid.uuid4().hex)
    ticket.mkdir()
    write(ticket/'intent.json',dict(digest=digest,approval_hash=checksum(args.approval),
                                   before=pins,targets=plan['targets'],bundle=plan['recovery']))
    result={'state':'uncertain','retry':False}
    try:
        proc=subprocess.run(['git','push','--porcelain','--atomic','--no-follow-tags',
             '--recurse-submodules=no',REMOTE,*refs_to_push(plan['targets'])],capture_output=True)
        result['exit']=proc.returncode
        result['observed']=remote_state()
        need(proc.returncode==0 and result['observed']==dict(pins,refs=plan['targets']),
             'Unexpected publication result. Inspect every branch, do not retry')
        # The exact object IDs bind every remote source file to the reviewed tree.
        verify_shape(plan)
        result.update(state='verified',version=plan['version'],tree=plan['tree'])
    finally:
        write(ticket/'result.json',result)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    actions=parser.add_subparsers(dest='action',required=True)
    dry=actions.add_parser('prepare')
    dry.add_argument('--sha',required=True)
    dry.add_argument('--pins',type=Path,required=True)
    dry.add_argument('--online',action='store_true',help='check GitHub tips before and after')
    dry.add_argument('--store',type=Path,required=True)
    dry.add_argument('--comparison',action='append',default=[],help='additional private baseline')
    live=actions.add_parser('publish')
    live.add_argument('--digest',required=True)
    live.add_argument('--approval',type=Path,required=True)
    for p in (dry,live):
        p.add_argument('--out',type=Path,required=True)
    args=parser.parse_args()
    if args.action=='prepare':
        prepare(args)
    else:
        publish(args)


if __name__=='__main__':
    try:
        main()
    except (ValueError,KeyError,OSError,subprocess.CalledProcessError) as exc:
        sys.exit('Stopped. Retain this run and inspect the evidence. '+str(exc))
