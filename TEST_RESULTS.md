# Offline test results

Candidate: HEZIFIED 0.1.0-beta (Store manifest 0.1.0), December 17, 2026.

| Check | Result |
|---|---|
| Pinned upstream contract | 110/110 settings, 16/16 signal groups, 20/20 logger channels, original diagnostic and safety code hashes verified |
| JavaScript syntax and native source staging | Passed for offline preview |
| Diagnostic sleep guard | 23 checks passed |
| Mock diagnostic transport | Expected reads and specifically allowed feature command passed; unauthorized services blocked |
| Native dashboard selection | Five layouts, persisted choice, fallback for invalid choice and xDrive tap interaction verified |
| Native secondary screens | Engine, thermals, fuel/ignition, optional fuel mix, exhaust, logger, faults and tune analyser; settings picker and missing-data state rendered |
| Native cluster and HUD drawing | Five ID7 panel concepts, five ID8 widget concepts in three sizes, legacy ID8 designs and HUD concepts rendered with simulated data |
| Logger fixture | 12 synthetic rows recorded; event marker and local mock USB export verified |
| Log analysis | Three unit tests passed |
| Data scenarios | Shared reference fixture plus idle, cold, cruising, shifting/redline, warning, braking, missing, disconnected, stale and signed-value scenarios rendered |
| Store source format and identifiers | Schema, numeric version, independent app/tool IDs and output path statically verified |
| Clean extraction | See [validation record](docs/VALIDATION.md) |
| SDK package and vehicle functions | Deferred; no BMW SDK available locally and no physical vehicle testing authorized |

The simulator uses native JavaScript drawing code with deterministic vehicle data and a host software renderer. The actual MGU graphics service, diagnostic network, ECU responses, physical USB, head-unit sleep and factory warning priority require hardware qualification. The 23 sleep checks exercise the kit guard in isolation. No actual vehicle commands were transmitted.

Corrected during development: dashboard layout persistence, missing telemetry state, peak and target information, nine-tab header crowding, fuel-pressure text sizing, independent renderer/USB ownership and Store-compatible numeric version. Real diagnostic data accuracy, all live control paths and native rendering remain open.

See [feature matrix](FEATURE_MATRIX.json), [parity checklist](docs/PARITY.md), [performance](PERFORMANCE.md) and [vehicle validation plan](docs/VEHICLE_VALIDATION_PLAN.md).
