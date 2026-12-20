# DEV06 offline engineering

Base `0e13270`. Source and synthetic head-unit evidence only. The manifest now identifies 0.5.4-DEV06. Dependencies, setting keys, diagnostic identifiers, request limits and release channels are unchanged. The [channel cleanup](DEV06-CHANNELS.md) after `34355a6` appends qualified gauge choices and updates the defaults for new installations and resets. It preserves saved choices.

## Independent gauge layouts

The six destinations are Dash, Live, Record, Exhaust, Diagnostics and Settings. Reopen Live, Record or Diagnostics to choose another tool. Live contains the two reference catalogs. Recording and pull analysis are under Record. Faults, Sensors, System health and Report a problem are under Diagnostics. The seven everyday settings groups share existing preferences with Advanced. Health and Advanced are shortcuts.

When parked, open **Settings → Gauge layouts**. Select Head unit, Cluster or HUD, choose a position and then a reading. Use Move / swap followed by the destination, or Clear for an empty position. The head unit offers seven pages of six positions. The cluster offers four positions and a temperature preset. HUD allows one or two scalar readings. Switching surfaces or cancelling drops the draft. Save writes only the selected surface. Choose Use original design and save to return to its original layout. The original head-unit designs and their profiles remain available. Layout choices are stored per device separately from those profiles.

A saved slot reserves a position even if its input is unavailable. The editor explains missing inputs. The six unqualified fields stay blank. Turbo speed and wastegate position remain labeled models. HEZIFIED does not infer ethanol from the fuel mix calculator, hardware selection or a tune. AFR EQ uses the existing gasoline-equivalent scale. The displayed slot set shares the existing diagnostic timer, three-slot rotation, background checks and recording priorities. A saturated recording can interrupt optional gauges.

Saving a layout never enables a display. Under **Settings → Cluster & HUD**, enable the desired output separately for the session. For a compact ID7 map widget use the normal BMW panel. A deliberately selected full-panel design takes priority. On ID8 check the BMW widget menu. Use the HUD settings to turn it off. Factory priorities, parked states, release, retry and restart consent remain in force.

### Offline and parked limits

The software fixtures cover selection, cancellation, provider expiry, the compact rectangles and priority transitions. Confirm real visibility, warning space, restoration and Standard / Reduced HUD behavior while parked on each head unit. Confirm actual boost with a measured ambient reference and the EGS oil source. Long provider interruptions can still end auto capture at two seconds. Do not raise engine speed to test auto recording while parked. The original guarded fault scanner does not distinguish a successful empty engine OBD reply from an engine timeout in saved results. The display therefore marks that coverage unconfirmed. Treat silent and refused units as unknown.

## Recording-first scheduling

This pass supersedes the earlier dashboard age policy below. A recording uses the selected columns fixed at start. To record mixture, choose **+ LAMBDA** before starting when a qualified source is available. There is no automatic selection. A ratio is stored as lambda. The AFR display uses a gasoline-equivalent scale of 14.7.

- Acquisition remains on the serialized timer. A scheduled lambda reply serves the recorder, center, cluster and acknowledged HUD together. A selected lambda may use a free slot once it reaches the fast CSV age boundary of 750 ms. On the dashboard, any required internal engine pressure read comes first, followed by lambda and the scheduled pressure pair when present. The existing three-slot rotation and combined dashboard limit are unchanged.
- When lambda is omitted, a visible readout may request it after the recording work and any reserved gearbox read. Never evict a scheduled key. Skip display-only work when the round has no room, when it has run beyond the existing 600 ms kick threshold, or while the current sample is less than 1.8 s old. No extra demand comes from a hidden, parked or unacknowledged display.
- After three seconds the display drops the number. **PAUSED** indicates recording contention after a previously valid reading. An unavailable or unsupported source stays unavailable. A fresh reply restores the readout. At high latency a recording without lambda can keep the readout paused for the entire saturated interval. Selecting lambda can still leave CSV gaps. Never count populated rows as distinct acquisitions.
- On other pages, if a selected intake and lambda would compete with the pair and there is a partial group after a full one, move selected lambda to the first group with the pair. A fresh or skipped display request never changes the selected set. Retain the order through the end of the rotation even across page changes. A round can exceed the display heartbeat before it reaches a display-only slot. Report lost capacity for that requested page without authorizing a late read.
- Sensor availability identifies the engine pressure source and the internal reference. Only measured-reference qualified actual and requested readings can supply gauges. The location of sensor A remains unknown. This does not establish a matching target site, a vendor channel or a physical sensor calibration. Field support rules still need independent specification confirmation.

The Live View image recoloring shortcut applies only to solid integer RGB panels. Exhaust artwork skips geometric work outside the rim cleanup band. Both retain the original pixels. The simulated display tests include a stalled popup, menu selection, parked HUD, late grant, factory interruption, withdrawal and recovery. No change grants ownership or bypasses consent.

### Offline checks and remaining vehicle work

Use `tests/test_recording_schedule.js` for delayed replies, sharing, recording priority, pause and recovery. Use `tests/test_pedal_identity.js` for both CSV layouts, source loss, plate exclusion, automatic capture and export to a temporary directory. The display, telemetry, field and platform tests exercise both generations and the existing dashboard layouts. Run `python3 tools/validate.py --full-gallery` for the complete offline suite.

Under separate owner authorization, check stationary session enablement, actual pressure sources and barometer status, pedal type and rest readings, recording with and without lambda, realistic data rates, visible pauses and recovery. Inspect saved columns and paired exports. Check menu selection after popup loss, HUD parking and late grants, warning and navigation priority, Stop All, sleep/wake and full BMW restoration on ID7 and ID8. Verify identification and field masks independently before claiming any fallback or vendor equivalence. Keep reporting uploads disabled.

## Follow-up to 23f6689

The following sections record earlier integration stages. The recording-first rules above and [current channel policy](DEV06-CHANNELS.md) take precedence.

Dashboard recordings reuse one mixture reading for the center fuel display and any acknowledged widget. The optional refresh waits until half the three-second lifetime has elapsed. No selected read is dropped. Compare both widget states with the same layout and settings, and separately compare against the former widget-off recording that could leave the dashboard mixture blank. Serial reply time can still reduce fresh CSV samples. The ordinary three-slot saturation limit below still applies.

Compact labels use AFR EQ for gasoline-equivalent AFR. LAMBDA stays in sensor ratio units. An absent reader or a disabled qualification reports unavailable with a reason. Neither implies a negative response from a car. A generic engine refusal cannot identify a tuner or a failed external sensor.

## Platform integration

The follow-up to the platform pages keeps 0.5.4-DEV06 local. The results under Widget AFR below describe the original candidate. The follow-up also treats an acknowledged mixture widget as a consumer on Sensors and Datalogger, including during recordings without lambda. It first reuses scheduled reads. An optional read uses only a free slot, checks age at execution, and skips a valid sample younger than one second. Selected channels, sharing, ownership, Stop All, backoff and expiry still apply. In a full three-slot rotation no spare refresh is possible. A pressure pair plus intake temperature alone can fill a round.

Check all five current Sensors pages and the 12 layouts on both display generations. Record with and without lambda and test replies lasting 25, 100 and 250 ms. Look for blanks, stale values, changes to CSV columns and missing recovery after release. A simulated pass cannot predict bus latency.

Actual and requested engine pressures require a measured atmospheric reference. Each retains its own provider and sample age. Physical locations remain unverified, including when the identifiers match. Withhold differences, overlays and tuning conclusions on these sources and historical rows of unknown origin. Inspect standalone values in All readings, Sensors and Fuel. Keep the original CSV columns and stored values. Never use rail pressure relative to the manifold as low-side pressure.

Only the existing one-byte EGS oil path is eligible. The alternate definition remains dormant for compatibility. A generic engine ethanol refusal cannot identify a tuner or attached sensor. Check current replies separately from silence, malformed values and unconfirmed zero. Zero requires a recent positive sample from the same reader. No new vendor bindings, diagnostic identifiers or qualification profiles are authorized by these changes.

## Widget AFR

The fake-clock replay opens Fuel & Ignition, spends 15 seconds on Thermals and returns to Fuel. With a simulated reader taking 25 ms per value, the original scheduler made zero lambda requests during Thermals. The cluster source returned 29 blank samples before recovering on Fuel. Its redraw key already included mixture. A separate renderer replay checks redraw on loss and recovery for ID7 map and ID8 menu widgets.

After the change the same trace made 11 lambda reads with zero blanks. Only an acknowledged widget that actually drew a mixture field requests this extra work. The serialized fuel loop uses a spare slot and skips samples younger than one second. Existing Fuel, Live, Dash, Sensors, logging, pulls and sharing schedules retain priority. Slow background groups still run when vehicle signals supply boost. The three-second expiry remains in force. Slow replies, contention or missing data can still cause gaps.

The replay checks link parking, three failed reads, backoff, recovery, sharing and withdrawal. Renderer checks cover removing the slot, disabling the widget and covering it with a report. These fixtures separate polling from renderer ownership. They cannot establish physical visibility.

## Popup and diagnostics

An injected ID8 popup stall followed by a switch to Compact TWIN PRO menu mode consumed a retry after 15 seconds with no popup submission. The retry now waits while the popup has no consumer. The test verifies independent menu acknowledgement, pending HUD, factory priority and subsequent popup recovery. Initial transfer failure and the reason for any HUD interruption remain unknown. Retry limits and arbitration are unchanged.

Advanced Diagnostics separates center GPU availability from cluster and HUD phases. System Health distinguishes current and historical validation corrections by schema key and reports failed history writes separately. It keeps the existing warning flags and does not expose saved values. A ten-entry history with an invalid snapshot and a simulated failed save retained the original file bytes. A full history alone is expected.

## Other findings

- The earlier selected-boost and vehicle-temperature paths have been superseded. Public gauges use qualified actual and target pressure and EGS oil temperature. Calculated MAP, power and tire channels have been retired. Check the remaining internal pressure dependencies separately.
- Ethanol uses only the existing DME 550D and OBD 52 candidates independently of tune selection. Failure identifies the candidate group instead of attributing an absent value to a successful source. Unsupported describes these reads. It gives no evidence of a missing sensor or a zero blend. Separate comparison with a known channel label and reading remains open.
- The timing replay on both platforms feeds 150, 900 and 800 ms followed by 256 frames at 8 ms. It records one rate-limited slow-frame warning, 900 ms maximum, 8 ms rolling p95 and 15.05 ms mean across all 259 frames. A latest warning cannot classify previous events. No heap leak or cause of a field stall was established. Dependency text reports requirements only.

## Reproduction

All commands below passed from the worktree root with local Node and Python. The full validator exited 0, including 32 Python tests, the JavaScript suites and 12 offline replay layouts. SDK packaging and hardware were excluded.

```powershell
python3 kit/tools/build.py --preview-only hezified
node tests/test_schedule.js
node tests/test_field_readouts.js
node tests/test_runtime_telemetry.js
node tests/test_telemetry.js
node tests/test_displays.js
node tests/test_cluster_settings.js
node tests/test_settings_backup.js
node tests/test_health.js
node tests/test_passive_tyres.js
node tests/test_debug_reports.js
python3 tools/validate.py
```

For direct migration, set `HEZIFIED_UPGRADE_FIXTURES` to a temporary JSON array of the version and settings from each local frozen manifest and run `node tests/test_upgrade_settings.js`. DEV02 through DEV05 each passed with 261 definitions, customized preferences, disarmed controls and restart. The validator's default upgrade fixtures alone do not cover those definitions.

## Separately authorized parked checks

Use the [current channel checks](DEV06-CHANNELS.md#parked-checks). Repeat the page sequence on both generations with sample ages and simultaneous displays. Verify popup startup separately from menu selection, factory takeover and restoration, and HUD visibility after interruptions. Check the settings category without resetting or rolling back. Compare separate ethanol observations without simultaneous diagnostic clients. Real upgrade, second update, dependency checks and release qualification remain outstanding.
