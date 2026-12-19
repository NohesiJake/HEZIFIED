"""Read-only MGU Store preflight. Run from the root of a full Git checkout."""
import argparse
import json
import re
import subprocess
import sys

# Include the highest test version exposed outside the lab. The native
# updater can offer a same-version branch change for a known origin.
# A fresh number is still required across channels and older installs.
TEST_FLOOR = (0, 5, 3)
DEV04 = "698d4caf1fe7fd48ebf6dea683b4c78f1dae6f72"
DEV05 = "0e13270cf2ab8d4ea0a3d53c726ff6e0fb8e3500"
DEV03 = "a76882440c72082ba52bc139194f662a235a40f5"
DEV02 = "87b23c0a347e9803afa8a7784b189601b53bea6d"
R02 = "b4d0c07e2d68fbc40d9d1d84322e743712f9f1a7"
SPEC = "apps/hezified/app.json"
BETA = "b68190c6099d4fd0211d4051be31e4cd691c61d4"


def require(condition, message):
    if not condition:
        raise ValueError(message)


def git(*args):
    return subprocess.check_output(["git", *args])


def commit(ref):
    return git("rev-parse", "--verify", "--end-of-options", ref + "^{commit}").decode().strip()


def files(ref):
    return {p.decode() for p in git("ls-tree", "-rz", "--name-only", ref).split(b"\0") if p}


def read(ref, path):
    return json.loads(git("show", ref + ":" + path))


def version(value):
    require(isinstance(value, str) and re.fullmatch(r"(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)", value),
            "Expected numeric x.y.z Store version")
    return tuple(map(int, value.split(".")))


def settings(spec):
    rows = spec["settings"]
    result = {s["key"]: s for s in rows}
    require(len(result) == len(rows), "Duplicate setting key")
    return result


def retained_choice(item, value):
    choices = {option[0] for option in item["options"]}
    if value in choices:
        return True
    # Only the retired Pro acceleration selectors have a replacement.
    return (value in ("gLat", "gLong") and "gearbox" in choices
            and re.fullmatch(r"(dashGauge|dashAux|pro[LR][234])(Twinpro|Racepro)", item["key"])
            and item.get("aliases", {}).get(value) == "gearbox")


def check(old, new, repo, paths):
    for key, value in {"id": "hezified", "title": "HEZIFIED", "vendor": "HEZIFIED",
                       "loggingId": "HZ01"}.items():
        require(new[key] == value, "Changed identity field " + key)
    require(set(new["mguHmi"]) == {"ID7", "ID8"}, "Expected ID7 and ID8")
    current = version(new["version"])
    floor = max(version(old["version"]), TEST_FLOOR)
    require(current > floor, "Increase the numeric Store version above " + ".".join(map(str, floor)))
    for key in ("releaseVersion", "buildRevision"):
        require(new[key] in (new["version"], "v" + new["version"]), "Expected final release in " + key)
    before, after = settings(old), settings(new)
    require(not {"demo", "vehicleSession"}.intersection(after), "Demo setting reintroduced")
    for key, item in before.items():
        # Only the two retired simulator settings are omitted by production migration.
        if key in ("demo", "vehicleSession"):
            continue
        require(key in after and after[key]["type"] == item["type"], "Review saved setting " + key)
        if item["type"] == "choice":
            require(all(retained_choice(after[key], option[0]) for option in item["options"]), "Review saved choices " + key)
    apps = repo["apps"]
    require(repo["schema"] == 1 and apps["path"] == "apps/*" and apps["manifest"] == "app.json"
            and apps["icon"] == "icon.png", "Review Store discovery")
    build = apps["build"]
    require(build["args"] == ["{id}"] and build["sdk"] == "oap-sdk"
            and build["network"] is False and build["output"] == "dist/{id}@{version}.tgz",
            "Review Store build contract")
    for path in ["apps/hezified/main.js", "apps/hezified/icon.png", build["python"], *build["shared"]]:
        require(path in paths or any(p.startswith(path + "/") for p in paths), "Missing " + path)
    require({p for p in paths if re.fullmatch(r"apps/[^/]+/app\.json", p)} == {SPEC},
            "Unexpected app listing")
    require(not any("oap-sdk" in p.lower().split("/") for p in paths), "SDK must stay outside Git")


def baselines(base):
    if SPEC in files(base):
        return list(dict.fromkeys([base, commit(DEV02), commit(DEV03), commit(DEV04), commit(DEV05)]))
    require("mgu-repo.json" not in files(base), "Invalid stable catalog")
    # The tooling-only branch has no preferences of its own. All previously
    # exposed channels must survive the first migration. Missing history fails.
    return [commit(BETA), commit(R02), commit(DEV02), commit(DEV03), commit(DEV04), commit(DEV05)]


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("base", help="Current stable ref")
    parser.add_argument("candidate", help="Exact proposed release commit")
    args = parser.parse_args()
    base, head = commit(args.base), commit(args.candidate)
    for required in ("release/store_check.py", ".github/workflows/hezified-store.yml", "AGENTS.md"):
        require(required in files(head), "Missing release control " + required)
    new, repo, paths = read(head, SPEC), read(head, "mgu-repo.json"), files(head)
    previous = [read(ref, SPEC) for ref in baselines(base)]
    for old in previous:
        check(old, new, repo, paths)
    print("Store contract passed", ", ".join(old["version"] for old in previous), "->", new["version"], head)
    print("Separate package, settings migration and hardware checks are still required.")


if __name__ == "__main__":
    try:
        main()
    except (ValueError, KeyError, TypeError, IndexError, subprocess.CalledProcessError) as exc:
        sys.exit("HEZIFIED preflight failed: " + str(exc))
