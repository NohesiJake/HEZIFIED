"""Offline repository-tree checks. The temporary package contains a synthetic
SDK marker that cannot run. It is removed with the test directory."""
import json
import re
import shutil
import struct
import subprocess
import sys
import tarfile
import tempfile
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def load(path):
    return json.loads(path.read_text(encoding="utf-8"))


def check():
    catalog = load(ROOT / "mgu-repo.json")
    assert catalog["schema"] == 1
    apps = catalog["apps"]
    assert apps["path"] == "apps/*" and apps["manifest"] == "app.json"
    build = apps["build"]
    app = ROOT / "apps/hezified"
    spec = load(app / apps["manifest"])
    assert spec["id"] == app.name
    assert re.fullmatch(r"(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)", spec["version"])
    assert spec["mguHmi"] == ["ID7", "ID8"]
    assert spec["requires"]["mgu-inputgate"] == "1.1.0"
    assert build["network"] is False and not spec.get("assets")
    assert build["sdk"] == "oap-sdk" and build["sdk"] not in build["shared"]
    assert build["args"] == ["{id}"]
    assert build["output"] == "dist/{id}@{version}.tgz"
    icon = (app / apps["icon"]).read_bytes()
    assert icon.startswith(b"\x89PNG\r\n\x1a\n") and len(icon) <= 128 * 1024
    dimensions = struct.unpack(">II", icon[16:24])
    assert dimensions[0] > 0 and dimensions[0] == dimensions[1], dimensions

    tool = catalog["components"][0]
    component = load(ROOT / tool["path"] / "component.json")
    assert component["id"] == tool["id"] and component["kind"] == "tool"
    assert tool["mguHmi"] == component["mguHmi"] == ["ID8"] and tool["optional"]
    for entry in component["files"]:
        assert (ROOT / tool["path"] / entry["from"]).is_file()

    # Select only the source paths declared to the Store. Check the tracked
    # source as well as the reduced public-source download shape.
    paths = [app.relative_to(ROOT).as_posix(), *build["shared"], build["python"]]
    paths = list(dict.fromkeys(paths))
    selected = {}
    for name in paths:
        source = ROOT / name
        assert source.exists() and not source.is_symlink(), name
        for file in ([source] if source.is_file() else source.rglob("*")):
            if file.is_file() and "__pycache__" not in file.parts and file.suffix != ".pyc":
                selected[file.relative_to(ROOT)] = file
    if (ROOT / ".git").exists():
        tracked = set(subprocess.check_output(
            ["git", "ls-files", "-z"], cwd=ROOT, text=True, encoding="utf-8").split("\0"))
        assert all(name.as_posix() in tracked for name in selected), "untracked build input"
        full_bytes = sum((ROOT / name).stat().st_size for name in tracked if name)
        assert full_bytes < 200 * 1024 * 1024
        print(f"Full tracked source: {len(tracked)-1} files, {full_bytes:,} bytes")
    print(f"Selected build source: {len(selected)} files, {sum(f.stat().st_size for f in selected.values()):,} bytes")

    with tempfile.TemporaryDirectory(prefix="hezified-store-test-") as directory:
        checkout = Path(directory)
        for name, source in selected.items():
            target = checkout / name
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(source, target)
        # Simulate only the generated directory contract using unmistakable
        # synthetic, non-executable content. No proprietary files are read.
        sdk = checkout / build["sdk"]
        sdk.mkdir()
        marker = b"throw new Error('SYNTHETIC STORE CONTRACT TEST ONLY');\n"
        (sdk / "index.js").write_bytes(marker)
        (sdk / "package.json").write_text(json.dumps({
            "name": "oap-sdk", "version": "0.0.0", "main": "index.js",
            "description": "SYNTHETIC NON-INSTALLABLE TEST MARKER"
        }), encoding="utf-8")
        start = time.monotonic()
        subprocess.run([sys.executable, build["python"], spec["id"]], cwd=checkout, check=True)
        output = checkout / build["output"].format(id=spec["id"], version=spec["version"])
        assert output.is_file()
        with tarfile.open(output, "r:gz") as package:
            def member(name):
                with package.extractfile("package/" + name) as entry:
                    return entry.read()
            pkg = json.loads(member("package.json"))
            assert pkg["name"] == spec["id"] and pkg["version"] == spec["version"]
            assert pkg["main"] == "javascript/app.js"
            assert pkg["oapAppSettings"]["loggingId"] == "HZ01"
            rhmi = json.loads(member("rhmiData/application.json"))["application"]
            assert {item["hmi"][0] for item in rhmi["uiDescriptions"]} == {"ID7", "ID8"}
            for item in rhmi["uiDescriptions"]:
                for key in ("applicationFilePath", "uiDescriptionFilePath"):
                    assert member("rhmiData/" + item[key].removeprefix("./"))
            assert member("rhmiData/variantGroups/Common/images/" + rhmi["entryPoints"][0]["icon"]) == icon
            assert member("javascript/NOTICE") == (app / "NOTICE").read_bytes()
            assert member("node_modules/oap-sdk/index.js") == marker
            staged = json.loads(member("javascript/kit/app-spec.json"))
            assert staged["settings"] == spec["settings"]
            keys = {item["key"] for item in staged["settings"]}
            assert len(keys) == len(staged["settings"]) == 249
            assert "hezifiedActive" in keys and keys.isdisjoint({"demo", "vehicleSession"})
            assert not any(name.endswith(("/demo.js", "/sim.js")) for name in package.getnames())
            assert len(spec["signals"]) == 16
            manifest = json.loads(member("manifest.json"))
            assert set(spec["signals"]).issubset(manifest["proxies"])
            for member_name in ("javascript/app.js", "manifest.json", "permissions.json",
                                "config/base.json", "javascript/kit/locale.json"):
                assert member(member_name)
        subprocess.run(["node", "--expose-internals", str(ROOT / "tools/check_store_runtime.js"),
                        str(checkout / "dist" / spec["id"] / "source/javascript")],
                       cwd=ROOT, check=True)
        print(f"Synthetic packaging checks passed in {time.monotonic()-start:.2f} s; output {output.stat().st_size:,} bytes")
    print("Temporary test package removed; actual on-unit donor, build and launch remain untested.")


if __name__ == "__main__":
    check()
