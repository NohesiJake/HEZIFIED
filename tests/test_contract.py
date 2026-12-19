"""Negative tests prove the frozen upstream checks reject regressions."""
import copy
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
import validate


class ContractTests(unittest.TestCase):
    def setUp(self):
        self.application = validate.load(validate.APP / 'app.json')
        self.load = validate.load
        self.read = validate.read

    def altered(self, edit, expected):
        spec = copy.deepcopy(self.application)
        edit(spec)
        def fake_load(path):
            return spec if path == validate.APP / 'app.json' else self.load(path)
        with patch.object(validate, 'load', side_effect=fake_load):
            with self.assertRaisesRegex(AssertionError, expected):
                validate.validate_source()

    def test_missing_setting(self):
        self.altered(lambda s: s['settings'].remove(next(v for v in s['settings'] if v['key'] == 'redline')),
                     'missing upstream setting redline')

    def test_missing_option(self):
        def remove(s):
            setting = next(v for v in s['settings'] if v['key'] == 'speedUnit')
            setting['options'].pop()
        self.altered(remove, 'missing original option')

    def test_missing_dependency(self):
        self.altered(lambda s: s['requires'].clear(), 'dependency contract')

    def test_signal_group_changed(self):
        self.altered(lambda s: s['signals'].pop(next(iter(s['signals']))), 'signal contract')

    def test_fuel_definition_changed(self):
        # The config structure is checked against the pinned archive, not a
        # generated snapshot of the currently installed application.
        self.altered(lambda s: s['config']['dme']['lpfp'].pop(0), 'diagnostic and scaling config')

    def test_guard_modified(self):
        def fake_read(path):
            value = self.read(path)
            return value + '\n// mutation' if path == validate.APP / 'qm_guard.js' else value
        with patch.object(validate, 'read', side_effect=fake_read):
            with self.assertRaisesRegex(AssertionError, 'guarded code changed'):
                validate.validate_source()

    def test_identity_privacy_pins(self):
        for filename in ('diaglink.js', 'controller.js'):
            def altered(path):
                return self.read(path) + ('\n// change' if path == validate.APP / filename else '')
            with self.subTest(filename=filename), patch.object(validate, 'read', side_effect=altered):
                with self.assertRaisesRegex(AssertionError, 'guarded code changed'):
                    validate.validate_source()

    def test_fault_behavior_modified(self):
        def fake_read(path):
            value = self.read(path)
            return '// mutation\n'+value if path == validate.APP/'qm_faults.js' else value
        with patch.object(validate,'read',side_effect=fake_read):
            with self.assertRaisesRegex(AssertionError,'fault read/clear'):
                validate.validate_source()

    def test_fault_interlock_required(self):
        for before,after in [('this.checkClear();',''),('maxRetries: 0','maxRetries: 4'),
                             ("state.status !== 'VALID'",'false'),('s === 0x14','s !== 0x14')]:
            def mutate(path):
                text=self.read(path)
                if path != validate.APP/'qm_faults.js':
                    return text
                self.assertIn(before,text)
                return text.replace(before,after,1)
            with patch.object(validate,'read',side_effect=mutate):
                with self.assertRaisesRegex(AssertionError,'fault read/clear'):
                    validate.validate_source()

    def test_safety_default_changed(self):
        def enable(s):
            next(v for v in s['settings'] if v['key'] == 'arm')['default'] = 'on'
        self.altered(enable, 'arm.default|disarmed')

    def test_logger_channel_changed(self):
        def fake_read(path):
            value = self.read(path)
            if path == validate.APP / 'qm_logger.js':
                return value.replace('const CHANNELS = [', 'const CHANNELS = [\n// mutation', 1)
            return value
        with patch.object(validate, 'read', side_effect=fake_read):
            with self.assertRaisesRegex(AssertionError, 'logger channels'):
                validate.validate_source()


if __name__ == '__main__':
    unittest.main()
