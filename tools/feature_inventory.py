"""Reproducible inventory against the pinned upstream contract; no vehicle access."""
import json
import hashlib
import subprocess
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / 'apps' / 'hezified'
contract = json.loads((ROOT / 'tests' / 'upstream-1.1.8-contract.json').read_text(encoding='utf-8'))
spec = json.loads((APP / 'app.json').read_text(encoding='utf-8'))
settings = {s['key']: s for s in spec['settings']}
features = [
    ('Dashboard and gauges', ['main.js:drawQmPage', 'hz_telemetry.js:snapshot', 'hezified_layout.js:drawQm', 'hz_pro.js:draw'], ['playLayout','speedUnit','tempUnit','pressUnit','redline','rpmScale','boostMax','powerUnit','torqueUnit','peaks','peakHold','oilWarn','coldZone','appearanceAccent'], 'SOME/IP CDS, Vehicle2, FES, engine DIDs', 'Offline verified', 'Twelve layouts, units and tap targets. Actual signal accuracy pending.'),
    ('Engine readings and xDrive', ['hz_telemetry.js:snapshot', 'main.js:xdriveSplit', 'hezified_layout.js:driveDetail'], ['xdrive'], 'Engine signals and xDrive configuration', 'Offline verified', 'Legacy acceleration selections migrate to transmission temperature. Live axle data pending.'),
    ('Engine and port-injection live view', ['qm_live.js', 'main.js:drawLivePage'], ['portInjection'], 'DME, CDS, FES', 'Offline verified', 'Live page render; estimates and sensor availability pending.'),
    ('Thermals', ['main.js:drawThermal'], ['showGearbox','showEgs','oilWarn'], 'CDS, DME, EGS, EnvironmentalInformation', 'Offline verified', 'Actual temperature response pending.'),
    ('Fuel and ignition', ['main.js:drawFuel','kit/runtime/dids.js'], ['showIat','showHpfp','showLpfp','showTiming','showBoostCtl','showLoad','showMisfire'], 'DME reads; OBD misfire service 06', 'Offline verified', 'Page and source config; real DME response pending.'),
    ('Fuel mix', ['blend.js','main.js:drawMix'], ['flexBlend','tankSize','e85Share','pumpShare'], 'KombiIF tank range or user input', 'Source verified', 'Calculator retained; actual fuel level and ethanol sensor are distinct.'),
    ('Exhaust flap and handback', ['controller.js','real_adapters.js','auto.js','qm_exhaust.js','qm_guard.js'], ['arm','platform','closeLimit','flapHandback'], 'TASU and driving mode', 'Source verified', 'Disarmed default and guard; real flap control pending.'),
    ('MHD tuning and Max Cooling', ['tune.js','qm_exhaust.js','qm_guard.js'], ['tuner'], 'TASU, supported ECU/tune', 'Source verified', 'Allowed mock command only; live tune operations pending.'),
    ('Steering shortcut', ['qm_wheel.js','main.js'], ['wheelHold','wheelAction','wheelHoldMs','wheelMapA','wheelMapB'], 'Cruise Cancel and existing action handlers', 'Source verified', 'Hardware input pending.'),
    ('Datalogger and saved logs', ['qm_logger.js:Logger','main.js:drawLoggerPage'], ['logChannels','logAuto','logAutoRpm'], '20 original channels plus engine ethanol', 'Offline verified', 'Synthetic recording, markers and log retrieval; actual acquisition pending.'),
    ('USB export', ['qm_logger.js:exportUsb'], [], 'mdev-usb service', 'Offline verified', 'Mock USB mount copied CSV into separate HEZIFIED_logs; physical USB pending.'),
    ('Pull report and ghost', ['qm_pull.js','main.js'], ['pullCoach','pullGhost'], 'RPM, gear, load/boost and existing logger data', 'Source verified', 'Best run and grading retained; actual pulls pending.'),
    ('Tune Analyser', ['qm_tune.js:analyse','main.js:drawTunePage'], [], 'Recorded pull and DME telemetry', 'Offline verified', 'Page render; live source data pending.'),
    ('Fault scan and clearing', ['qm_faults.js','qm_guard.js'], [], 'TASU, original per-unit reads and confirmed clear', 'Source verified', 'Retained guard; no vehicle clear performed.'),
    ('ID7 full cluster', ['qm_cluster.js:themeFrame','qm_theme7.js','hezified_layout.js:drawPanel7'], ['clusterTheme7','clusterGuide'], 'cluster-render panel/map/HUD', 'Offline verified', 'Twelve HEZIFIED layouts, STRATA and the three original designs. Factory warnings pending.'),
    ('ID8 widgets and backgrounds', ['qm_cluster.js:drawWidget','hezified_layout.js:drawWidget'], ['clusterWidget','clusterMode','clusterSize','clusterLayout','clusterDesign','clusterBg','boostFx'], 'cluster-render widget/popup/guide and optional background tool', 'Offline verified', 'Twelve styles with compact, wide, large and experimental Panorama widgets. Native placement pending.'),
    ('HUD and warnings', ['qm_cluster.js:drawHud','qm_cluster.js:drawPopup'], ['hud','hudShift','hudBoost','hudTemps','hudLogo','hudGrow','popups','popupStart'], 'cluster-render HUD target and HudClaim', 'Offline verified', 'Twelve HUD styles. Warning priority needs hardware testing.'),
    ('Ambient boost light', ['qm_ambient.js'], ['ambientBoost','ambientBoostColour'], 'ComfortFunctionIuK, existing DME/RPM values', 'Source verified', 'No lighting activated.'),
    ('Cabin zones and effects', ['qm_cabin.js','amb_lights.js','amb_lin.js','amb_scenes.js'], ['cabinMode','cabinColour','cabinColour2','cabinSpeed'], 'Existing body-unit and ambient light requests', 'Source verified', 'Modes and guards retained; real output pending.'),
    ('Parked light shows and Light Music', ['qm_lights.js','qm_music.js','strobe.js','program.js','lamps.js'], ['lightsEnable','lightsRest','lightsBudget'], 'Existing guarded body-unit requests', 'Source verified', 'Parked-only/timed restrictions retained; real output pending.'),
    ('Holiday sequence', ['qm_xmas.js','qm_cluster.js','qm_cabin.js'], ['cabinXmas'], 'Existing UI taps, renderer and cabin feature', 'Modified', 'Original triggers/animation behavior; independent winter art. Full workflow pending.'),
    ('Safety, OBD sharing, Stop all', ['qm_guard.js','qm_share.js','kit/runtime/diag.js','kit/runtime/condition.js','kit/runtime/panic.js','main.js'], ['obdShare','obdStopOthers'], 'Shared diagnostic connection and VehicleCondition', 'Offline verified', 'Source hashes and mocked diagnostic/sleep tests; cross-app car behavior pending.'),
    ('Running apps and feature status', ['qm_running.js','qm_settings.js'], [], 'Head-unit local process/service status', 'Source verified', 'Hardware process list pending.'),
    ('Settings and navigation', ['qm_settings.js','qm_side.js','kit/runtime/display.js','kit/runtime/mgu.js'], ['page','playLayout','appearanceAccent','advanced'], 'HMI tab/button, controller and touchscreen inputs', 'Offline verified', 'Settings selections, persistence, forward page and simulated touch targets; real input pending.'),
    ('Optional install count', ['qm_checkin.js','tools/qm-stats-worker/worker.js'], ['statsShare'], 'Optional internet endpoint', 'Source verified', 'Default off, no deployed HEZIFIED endpoint.'),
]

def normalize(text): return hashlib.sha256(text.encode()).hexdigest()

def generate():
    files = contract.get('app_module_hashes', {})
    current = {p.name: normalize(p.read_text(encoding='utf-8-sig')) for p in APP.glob('*.js')}
    modules = []
    for name in sorted(set(files) | set(current)):
        state = 'preserved' if name in files and files[name] == current.get(name) else 'modified' if name in files and name in current else 'new' if name in current else 'replaced asset'
        modules.append({'filename': name, 'status': state})
    entries = []
    for name, paths, keys, signals, evidence, limit in features:
        entries.append({'feature': name, 'source_functions_or_modules': paths, 'hezified_paths': paths,
                        'input_signals_or_dependencies': signals, 'settings': [settings[k] for k in keys if k in settings],
                        'ID7': 'MGU; pending vehicle verification', 'ID8': 'MGU; pending vehicle verification',
                        'simulation_evidence': evidence.upper(), 'limitation': limit, 'hardware_evidence':'HARDWARE VERIFICATION PENDING'})
    updates = [
        ('Steady numbers and instant navigation','qm_hold.js, qm_motion.js, main.js','OFFLINE TEST PASSED'),
        ('Manual shift assessment','qm_pull.js, hezified_layout.js, qm_cluster.js','OFFLINE TEST PASSED'),
        ('LPFP and engine-reported ethanol','app.json, qm_freshness.js, qm_live.js, qm_logger.js','OFFLINE TEST PASSED'),
        ('Data completeness and expired readings','qm_coverage.js, qm_pull.js, qm_tune.js, qm_freshness.js','OFFLINE TEST PASSED'),
        ('Independent cluster pull report','qm_cluster.js','OFFLINE TEST PASSED'),
        ('Sensor availability','qm_sensors.js, main.js','SIMULATION VERIFIED'),
        ('Display profiles, gauge selection, shift design','hezified_layout.js, qm_settings.js, app.json','OFFLINE TEST PASSED'),
        ('Desktop log comparison and replay','tools/analyze_log.py, tools/compare_logs.py, tools/replay.py','OFFLINE TEST PASSED'),
    ]
    logger = (APP/'qm_logger.js').read_text(encoding='utf8').split('const CHANNELS = [')[1].split('const PRESETS')[0]
    channels = json.loads(subprocess.check_output(['node','-p',"JSON.stringify(require('./apps/hezified/qm_logger').CHANNELS)"], cwd=ROOT))
    report = {'logger_schema':channels, 'upstream': contract['upstream'], 'original_settings': len(contract['settings']),
              'preserved_settings': sum(s['key'] in settings for s in contract['settings']), 'total_settings': len(settings),
              'original_option_ids': sum(len(s.get('options',[])) for s in contract['settings']),
              'total_option_ids': sum(len(s.get('options',[])) for s in spec['settings']),
              'numeric_steps': sum(len(s.get('steps',[])) for s in spec['settings']),
              'signal_groups_original': len(contract['signals']), 'signal_groups_current': len(spec['signals']),
              'logger_channels_original': len(re.findall(r"\['\w+',",logger)), 'logger_channels': len(channels), 'feature_groups': len(entries), 'vehicle_verified_groups': 0,
              'feature_inventory': entries, 'module_inventory': modules,
              'v0_2_updates': [{'feature':name,'source':source,'evidence':evidence} for name,source,evidence in updates]}
    return report

if __name__ == '__main__':
    output = ROOT / 'FEATURE_MATRIX.json'
    report = generate()
    output.write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n', encoding='utf-8', newline='\n')
    print('Feature groups:', report['feature_groups'], 'settings:', report['preserved_settings'], 'of', report['original_settings'])
