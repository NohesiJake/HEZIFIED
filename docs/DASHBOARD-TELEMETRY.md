# Shared dashboard telemetry

This worktree contains 0.5.4-DEV06. The installation identity, settings paths, original logger channels and existing measurement definitions remain unchanged. See [the integration record](DEV04-INTEGRATION.md) for tightened reply rules, guarded engine channels and removal of the unused identity query.

## What is visible

All twelve full center dashboards show RPM, actual and target boost, AFR or the selected lambda scale, HPFP, engine ethanol, oil pressure, throttle, oil, coolant, intake and transmission temperatures, knock and misfire. Speed, gear, power and torque remain available. US values are the defaults. Stored metric preferences and explicit Studio unit choices take precedence.

- Phantom, Apex, Stealth, Drag and Twin group boost and fuel beside the main instruments, with thermal readings and counters opposite. Velocity keeps its wide tachometer and middle engine column.
- Circuit retains its upright boost, power and torque gauges. TRACE puts the fuel readings below its history plot.
- Twin Pro, Race Pro, Vector and Halo keep their configurable slots. A lower strip shows the remaining fields, including any reading displaced by a custom slot. A unit override can leave the global unit visible in the strip too.
- The xDrive tap remains available. There is no dashboard acceleration meter or axis selector. Each retired Pro selector maps to gearbox temperature on settings load and profile import. The original recording channels, historical logs and raw sensor diagnostics remain available.

## Reading a dashboard

Numerical digits can hold for 200 ms. Bars, status flags, warnings and availability change on the next frame. ETHANOL is the engine value in percent. The four fixed thermal scales end at 160, 140, 100 and 150 °C for oil, coolant, intake and transmission. The same native values fill the same fraction in USA and Metric. Custom endpoints and warning thresholds remain separate. An 80 psi dial scale never expands the accepted sensor range.

## Data boundaries

`hz_telemetry.js` processes one center frame at a time. It applies freshness, finite range checks, boost sample coherence and the gearbox-to-EGS fallback before layout rendering. It uses the existing units and alert thresholds. An unavailable value renders as dashes. Valid measured zeros remain visible. Gauge endpoints and graph history are independent of current readings.

All faces use the existing bounded dashboard rotation for supported fuel pressure and ethanol fields. Logging, pulls, sharing, user opt-outs, sleep and Stop All retain their priority. No new diagnostic service or polling timer was added.

The [BMW channel adapter](DME-CHANNELS.md) supports oil pressure, sampled knock status and mean knock retard. Both production compatibility lists are empty. All three positions remain unavailable without verified evidence. Ignition angle, cylinder corrections and historical timing drops cannot establish a knock count. Misfire uses the existing monitor and reset baseline. It needs a fresh complete cylinder set. A missing bank, invalid count or expired sample suppresses the total. The existing Fuel page and slow refresh supply monitor samples. A dashboard alone does not continuously poll every cylinder.

## Reproduce offline

1. Run `python3 tools/validate.py --full-gallery` in this worktree.
2. Run `python3 tools/review.py preview/phone --linked` for a responsive gallery. Keep the adjacent assets folder. For a single center comparison run `node tools/telemetry_gallery.js dist/hezified preview/telemetry`. Open the generated index locally or compare the three paired PNG sheets. An optional final scenario argument such as `metric`, `missing` or `warning` uses the existing fixtures.
3. Run `python3 release/channel_history.py preview/history.json` in a full checkout with the frozen remote tracking refs available.

The gallery applies the kit's display placement to a software rendering of the app content. It reserves the ID7 navigation column and uses the ID8 app surface and side rail. It omits factory chrome. Tests exercise both layouts of the screen, unit changes, custom slots, warning boundaries, stale and missing data, and text bounds. Knock, misfire and oil pressure test inputs are synthetic only. Physical sensor support, readability, renderer timing and display priority require separate vehicle qualification.

## Previous verification record at f12edf4

The offline suite passed with 28 Python tests and 47 JavaScript test files. Coverage included 288 full-screen dashboard cases across both placements, 6,912 layout stress frames and 3,504 matrix images. All 18 historical HEZIFIED manifests passed the settings load and restart rehearsal. Tests imported all 16 retired selectors across six profile slots and rejected 116 malformed or forbidden backups.

The synthetic Store build check, 84 simulator surfaces and source privacy check passed. Four comparison sets cover the normal US defaults, metric, warning and missing-data scenes. No vehicle or hosted release action was part of these checks.
