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
