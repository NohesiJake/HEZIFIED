"""Negative policy fixtures. No remotes, user profiles or installations."""
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'release'))
import channels as c


class Channels(unittest.TestCase):
    def setUp(self):
        self.targets=dict.fromkeys(c.CHANNELS,'b'*40)
        self.plan=dict(sha='a'*40,targets=self.targets,version='0.5.0',label='0.5.0')
        self.approval=dict(sha=self.plan['sha'],targets=dict(self.targets),plan_sha256='c'*64,
                           version='0.5.0',evidence=dict.fromkeys(c.QUALIFICATIONS,'offline fixture only'))
        self.pins=dict(repository=c.REPO,default='stable',refs=self.targets)

    def test_test_release_never_targeted(self):
        self.assertEqual(c.gate.DEV02, '87b23c0a347e9803afa8a7784b189601b53bea6d')
        heads = ['ref: refs/heads/stable\tHEAD'] + [
            sha+'\trefs/heads/'+key for key, sha in self.targets.items()]
        self.assertNotIn(c.DEV03_BRANCH,c.CHANNELS)
        for tip in ('', 'f'*40):
            extra=[c.gate.DEV02+'\trefs/heads/'+c.TESTING]
            if tip: extra.append(tip+'\trefs/heads/'+c.DEV03_BRANCH)
            with patch.object(c,'git',return_value='\n'.join(heads+extra).encode()):
                with self.assertRaisesRegex(ValueError,'Frozen DEV03'):
                    c.remote_state()
        heads.append(c.gate.DEV03+'\trefs/heads/'+c.DEV03_BRANCH)
        self.assertNotIn(c.DEV04_BRANCH,c.CHANNELS)
        self.assertEqual(c.DEV04_BRANCH, 'release/0.5.2-candidate')
        self.assertEqual(c.gate.DEV04, '698d4caf1fe7fd48ebf6dea683b4c78f1dae6f72')
        for tip in ('', 'f'*40):
            extra=[c.gate.DEV02+'\trefs/heads/'+c.TESTING]
            if tip: extra.append(tip+'\trefs/heads/'+c.DEV04_BRANCH)
            with patch.object(c,'git',return_value='\n'.join(heads+extra).encode()):
                with self.assertRaisesRegex(ValueError,'Frozen DEV04'):
                    c.remote_state()
        heads.append(c.gate.DEV04+'\trefs/heads/'+c.DEV04_BRANCH)
        self.assertNotIn(c.DEV05_BRANCH,c.CHANNELS)
        self.assertEqual(c.DEV05_BRANCH, 'release/0.5.3-candidate')
        self.assertEqual(c.gate.DEV05, '0e13270cf2ab8d4ea0a3d53c726ff6e0fb8e3500')
        for tip in ('', 'f'*40):
            extra=[c.gate.DEV02+'\trefs/heads/'+c.TESTING]
            if tip: extra.append(tip+'\trefs/heads/'+c.DEV05_BRANCH)
            with patch.object(c,'git',return_value='\n'.join(heads+extra).encode()):
                with self.assertRaisesRegex(ValueError,'Frozen DEV05'):
                    c.remote_state()
        heads.append(c.gate.DEV05+'\trefs/heads/'+c.DEV05_BRANCH)
        for tip in ('', 'f'*40, c.gate.DEV02):
            extra = [tip+'\trefs/heads/'+c.TESTING] if tip else []
            with patch.object(c, 'git', return_value='\n'.join(heads+extra).encode()):
                if tip == c.gate.DEV02:
                    self.assertEqual(c.remote_state(), self.pins)
                    self.assertNotIn(c.TESTING, c.CHANNELS)
                else:
                    with self.assertRaisesRegex(ValueError, 'Frozen DEV02'):
                        c.remote_state()

    def test_never_auto_approve(self):
        with self.assertRaises(ValueError):
            c.authorize(dict(self.plan,label='0.5.0-DEV02'),'c'*64,self.approval)
        with self.assertRaises(ValueError):
            c.authorize(self.plan,'d'*64,self.approval)
        for key in c.QUALIFICATIONS:
            record=dict(self.approval['evidence'])
            del record[key]
            with self.assertRaises(ValueError):
                c.authorize(self.plan,'c'*64,dict(self.approval,evidence=record))
        c.authorize(self.plan,'c'*64,self.approval)
        self.approval['targets']['stable']='d'*40
        with self.assertRaises(ValueError):
            c.authorize(self.plan,'c'*64,self.approval)

    def test_release_identity(self):
        self.assertEqual(c.RELEASE_EMAIL,'357148148+NohesiJake@users.noreply.github.com')
        parent,tree,target='a'*40,'b'*40,'c'*40
        with patch.object(c,'git',return_value=target.encode()) as git:
            self.assertEqual(c.single_parent(tree,parent,'0.5.1'),target)
            self.assertIn('user.email='+c.RELEASE_EMAIL,git.call_args.args)
        plan=dict(self.plan,tree=tree,pins=dict(refs=dict.fromkeys(c.CHANNELS,parent)),
                  version='0.5.1',targets=dict.fromkeys(c.CHANNELS,target))
        def fixture(command,*args):
            if command=='rev-parse':return tree.encode()
            if command=='rev-list':return target.encode()
            if command=='show':
                return f'{tree}\n{parent}\nHEZIFIED Release\n{c.RELEASE_EMAIL}\nHEZIFIED 0.5.1 reviewed source snapshot'.encode()
            self.assertEqual(command,'cat-file')
            return (f'tree {tree}\nparent {parent}\n'+
                    ''.join(f'{role} HEZIFIED Release <{email}> 1 +0000\n'
                            for role,email in zip(('author','committer'),identities))).encode()
        with patch.object(c,'git',side_effect=fixture), patch.object(c,'full',side_effect=lambda rev:rev):
            identities=[c.RELEASE_EMAIL]*2
            c.verify_shape(plan)
            for index in (0,1):
                for bad in ('release@hezified.invalid',c.RELEASE_EMAIL.replace('.', 'x')):
                    identities=[c.RELEASE_EMAIL]*2
                    identities[index]=bad
                    with self.assertRaisesRegex(ValueError,'Unreviewed headers'):
                        c.verify_shape(plan)

    def test_exact_allowlist(self):
        for wrong in (dict(repository='foreign/HEZIFIED'),dict(default='other'),
                      dict(refs={'stable':'c'*40}),dict(refs=dict(self.targets,other='a'*40))):
            with self.assertRaises(ValueError):
                c.pins_ok(dict(self.pins,**wrong))
        with patch.object(c,'git',return_value=b'ref: refs/heads/stable\tHEAD\nabc\trefs/tags/unreviewed'):
            with self.assertRaises(ValueError):
                c.remote_state()
        with self.assertRaises(ValueError):
            c.refs_to_push({'stable':'a'*40})
        specs=c.refs_to_push(self.targets)
        self.assertEqual(len(specs),5)
        self.assertTrue(all(s.startswith('b'*40+':refs/heads/') for s in specs))

    def test_version_and_schema_floor(self):
        spec=dict(version='0.5.0',settings=[dict(key='layout',type='choice',options=[['a','A']])])
        old=dict(id='hezified',numeric='0.4.2',channels=['stable'],settings=spec['settings'])
        c.validate([old],spec)
        for change in (dict(numeric='0.5.0'),dict(numeric='1.0.0'),
                       dict(settings=[dict(key='layout',type='choice',options=[['x','X']])])):
            with self.assertRaises(ValueError):
                c.validate([dict(old,**change)],spec)
