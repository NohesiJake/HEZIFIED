"""Copy only simulator captures from a completed local validation gallery."""
from pathlib import Path
import json
import shutil

root = Path(__file__).resolve().parents[1]
source = root / 'preview'
dest = root / 'docs/dev05'
images = {
    "twinpro": "scenarios/dme-clr/twinpro.png",
    "racepro": "scenarios/dme-clr/racepro.png",
    "trace": "scenarios/dme-clr/trace.png",
    "halo": "scenarios/dme-clr/halo.png",
    "vector": "scenarios/dme-clr/vector.png",
    "apex": "scenarios/dme-clr/apex.png",
    "velocity": "scenarios/dme-clr/velocity.png",
    "stealth": "scenarios/dme-clr/stealth.png",
    "circuit": "scenarios/dme-clr/circuit.png",
    "drag": "scenarios/dme-clr/drag.png",
    "twin": "scenarios/dme-clr/twin.png",
    "phantom": "scenarios/dme-clr/phantom.png",
    "lead": "centers/dme-clr/ID8-twinpro.png",
    "quick": "tests/test_cluster_settings/simple-ID8-1600.png",
    "advanced": "tests/test_cluster_settings/styles-ID8-1600.png",
    "id7": "matrix/dme-clr/id7-twinpro.png",
    "id8": "matrix/dme-clr/id8-wide-racepro.png",
    "compact": "matrix/dme-clr/id8-compact-racepro.png",
    "hud": "matrix/dme-clr/dark-hud-twinpro.png",
    "log": "tests/test_secondary_screens/datalogger-recording.png",
    "large": "matrix/dme-clr/id8-large-racepro.png",
    "panorama": "matrix/dme-clr/id8-panorama-racepro.png",
    "appearance": "tests/test_cluster_settings/simple-appearance-ID8-1600.png",
    "id7-race": "centers/dme-clr/ID7-racepro.png",
    "id8-race": "centers/dme-clr/ID8-racepro.png"
}
if __name__ == '__main__':
    report = json.loads((source / 'centers/dme-clr/report.json').read_text('utf8'))
    assert report['synthetic'] and len(report['frames']) == 24
    assert all('--' not in frame['dme'].values() for frame in report['frames'])
    dest.mkdir(exist_ok=True)
    for name, path in images.items():
        png = source / path
        assert png.read_bytes().startswith(b'\x89PNG\r\n\x1a\n'), name
        shutil.copyfile(png, dest / (name + '.png'))
    print(len(images), 'synthetic screenshots refreshed')
