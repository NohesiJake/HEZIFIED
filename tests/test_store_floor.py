"""Offline promotion policy. Fixtures never write a manifest."""
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "release"))
import store_check as gate


class StoreFloor(unittest.TestCase):
    def test_installed_versions(self):
        spec = json.loads((ROOT / gate.SPEC).read_text("utf-8"))
        beta = dict(spec, version="0.3.3")
        catalog = json.loads((ROOT / "mgu-repo.json").read_text("utf-8"))
        paths = [p.relative_to(ROOT).as_posix() for name in ("apps", "kit")
                 for p in (ROOT / name).rglob("*") if p.is_file()]
        self.assertGreaterEqual(gate.TEST_FLOOR, (0, 4, 2))

        def candidate(version):
            return dict(spec, version=version, buildRevision=version, releaseVersion=version)

        for old, proposed in [(beta, "0.4.1"), (beta, "0.4.2"),
                              (spec, "0.4.2"), (candidate("1.0.0"), "0.4.3")]:
            with self.subTest(old=old["version"], proposed=proposed):
                with self.assertRaisesRegex(ValueError, "Increase the numeric Store version"):
                    gate.check(old, candidate(proposed), catalog, paths)
        for old in (beta, spec):
            gate.check(old, candidate("0.4.3"), catalog, paths)
        with self.assertRaisesRegex(ValueError, "Review saved setting"):
            gate.check(spec, dict(candidate("0.4.3"), settings=spec["settings"][:-1]), catalog, paths)


if __name__ == "__main__":
    unittest.main()
