# HEZIFIED 0.5.4-DEV06 qualification plan

Verify the exact source revision and release label. No installation or physical session is authorized here. Suspend DEV02 vehicle testing because its Clear All action lacks the motion interlock. Do not install the review branch. The checks below require a separately approved candidate and session.

## Simple and Advanced settings on both platforms

- [ ] For a new configuration, check that Quick settings fits on one screen. Confirm the Cluster, HUD, Car & safety and System Health entries are easy to reach by controller and touch.
- [ ] Confirm the previous Show all settings preference is respected. Navigate between Advanced and Simple settings. Check layout, profiles, units and hidden preferences across a normal restart.
- [ ] Confirm that the cluster diagnostics and factory restoration controls remain accessible. Keep optional controls disarmed. Do not activate vehicle functions to test menu navigation.
- [ ] Use only the sanitized software summary for feedback. Keep raw logs private.

## ID7 retest requiring separate authorization

- [ ] Stationary only. Confirm build 0.5.4-DEV06 and factory instruments first. Keep diagnostic controls disarmed. In a vehicle session explicitly select TWIN PRO under ID7 whole cluster design. Check that the TWIN PRO title and left gauge bars clear the native Back column on the center display. Also check the PHANTOM inset.
- [ ] In Developer & Support open Cluster Diagnostics. Record only the sanitized software report. Compare the panel offer, all three availability flags, target owner, shown layer count and actual display. If a core signal is unavailable, leave the panel inactive.
- [ ] Verify factory warnings remain visible and the factory display returns when selected. Stop at any loss of factory information. Test the separate compact map widget with the factory design selected only when safe. Do not force ownership or simulate vehicle faults.

## ID8 retest requiring separate authorization

- [ ] Confirm build 0.5.4-DEV06 and the saved units. Check that the G80 side rail leaves the full dashboard title visible. Keep vehicle controls disarmed.
- [ ] In a stationary vehicle session, check Support with cluster output off. For a separate widget check, use Cluster & HUD and the cluster widget menu when menu mode is selected. Check target and layer acknowledgements against the visible result. ID8 has no full-panel target.

## Readouts on both platforms

- [ ] Start with factory displays and controls disarmed. Check six saved profiles, custom palettes, scale overrides, layout preview, Cancel and restoration. Preserve the original settings if they are unreadable. Never reinstall to clear a warning.
- [ ] Check all twelve layouts while parked. Verify correct gear and live values or dashes. Inspect the TWIN PRO and RACE PRO numbers and peak markers. Do high-load and warning-transition reviews with offline fixtures only.
- [ ] Check USA and Metric alert choices. Coolant at 110 °C is 230 °F. Gearbox at 115 °C is 239 °F. Preserve the original selection. Verify AFR at lambda 1.00 is 14.70 using a synthetic sample.
- [ ] Expect dashes for oil pressure, KNOCK and KR AVG with the gates closed. Check Signal Health and Help. Do not request data, induce knock or change approvals. If a display fails, compare the reported link, owner, layer evidence and actual factory view separately.

- [ ] Compare the intake temperature difference in Turbo and Fuel in each temperature unit. With the engine off, check for neutral air charge and boost comparisons. Confirm the logger readout follows unit selections while saved headers remain metric.
- [ ] On Sensors, observe the ages on the second page for a minute. Record any gaps with link-sharing and recording status. Check the third page independently. Engine ethanol may legitimately be unavailable. Leave port injection configured for the installed hardware.

## Offline review now

- [ ] Verify the checksum manifest and source ZIP. Run python3 tools/validate.py --full-gallery and python3 tools/privacy_check.py in a clean extraction. No hardware or accounts are required.
- [ ] Open the offline gallery. Compare all twelve layouts, then switch to cold, redline, shift, warning-shift, missing, stale, invalid and recovered. Check metric and imperial labels, negative pressure, extreme widths, gear states and graph gaps.
- [ ] Compare the original eight layouts against the prior release. Check the ID7 composite and all three layers, ID8 fit views and HUD separately. Record the preferred layout, widget width and troublesome frame keys.
- [ ] Check startup and every secondary page. Check synthetic fixtures only in the desktop simulator. Confirm preview cancel/apply, restart persistence, reset, rail navigation, locked controls and controller focus. Verify missing readings do not resemble valid zeroes.
- [ ] Review synthetic log headers, incomplete runs, ghost protection, simulated USB copy and replay. Run the renderer interruption, competing target, Stop all, sleep and diagnostic allowlist checks before considering hardware.

- [ ] Open Developer & Support, mark a synthetic issue, page through a report and confirm USB export is blocked while HEZIFIED is inactive. Review the software-only export and history retention rules in [the guide](docs/DEBUG.md).

## Future controlled stationary qualification

Pending separate owner authorization, actual hardware identification, compatible Store source-build prerequisites, verified recovery and a qualified operator. The Store obtains its SDK from a stock donor on the target; package build and inspection are part of qualification. See docs/STORE.md. This checklist authorizes no connection, vehicle command, coding, installation or driving.

- [ ] Record only redacted model family, actual head unit, cluster, software revision, HUD variant, renderer and dependency versions. Confirm source identity, numeric manifest, package contents and rollback availability. Establish an untouched factory display and battery/sleep baseline.
- [ ] Start with factory cluster and HUD, available vehicle data and all controls disarmed. Confirm title, icon, startup, shutdown, repeated launch, responsiveness, saved units, layout and settings migration. Check input focus, back, paging and touch.
- [ ] Compare approved read-only values with a trusted reference at standstill. Check source age, scaling, supported zeroes, unavailable sensors, interrupted feeds and recovery. No engineered faults, clearing, output tests, tuning, light shows or performance pulls.
- [ ] Qualify one display at a time. Start with compact for ID8. Check mandatory instruments, telltales, normal factory warnings, overlays and priority during permitted stationary observations. Confirm relinquishment after disable, competing ownership, Stop all, app exit and renderer restart. Check HUD restoration independently.
- [ ] Check one tile, retained units, AFR selection, six profiles and designer settings after an in-place upgrade and a second separately approved update. Verify missing signal indicators and dependency handling.
- [ ] Confirm recording stops cleanly and connections, timers, file handles and display claims are released. Compare sleep and battery impact to the baseline under the approved observation procedure.
- [ ] Stop on any warning obstruction, incorrect reading, unresponsive input, failed restoration, sleep anomaly or unexpected diagnostic traffic. Return to factory displays. Use the approved rollback procedure and record only redacted results. Requalify after any change.

## Recovery

Keep prior release files and settings backups separate. For source recovery, verify the bundle in an existing repository using git bundle verify followed by its path. Inspect its recorded snapshot refs and verify the candidate and all preserved tips in a separate bare repository as specified in [the release checklist](release/CHECKLIST.md). Run offline validation again. Never ship the bundle or source ZIP to the vehicle. Preserve the existing installation, subscription and last qualified settings. A customer recovery needs a separately approved higher numeric version.

Before any approved live reads, verify the isolated session and absence of real application traffic. Change the next-launch session deliberately, then restart and confirm all actuator/renderer activation settings are ineffective until explicitly chosen. Keep prior app settings and recovery references.

## DEV05 additions for a separately authorized stationary session

- [ ] Start from the approved 0.5.2 installation. Record the existing source, version, colors, profile, units and layout. Preserve backups. Verify the exact approved package and dependencies before any update.
- [ ] Check one tile after an in-place upgrade and after the next authorized update. Stop for duplicate tiles, lost preferences, missing dependencies or changed vehicle permissions.
- [ ] Toggle the menu repeatedly. Restore a prior preference and verify the current menu and pause state remain unchanged. Visit Appearance with unavailable speed and again with valid zero speed.
- [ ] Pause on Datalogger. Verify the old trace disappears. Resume and check only fresh data appears. Check all twelve faces including VECTOR and HALO. Expect unavailable oil pressure, KNOCK and KR AVG.
- [ ] With optional outputs off first, check the selected profile and shared holds. Only with explicit permission enable one display at a time. Verify actual pixels, BMW priority, normal restoration, pause and restart. Keep Stop All available. Record symptoms without identifying data.
- [ ] Stop for a lost warning, obscured factory content, delayed output or unexplained control behavior. Release HEZIFIED requests, verify factory restoration and keep the vehicle parked. No fault clearing or write tests.

## DEV06 parked checks after separate approval

- [ ] On both generations confirm identity, retained units, dashboard slots, logger groups, disarmed controls and restart consent after an in-place upgrade. Verify restoration and a second update separately.
- [ ] Check each of the twelve layouts, return from settings and change layouts again. Compare Fuel, Thermals and the cluster for at least 15 seconds. Confirm fresh recovery and blanks on real loss.
- [ ] Observe popup startup, menu changes, HUD parking, normal navigation and factory warning priority, owner handoff, app background and restoration. Record frame times and memory over a longer stationary session.
- [ ] Compare the [catalog](docs/DEV06-POWERTRAIN.md) against independent readings on each supported calibration. Confirm pressure reference, requested versus actual, mixture scale, trim units, temperature source, gear, cylinder identity and unavailable channels. Verify sharing pauses optional work. Keep unqualified hardware hidden.
- [ ] Check category navigation and logger columns after restart. Confirm historical logs are unchanged. Validate privacy on a synthetic recording and scan both QR drafts without submitting. Keep uploads off and confirm leaving the page closes review.
- [ ] Stop for any factory disruption, unexpected communication, stale value presented as fresh, warning suppression, uncontrolled restart or loss of settings. Preserve local evidence without identifiers.
