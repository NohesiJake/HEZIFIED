"""Build the setting and channel reference from a freshly staged preview."""
import json
from pathlib import Path
import subprocess

root = Path(__file__).resolve().parents[1]
def data(name):
    return json.loads((root/name).read_text(encoding='utf8'))

def cell(obj):
    return json.dumps(obj, ensure_ascii=False, separators=(',',':')).replace('|','&#124;')

def table(file, rows):
    (root/'docs'/file).write_text('\n'.join(rows).rstrip()+'\n', encoding='utf8', newline='\n')

spec = data('apps/hezified/app.json')
versions = [(label,{s['key'] for s in data('tests/v'+version+'-settings.json')})
            for label,version in [('0.2 or earlier','020'),('0.3.0','030'),('0.3.1','031')]]
upstream = {s['key'] for s in data('tests/upstream-1.1.8-contract.json')['settings']}
script = """const settings=require('./dist/hezified/source/javascript/qm_settings');
console.log(JSON.stringify(require('./apps/hezified/app.json').settings.map(settings.groupOf)))"""
groups = json.loads(subprocess.check_output(['node','-e',script],cwd=root))
rows = ['# HEZIFIED settings', '',
        'Open Settings or use the dashboard logo when the rail is hidden. Use Show all settings for expert rows. Some controls depend on another choice or on vehicle state. Adjust Appearance while parked. Retired demo and vehicleSession keys are removed on migration. Select the layout first for its own slots and accent. Driver profiles save separate unit preferences. USA and Metric reset individual gauge unit overrides. The alert picker converts both the active setting and all choices while retaining the original Celsius step. An 80 psi boost gauge changes the scale only.',
        '', 'The table maps the current schema to the in-app groups. Internal values are maintained by other controls. The in-app editor owns the new presentation and recording fields to keep the generic HMI string table within budget. Origin indicates the first compared schema containing each key. Later additions are grouped after the last pinned settings list. A listed control is not a hardware qualification.',
        '', 'Group | Label and key | Origin | Default | Choices, steps or action | Conditions and units',
        '---|---|---|---|---|---']
for s,g in sorted(zip(spec['settings'],groups),key=lambda t:t[1]):
    k = s['key']
    origin = 'QM' if k in upstream else next((name for name,keys in versions if k in keys), 'After 0.3.1')
    if s.get('hidden') and not s.get('cockpitOnly'):g='Internal'
    choices = s.get('options',s.get('steps',s.get('action',s['type'])))
    meta = {key:s[key] for key in ('when','unit','units','unitBy','aliases','labels','reset') if key in s}
    rows.append(' | '.join([g,s.get('label','')+' ('+k+')',origin,cell(s.get('default')),cell(choices),cell(meta) if meta else '—']))
table('SETTINGS.md',rows)
rows = ['# Signal and gauge reference', '',
        'These are software inputs. Availability varies by engine, software, profile, active page and shared diagnostic budget. A registered group does not establish a valid signal. Sensors shows availability. Blank CSV values, gaps and dashes represent absent evidence. A measured zero is distinct from a missing sample.',
        '', '## Recorded quantities', '', 'Key | Label | CSV column or pair | Decimal places', '---|---|---|---']
for key,label,col,digits in data('FEATURE_MATRIX.json')['logger_schema']:
    rows.append(f'{key} | {label} | {col} | {digits}')
rows += ['', 'New installations use USA display units and gasoline-equivalent AFR (raw Lambda × 14.7, two decimals). Raw Lambda remains selectable. Display choices leave recorded values and diagnostic thresholds unchanged. Quality and ethanol provenance are optional metadata. TRACE uses the units on its axis. Acceleration remains in log channels. Dashboard axis assignments migrate to transmission temperature. Shift cues use configured RPM, with cold protection and warnings taking priority. Peak hold requires a usable current reading. Boost comparisons require both readings. Power calculated from torque and RPM is an estimate.',
         '', 'ETHANOL is engine-reported. Engine ethanol needs credible engine data. Initial zero alone is inconclusive. Fuel mix entries and simulated port injection are not sensor measurements. No direct external MOTIV/ReFlex feed, verified port-injection duty, independent oil pressure, battery voltage, per-cylinder timing correction or complete rail pressure target suite is claimed.',
         '', 'Oil pressure, KNOCK and KR AVG have no approved production DME profile in DEV05. Signal Health distinguishes unqualified software and insufficient capacity. See [DME evidence and qualification](DME-CHANNELS.md) and [reply compatibility](REPLY-FORMATS.md).',
         '', '## Registered groups', '']
for key,fields in spec['signals'].items():
    rows.append('- '+key+' — '+(', '.join(k for k in fields if not k.startswith('_')) or 'registration only'))
rows += ['', '## Upstream candidate scaling', '', 'These are preserved candidate definitions, including units, offsets and limits where supplied. They describe decoder inputs before display conversion. They do not establish physical calibration. See qm_freshness.js, qm_sensors.js, hz_schedule.js and main.js for validity, scheduling and conversions.', '']
for key,val in spec['config'].items():
    if key=='comment':continue
    rows.extend(['### '+key,'','    '+json.dumps(val,ensure_ascii=False,indent=2).replace('\n','\n    '),''])
table('SIGNALS.md',rows)
