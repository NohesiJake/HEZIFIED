"""Offline promotion policy. Fixtures never write a manifest."""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "release"))
import store_check as gate


class StoreFloor(unittest.TestCase):
    def test_first_promotion_requires_all_settings_baselines(self):
        from unittest.mock import patch
        with patch.object(gate, "files", return_value=set()), patch.object(gate, "commit", side_effect=lambda rev: rev):
            self.assertEqual(gate.baselines("stable"), [gate.BETA, gate.R02, gate.DEV02, gate.DEV03])
            self.assertEqual(gate.R02, "b4d0c07e2d68fbc40d9d1d84322e743712f9f1a7")
        with patch.object(gate, "files", return_value={"mgu-repo.json"}):
            with self.assertRaisesRegex(ValueError, "Invalid stable catalog"):
                gate.baselines("stable")
        with patch.object(gate, "files", return_value={gate.SPEC}), patch.object(gate, "commit", side_effect=lambda rev: rev):
            self.assertEqual(gate.baselines("stable"), ["stable", gate.DEV02, gate.DEV03])

    def test_installed_versions(self):
        spec = json.loads((ROOT / gate.SPEC).read_text("utf-8"))
        spec = dict(spec, version="0.4.2")
        beta = dict(spec, version="0.3.3")
        catalog = json.loads((ROOT / "mgu-repo.json").read_text("utf-8"))
        paths = [p.relative_to(ROOT).as_posix() for name in ("apps", "kit")
                 for p in (ROOT / name).rglob("*") if p.is_file()]
        self.assertGreaterEqual(gate.TEST_FLOOR, (0, 5, 0))

        def candidate(version):
            return dict(spec, version=version, buildRevision=version, releaseVersion=version)

        for old, proposed in [(beta, "0.5.1"), (beta, "0.4.3"), (spec, "0.5.0"), (beta, "0.4.1"), (beta, "0.4.2"),
                              (spec, "0.4.2"), (candidate("1.0.0"), "0.4.3")]:
            with self.subTest(old=old["version"], proposed=proposed):
                with self.assertRaisesRegex(ValueError, "Increase the numeric Store version"):
                    gate.check(old, candidate(proposed), catalog, paths)
        for old in (beta, spec, candidate("0.5.0")):
            gate.check(old, candidate("0.5.2"), catalog, paths)
        # Model a tester-only key that was absent in beta.3.
        def without_accent(spec):
            return dict(spec, settings=[s for s in spec["settings"] if s["key"] != "secondaryAccent"])

        dropped = without_accent(candidate("0.5.2"))
        gate.check(without_accent(beta), dropped, catalog, paths)
        with self.assertRaisesRegex(ValueError, "Review saved setting secondaryAccent"):
            gate.check(spec, dropped, catalog, paths)
        with self.assertRaisesRegex(ValueError, "Review saved setting"):
            gate.check(spec, dict(candidate("0.5.2"), settings=spec["settings"][:-1]), catalog, paths)


if __name__ == "__main__":
    unittest.main()
