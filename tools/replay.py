"""Build an isolated desktop replay of prerecorded or synthetic CSV telemetry."""
import argparse
import json
from pathlib import Path
import subprocess
import tempfile

from analyze_log import FIELDS, import_log, parse_mapping

ROOT = Path(__file__).resolve().parents[1]


def prepare_frames(samples, max_gap=.5, max_frames=120):
    if max_gap <= 0 or not 2 <= max_frames <= 600:
        raise ValueError('Invalid replay gap or frame limit')
    frames = []
    prior = None
    for sample in samples:
        time = sample.get('time_s')
        if time is None or time < 0:
            raise ValueError('Replay requires valid nonnegative elapsed timestamps')
        if prior is not None:
            if time <= prior:
                raise ValueError('Replay requires strictly increasing timestamps')
            if time - prior > max_gap:
                frames.append({'time_s': prior + max_gap, **{key: None for key in FIELDS}, 'gap': True})
        frames.append(dict(sample))
        prior = time
    if len(frames) < 2:
        raise ValueError('Replay requires at least two recorded samples')
    if len(frames) <= max_frames:
        return frames
    # Preserve every missing-data transition and endpoint when thinning long
    # recordings. Reject unusually fragmented logs instead of hiding gaps.
    required = {0, len(frames) - 1}
    for i, frame in enumerate(frames):
        if frame.get('gap'):
            required.update((i - 1, i, min(i + 1, len(frames) - 1)))
    if len(required) > max_frames:
        raise ValueError('Too many discontinuities for frame limit; raise --max-frames or split the log')
    candidates = [i for i in range(len(frames)) if i not in required]
    remaining = max_frames - len(required)
    # If no slots remain, all gap transitions are still preserved.
    for i in range(remaining):
        required.add(candidates[min(len(candidates) - 1, int(i * len(candidates) / remaining))])
    return [frames[i] for i in sorted(required)]


REPLAY_HTML = """<!doctype html>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>HEZIFIED replay</title>
<style>
body{margin:0;background:#070b12;color:#e8eef7;font:16px system-ui}main{max-width:1600px;margin:auto;padding:24px}
h1{font-size:24px;margin:0;color:#0088ff}.controls{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:18px 0}
button,select,input{font:inherit;color:#e8eef7;background:#172435;border:1px solid #3a5069;padding:8px;border-radius:5px}
input[type=range]{flex:1;min-width:160px;accent-color:#0088ff}img{width:100%;border:1px solid #2d4055}
small{color:#acbcd0}
</style><main><h1>HEZIFIED · REPLAY</h1>
<div class="controls"><button id="play">Play</button><button id="start">Restart</button>
<label>Layout <select id="layout"><option>phantom</option><option>apex</option><option>velocity</option><option>stealth</option><option>circuit</option><option>drag</option><option>twin</option><option>trace</option><option>twinpro</option><option>racepro</option><option>vector</option><option>halo</option></select></label>
<label>Speed <select id="rate"><option value=".25">0.25×</option><option value=".5">0.5×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select></label>
<input type="range" id="seek" min="0" step="0.01" aria-label="Elapsed replay time"><output id="clock"></output></div>
<p id="sample"></p><img id="frame" alt="Native HEZIFIED replay rendering"><p><small>Offline recorded telemetry. Playback uses sampled frames and marks long acquisition gaps as missing data.</small></p></main>
<script>
'use strict';
const samples=__SAMPLES__, times=__TIMES__, $=id=>document.getElementById(id);
const image=$('frame'), slider=$('seek'), button=$('play'), layout=$('layout'), rate=$('rate');
let elapsed=times[0], active=false, origin=null, request=null, lastFrame=-1, lastLayout='';
slider.min=times[0];slider.max=times[times.length-1];slider.value=elapsed;
function update(){
  let low=0,high=times.length;
  while(low<high){let middle=(low+high)>>>1;if(times[middle]<=elapsed)low=middle+1;else high=middle;}
  const index=Math.max(0,low-1);
  if(index!==lastFrame||layout.value!==lastLayout){
    image.src='frames/'+layout.value+'-'+String(index).padStart(4,'0')+'.png';
    $('sample').textContent='Sample '+(index+1)+' / '+times.length+' · '+samples[index].join(' · ');
    lastFrame=index;lastLayout=layout.value;
  }
  slider.value=elapsed;$('clock').value=elapsed.toFixed(2)+' s / '+times[times.length-1].toFixed(2)+' s';
}
function pause(){active=false;origin=null;if(request!==null)cancelAnimationFrame(request);request=null;button.textContent='Play';}
function tick(now){
  if(!active)return;
  if(origin!==null)elapsed=Math.min(times[times.length-1],elapsed+(now-origin)*Number(rate.value)/1000);
  origin=now;update();
  if(elapsed>=times[times.length-1])pause();else request=requestAnimationFrame(tick);
}
button.onclick=()=>{if(active){pause();return;}if(elapsed>=times[times.length-1])elapsed=times[0];
  active=true;origin=null;button.textContent='Pause';request=requestAnimationFrame(tick);};
$('start').onclick=()=>{pause();elapsed=times[0];update();};
slider.oninput=()=>{elapsed=Number(slider.value);origin=null;update();};
layout.onchange=update;rate.onchange=()=>origin=null;update();
</script>"""


def build_replay(file, stage, output, max_gap=.5, max_frames=120, **options):
    imported = import_log(file, **options)
    frames = prepare_frames(imported['samples'], max_gap, max_frames)
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as temp:
        data = Path(temp) / 'frames.json'
        data.write_text(json.dumps(frames, allow_nan=False), encoding='utf-8')
        subprocess.run(['node', str(ROOT / 'tools/replay_frames.js'), str(Path(stage).resolve()),
                        str(data), str((output / 'frames').resolve())], check=True)
    times = json.dumps([frame['time_s'] for frame in frames], allow_nan=False)
    samples = [[f'{f[k]:.1f} {unit}' if isinstance(f.get(k), (int,float)) else f'-- {unit}'
                for k,unit in [('rpm','RPM'),('speed_kmh','km/h'),('boost_bar','bar'),('ethanol_pct','% E')]] for f in frames]
    (output / 'index.html').write_text(REPLAY_HTML.replace('__TIMES__', times).replace('__SAMPLES__',json.dumps(samples)), encoding='utf-8')
    return len(frames)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('file', type=Path)
    parser.add_argument('--stage', default=ROOT / 'dist/hezified', type=Path)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--max-gap', type=float, default=.5)
    parser.add_argument('--max-frames', type=int, default=120)
    parser.add_argument('--time-column')
    parser.add_argument('--speed-column')
    parser.add_argument('--time-unit', choices=('s', 'ms'))
    parser.add_argument('--speed-unit', choices=('mph', 'kmh'))
    parser.add_argument('--map', type=parse_mapping, action='append', default=[])
    args = parser.parse_args()
    build_replay(args.file, args.stage, args.output, args.max_gap, args.max_frames,
                 time_column=args.time_column, speed_column=args.speed_column,
                 time_unit=args.time_unit, speed_unit=args.speed_unit, mappings=dict(args.map))
