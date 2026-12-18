"""Produce an offline, self-contained two-log comparison with trace overlays."""
import argparse
import json
from pathlib import Path

from analyze_log import compare_logs, parse_mapping

HTML = """<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>HEZIFIED · log comparison</title>
<style>
body{background:#090e16;color:#e8eff8;font:16px system-ui;margin:0}main{max-width:1200px;margin:auto;padding:24px}
h1{font-size:24px;color:#0088ff;margin:0 0 20px}label{margin-right:12px}select{background:#172437;color:#fff;border:1px solid #3a5069;padding:8px;border-radius:5px;font:inherit}
canvas{width:100%;height:auto;margin:20px 0;border:1px solid #33465d;background:#0b1420}
table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:10px;border-bottom:1px solid #24394e}small{color:#9cb0c5}
.left{color:#55b5ff}.right{color:#ffb257}#message{color:#acbcd0}
</style><main><h1>HEZIFIED · Offline log comparison</h1>
<label>Alignment <select id="axis"><option value="time_s">Elapsed time (s)</option><option value="rpm">RPM</option><option value="speed_kmh">Speed (km/h)</option></select></label>
<label>Channel <select id="channel"></select></label>
<p><span class="left" id="left"></span> · <span class="right" id="right"></span></p>
<p id="message"></p><canvas id="plot" width="1100" height="420" aria-label="Overlaid recorded telemetry traces"></canvas>
<table><thead><tr><th>Statistic</th><th class="left">Left log</th><th class="right">Right log</th></tr></thead><tbody id="stats"></tbody></table>
<p><small>Canonical units. Trace gaps remain disconnected. RPM and speed alignment uses the longest increasing contiguous segment; verify it represents comparable pulls. No vehicle or calibration health verdict is inferred.</small></p></main>
<script>
'use strict';
const data=__DATA__, $=id=>document.getElementById(id), axis=$('axis'), field=$('channel');
const canvas=$('plot'),ctx=canvas.getContext('2d'), W=canvas.width,H=canvas.height, pad={l:72,r:20,t:25,b:60};
$('left').textContent=data.time_s.labels[0];$('right').textContent=data.time_s.labels[1];
for(const name of Object.keys(data.time_s.channels)){const option=document.createElement('option');option.value=name;option.textContent=name.replaceAll('_',' ');field.append(option);}
function flatten(segments){return segments.flat();}
function summary(points){
  if(!points.length)return ['—','—','—'];
  let min=Infinity,max=-Infinity,total=0;
  for(const p of points){min=Math.min(min,p[1]);max=Math.max(max,p[1]);total+=p[1];}
  return [min,max,total/points.length].map(n=>n.toFixed(3));
}
function draw(){
  const selected=data[axis.value].channels[field.value];
  const left=flatten(selected.left),right=flatten(selected.right),both=left.concat(right);
  $('message').textContent=selected.available_both?'Both logs have observations.':'One or both logs have missing or unavailable data.';
  ctx.clearRect(0,0,W,H);
  const body=$('stats');body.replaceChildren();
  const l=summary(left),r=summary(right);
  const rows=[['Minimum ('+selected.unit+')',l[0],r[0]],['Maximum ('+selected.unit+')',l[1],r[1]],['Mean ('+selected.unit+')',l[2],r[2]],
    ['Valid samples (whole log)',selected.coverage_left.valid,selected.coverage_right.valid],
    ['Missing samples',selected.coverage_left.missing,selected.coverage_right.missing],
    ['Invalid samples',selected.coverage_left.invalid,selected.coverage_right.invalid]];
  for(const row of rows){const tr=document.createElement('tr');for(const value of row){const td=document.createElement('td');td.textContent=value;tr.append(td);}body.append(tr);}
  if(!both.length){ctx.fillStyle='#acbcd0';ctx.font='20px system-ui';ctx.fillText('No compatible samples in selected alignment',pad.l,H/2);return;}
  let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
  for(const p of both){xmin=Math.min(xmin,p[0]);xmax=Math.max(xmax,p[0]);ymin=Math.min(ymin,p[1]);ymax=Math.max(ymax,p[1]);}
  if(xmin===xmax)xmax=xmin+1;if(ymin===ymax){ymin-=.5;ymax+=.5;}
  const x=n=>pad.l+(n-xmin)/(xmax-xmin)*(W-pad.l-pad.r), y=n=>H-pad.b-(n-ymin)/(ymax-ymin)*(H-pad.t-pad.b);
  ctx.font='13px system-ui';ctx.lineWidth=1;ctx.fillStyle='#aabbd0';ctx.strokeStyle='#26394a';
  for(let i=0;i<=5;i++){const v=ymin+(ymax-ymin)*i/5;ctx.beginPath();ctx.moveTo(pad.l,y(v));ctx.lineTo(W-pad.r,y(v));ctx.stroke();ctx.fillText(v.toFixed(2),5,y(v)+4);}
  for(let i=0;i<=5;i++){const v=xmin+(xmax-xmin)*i/5;ctx.beginPath();ctx.moveTo(x(v),pad.t);ctx.lineTo(x(v),H-pad.b);ctx.stroke();ctx.fillText(v.toFixed(1),Math.min(W-65,x(v)-12),H-pad.b+19);}
  ctx.fillText(selected.unit,pad.l,16);ctx.fillText(axis.selectedOptions[0].textContent,W/2-60,H-20);
  for(const [segments,color] of [[selected.left,'#55b5ff'],[selected.right,'#ffb257']]){
    ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=2.5;
    for(const segment of segments){
      if(segment.length===1){ctx.beginPath();ctx.arc(x(segment[0][0]),y(segment[0][1]),3,0,2*Math.PI);ctx.fill();continue;}
      ctx.beginPath();segment.forEach((p,i)=>i?ctx.lineTo(x(p[0]),y(p[1])):ctx.moveTo(x(p[0]),y(p[1])));ctx.stroke();
    }
  }
}
axis.onchange=draw;field.onchange=draw;draw();
</script>"""


def build_comparison(left, right, output, max_gap=.5, **options):
    data = {axis: compare_logs(left, right, axis=axis, max_gap=max_gap, **options)
            for axis in ('time_s', 'rpm', 'speed_kmh')}
    # Prevent unusual filenames from ending the embedded script element.
    payload = json.dumps(data, allow_nan=False, separators=(',', ':')).replace('<', '\\u003c')
    output = Path(output)
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(HTML.replace('__DATA__', payload), encoding='utf-8')
    return output


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('left', type=Path)
    parser.add_argument('right', type=Path)
    parser.add_argument('--output', required=True, type=Path)
    parser.add_argument('--max-gap', type=float, default=.5)
    parser.add_argument('--time-column')
    parser.add_argument('--speed-column')
    parser.add_argument('--time-unit', choices=('s', 'ms'))
    parser.add_argument('--speed-unit', choices=('mph', 'kmh'))
    parser.add_argument('--map', type=parse_mapping, action='append', default=[])
    args = parser.parse_args()
    print(build_comparison(args.left, args.right, args.output, args.max_gap,
                           time_column=args.time_column, speed_column=args.speed_column,
                           time_unit=args.time_unit, speed_unit=args.speed_unit, mappings=dict(args.map)))
