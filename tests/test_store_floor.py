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
            self.assertEqual(gate.baselines("stable"), [gate.BETA, gate.R02, gate.DEV02, gate.DEV03, gate.DEV04, gate.DEV05])
            self.assertEqual(gate.R02, "b4d0c07e2d68fbc40d9d1d84322e743712f9f1a7")
        with patch.object(gate, "files", return_value={"mgu-repo.json"}):
            with self.assertRaisesRegex(ValueError, "Invalid stable catalog"):
                gate.baselines("stable")
        with patch.object(gate, "files", return_value={gate.SPEC}), patch.object(gate, "commit", side_effect=lambda rev: rev):
            self.assertEqual(gate.baselines("stable"), ["stable", gate.DEV02, gate.DEV03, gate.DEV04, gate.DEV05])

    def test_menu_routes(self):
        import re
        for rel in ("README.md", "INSTALL.md", "TROUBLESHOOTING.md", "docs/DEBUG.md",
                    "docs/GALLERY.md", "apps/hezified/hz_health.js", "apps/hezified/hz_cluster_page.js"):
            text = (ROOT / rel).read_text(encoding="utf8")
            self.assertNotRegex(text, re.compile(r"\bSettings\s*[→>]\s*(Developer & Support|System\b|Screen & units)", re.I), rel)
            self.assertNotRegex(text, re.compile(r"\bSystem\s*[→>]\s*HEZIFIED active", re.I), rel)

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

        for old, proposed in [(beta, "0.5.3"), (beta, "0.5.2"), (candidate("0.5.2"), "0.5.2"), (beta, "0.5.1"), (beta, "0.4.3"), (spec, "0.5.0"), (beta, "0.4.1"), (beta, "0.4.2"),
                              (spec, "0.4.2"), (candidate("1.0.0"), "0.4.3")]:
            with self.subTest(old=old["version"], proposed=proposed):
                with self.assertRaisesRegex(ValueError, "Increase the numeric Store version"):
                    gate.check(old, candidate(proposed), catalog, paths)
        for old in (beta, spec, candidate("0.5.0"), candidate("0.5.1"), candidate("0.5.2"), candidate("0.5.3")):
            gate.check(old, candidate("0.5.4"), catalog, paths)
        retired = [{"key": k, "type": "bool"} for k in ("demo", "vehicleSession")]
        legacy = dict(beta, settings=beta["settings"] + retired)
        gate.check(legacy, candidate("0.5.4"), catalog, paths)
        with self.assertRaisesRegex(ValueError, "Demo setting reintroduced"):
            gate.check(legacy, dict(candidate("0.5.4"), settings=legacy["settings"]), catalog, paths)
        # Model a tester-only key that was absent in beta.3.
        def without_accent(spec):
            return dict(spec, settings=[s for s in spec["settings"] if s["key"] != "secondaryAccent"])

        dropped = without_accent(candidate("0.5.4"))
        gate.check(without_accent(beta), dropped, catalog, paths)
        with self.assertRaisesRegex(ValueError, "Review saved setting secondaryAccent"):
            gate.check(spec, dropped, catalog, paths)
        with self.assertRaisesRegex(ValueError, "Review saved setting"):
            gate.check(spec, dict(candidate("0.5.4"), settings=spec["settings"][:-1]), catalog, paths)


    def test_retired_acceleration_selectors_have_one_tested_replacement(self):
        def item(key, options, aliases=None):
            result = {"key": key, "type": "choice", "options": [[v, v] for v in options]}
            if aliases is not None:
                result["aliases"] = aliases
            return result
        both = {"gLat": "gearbox", "gLong": "gearbox"}
        pro = item("dashGaugeTwinpro", ["boost", "gearbox"], both)
        self.assertTrue(gate.retained_choice(pro, "boost"))
        self.assertTrue(gate.retained_choice(pro, "gLat") and gate.retained_choice(pro, "gLong"))
        self.assertTrue(gate.retained_choice(item("proR4Racepro", ["gearbox"], both), "gLong"))
        # Every other removal still needs review: other settings, missing alias, wrong target, missing target.
        self.assertFalse(gate.retained_choice(item("playLayout", ["gearbox"], both), "gLat"))
        self.assertFalse(gate.retained_choice(item("dashGaugeTwinpro", ["gearbox"]), "gLat"))
        self.assertFalse(gate.retained_choice(item("dashGaugeTwinpro", ["gearbox"], {"gLat": "boost"}), "gLat"))
        self.assertFalse(gate.retained_choice(item("dashGaugeTwinpro", ["boost"], both), "gLat"))
        self.assertFalse(gate.retained_choice(pro, "oil"))

    def test_release_tooling_has_no_duplicate_dictionary_keys(self):
        # A repeated key silently drops the earlier entry. One such slip weakened the publish check.
        import ast
        for source in sorted((ROOT / "release").glob("*.py")):
            for node in ast.walk(ast.parse(source.read_text("utf-8"))):
                if isinstance(node, ast.Dict):
                    names = [ast.dump(k) for k in node.keys if k is not None]
                    self.assertEqual(len(names), len(set(names)), source.name + " line " + str(node.lineno))


if __name__ == "__main__":
    unittest.main()
