# Feature parity

The DEV04 schema contains 261 settings, 1,736 choice entries, 111 numeric steps and 16 signal groups. It retains 109 upstream settings and retires the demo key. The original 20 logger channels remain. A new opt-in ethanol field is additive. See [machine-readable inventory](FEATURE_MATRIX.json) and [upstream audit](UPSTREAM_AUDIT.md).

DEV04 replaces the dashboard acceleration meter and both axis selections with engine telemetry. Saved Pro assignments migrate to transmission temperature. The hidden flip preference remains readable for compatibility. Raw acceleration measurements and the recording schema are preserved. The [dashboard notes](docs/DASHBOARD-TELEMETRY.md) describe coverage and limits.

## Historical v0.3.1 inventory

| # | Original functional area | Evidence carried into v0.3.1 |
|---:|---|---|
| 1 | Dashboard, gauges and shift lights | SIMULATION VERIFIED — eight layouts, live bar geometry and steady numbers |
| 2 | G-force and xDrive | OFFLINE TEST PASSED — both tap states in all layouts |
| 3 | Turbo and engine live | SIMULATION VERIFIED — active page, adaptive information hierarchy |
| 4 | Port injection | SOURCE VERIFIED — actual unsupported source state, no false injector-health result |
| 5 | Thermal monitoring | SIMULATION VERIFIED — original readouts/history |
| 6 | Fuel and ignition | OFFLINE TEST PASSED — 1.1.8 source definitions and mocks |
| 7 | Ethanol mix calculator | SIMULATION VERIFIED — separate manual blend page |
| 8 | Exhaust control and automatic handback | SOURCE VERIFIED — disarmed and guarded original logic |
| 9 | Tuner and Max Cooling | SOURCE VERIFIED — disarmed original logic |
| 10 | Steering-wheel shortcut | SOURCE VERIFIED — original hold and cooldown |
| 11 | Datalogger | OFFLINE TEST PASSED — original channel contracts, freshness and ethanol opt-in |
| 12 | Saved logs | OFFLINE TEST PASSED — synthetic files, existing compatibility |
| 13 | USB export | OFFLINE TEST PASSED — mock mount and original CSV |
| 14 | Pull Coach and shift grading | OFFLINE TEST PASSED — eligibility, classifications, no false A/100 |
| 15 | Performance ghost | OFFLINE TEST PASSED — independent timing profiles |
| 16 | Tune Analyser | OFFLINE TEST PASSED — partial, insufficient and warning verdicts |
| 17 | Fault codes and clear workflow | SOURCE VERIFIED — protected scanner/clear logic and visual controls |
| 18 | ID7 full cluster, legacy and factory | SIMULATION VERIFIED — eight new faces, original choices |
| 19 | ID8 widgets | SIMULATION VERIFIED — eight × four sizes and legacy options |
| 20 | ID8 backgrounds | SOURCE VERIFIED — separate target IDs |
| 21 | HUD | SIMULATION VERIFIED — eight compositions and original options |
| 22 | Warning and pull popups | OFFLINE TEST PASSED — mock connection, warning priority, competing ownership and pending report lifecycle |
| 23 | Ambient boost lighting | SOURCE VERIFIED — original controls |
| 24 | Cabin zones and effects | SOURCE VERIFIED |
| 25 | Parked lighting sequences | SOURCE VERIFIED — original restrictions |
| 26 | Light Music | SOURCE VERIFIED |
| 27 | Holiday sequence | SOURCE VERIFIED — original timing, independent winter art |
| 28 | OBD sharing | SOURCE VERIFIED — original ownership logic |
| 29 | Stop All | SOURCE VERIFIED and popup stop mock |
| 30 | Diagnostic sleep guard | OFFLINE TEST PASSED — 23 checks |
| 31 | Running application monitoring | SOURCE VERIFIED |
| 32 | Settings | OFFLINE TEST PASSED — original choices and new profiles |
| 33 | Navigation | OFFLINE TEST PASSED — instant page switching, all standard pages plus fuel mix and Sensors |
| 34 | Touch and controller | SIMULATION VERIFIED — emulator focus, target bounds and tap |
| 35 | Optional anonymous installation counting | SOURCE VERIFIED — disabled by default, no configured endpoint |
| 36 | Original units and conversions | OFFLINE TEST PASSED — source scaling, mock fuel and desktop conversions |
| 37 | Persistent preferences | OFFLINE TEST PASSED — legacy and corrupt settings, layout/profile persistence |
| 38 | Logger precision | OFFLINE TEST PASSED — pinned original 20 channel array |
| 39 | Original user-controlled dependencies | SOURCE VERIFIED — pinned manifest and options |
| 40 | Upstream 1.1.6–1.1.8 additions | OFFLINE TEST PASSED — steady readings, shifts, instant navigation and fuel-source fallback |

Every vehicle-dependent item remains **HARDWARE VERIFICATION PENDING**. The [previous detailed checklist](docs/PARITY.md) and [gap list](MISSING_FEATURES.md) describe the original feature areas and unqualified hardware interactions. Passing the source and emulator contracts establishes the implemented offline behavior and preserved source, with full real-vehicle functional parity still to be demonstrated.

## v0.3.1 contract

The preserved v0.3.0 schema is frozen in tests/v030-settings.json. All 146 prior setting definitions and 582 option IDs are compared programmatically. The v0.3.1 totals were 149 settings and 586 option IDs, with all 111 numeric steps, 16 signal groups and 21 logger channels. The explicit session selection replaces automatic live fallback while demo is displayed. Vehicle operations retain the original guards and require fresh session activation. Actual hardware parity remains pending.
