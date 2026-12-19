> Historical comparison. See [current feature parity](../FEATURE_PARITY.md) for DEV03.

# Queensland Motorsport feature parity

Original baseline: Queensland Motorsport 1.1.5, revision [`2e781ad`](https://github.com/schnimo/qm-apps/commit/2e781ad2e585e949cdf741b1df25ab8998536452). Current source contract: 1.1.8 [`b294426`](https://github.com/schnimo/qm-apps/commit/b294426c20adce0ac29802c72cec14c031d1bcef). The 110 original setting keys, 305 option IDs, 16 interface declarations, diagnostic/scaling configuration, screen/button contract and original 20 logger channel definitions are checked automatically against the two pinned contracts. Core diagnostic guard, feature-control and sleep/panic mechanisms are compared by source hash. Six startup defaults remain intentionally changed.

The v0.3.3 build preserves the 149 settings and 586 option IDs of v0.3.1. It offers 191 settings, 1,116 option IDs, 16 signal groups and 21 logger channels. See [current evidence](../TEST_RESULTS.md). The table describes the original eight displays. RACE PRO and TWIN PRO prioritize the dials and selected readings. The dashboard selector and secondary pages remain available for the other views. Compact displays use fewer side readings.

For the 0.3.0 test evidence across the 40 functional areas, see [FEATURE_PARITY.md](../FEATURE_PARITY.md). The following table records inherited feature coverage and original compatibility conditions.

**Evidence labels**

- **Offline verified** — exercised in the PC emulator, fixture or source-contract test.
- **Retained** — implementation and controls are present; feature behavior has not been individually exercised end to end.
- **Vehicle pending** — requires a compatible MGU or vehicle to qualify.

| Queensland Motorsport capability | HEZIFIED implementation | Evidence |
| --- | --- | --- |
| Dash, RPM/redline/shift lamps, speed, gear/selector and estimated gear | Eight selectable dashboard geometries; original scaling and gear logic | Offline verified with same simulated input; redline and no-data paths available. Vehicle pending. |
| Boost, target, peak, power and torque gauges | Retained in each layout, including scales and peak values/markers | Offline verified. Vehicle pending. |
| Lambda and rich/lean state | Retained in each layout | Offline verified. Vehicle pending. |
| Oil, coolant, intake temperatures, units, state and levels | Retained in each layout; secondary Thermal page unchanged in information | Offline verified. Vehicle pending. |
| G-meter, peak, axis flip and xDrive carousel | Tap switching, axle split, front torque, clutch and gearbox details, split trace; source data and settings retained | Offline drawing and navigation; live axle values pending. |
| Throttle, braking and brake-pedal indicator | Present in all eight layouts | Offline verified. Vehicle pending. |
| Turbo/port live view / engine telemetry | Original page, calculation and port settings; updated container styles | Offline page navigation. Sensor interpretation pending. |
| Thermal history, gearbox and EGS, outside temp | Original configurable tile data, min/max and trends | Offline page render. Vehicle pending. |
| Fuel & ignition, high/low fuel pressure, IAT heat soak, timing, boost/load comparisons, cylinder misfires, reset baseline | Original tiles/configuration and reset controls; dynamic text-fit keeps values visible | Offline page render. Reset and data accuracy pending. |
| Fuel blend calculator, tank estimate and target | Original optional page, config and signals | Optional fuel mix page rendered offline; vehicle input qualification pending. |
| Exhaust flap and automatic handback | Original guarded controller and tuning adapters | Guard source hash checked; live functions pending. |
| MHD map switch, Max Cooling, supported tuner adapters | Original engine/tune controls, disarmed by default | Guard test with fake transport; vehicle pending. |
| Cruise-cancel steering shortcut | Original hold logic, choices and cooldown | Source retained; real steering input pending. |
| Datalogger and channel/preset management | 20 original channels and precision, original recording, auto-record, mark and saved-log features | All 20 channels checked, page rendered, 12 synthetic rows and event marker recorded; hardware workflow pending. |
| USB CSV export | Separate `HEZIFIED_logs` destination, same export handshake | Local mock USB export passed. Physical USB pending. |
| Pull report, best run and ghost | Original scoring, persistence and analysis functions | Source retained; actual pulls pending. |
| Tune Analyser | Original analysis and chart page | Offline page render. Real log quality pending. |
| Fault codes, per-unit scan and clearing | Original fault reader, clearing confirmation and allowlist | Source hash checked; page rendered. ECU operations pending. |
| ID8 compact/wide/big widget and four original widget designs | Original choices plus new layout-aware HEZIFIED design | New widget art rendered offline for eight layouts, original options retained. Vehicle pending. |
| ID7 full cluster race/ring/dials + car mode | Original choices plus HEZIFIED panel face | New panel art rendered offline for eight layouts. Actual warning takeover and coexistence pending. |
| HUD boost, shift, temperatures, logo, test mode and popups | Original toggles, geometry, claim, warnings and test; layout-aware bar style and wordmark | New HUD renders offline; projection, warning priority and visibility pending. |
| Cluster background variants | Original five choices and optional background tool, new target/content/scene IDs | Static collision check. Actual target registration pending. |
| Ambient boost light, cabin zone colors and animations | Original settings and guarded implementations | Source retained; lighting output pending. |
| Parked light shows, Light Music and 16-step tempo sequences | Original settings, restrictions and sequence code | Source hash checked; no actual lights activated. |
| Holiday animation, HUD/cluster/cabin sequence | Original timing and triggers with independent procedural HEZIFIED winter scene | Art adapted; complete animation/timing qualification pending. |
| Share OBD, Stop all, running apps and sleep guard | Original coordination, control and sleep logic | 23 sleep-guard checks passed, source hashes matched; cross-app coexistence pending. |
| Settings, Quick settings and Show all | 110 original setting definitions preserved; new dashboard choice | All eight settings choices selected, saved and reopened in actual Settings class. Other settings retained. |
| Page tabs, side rail, iDrive controller, touch, optional navigation | Original navigation code; all standard secondary pages rendered | PC navigation tests passed; controller/touch on head unit pending. |
| Optional anonymous install count | Original setting and worker, separate product identity and endpoint name | Disabled by default; worker deployment and request behavior pending. |

## Intentional beta default changes

All original option values remain selectable. `clusterDesign` defaults to the new HEZIFIED design when the widget is enabled; ID7 full cluster starts with the car's panel. `clusterMode` defaults to menu selection. `popups`, `popupStart` and `statsShare` start off. The layout choice defaults to PHANTOM. Original controls and their guards remain present.

## Remaining work before publishing

- Vehicle test the build, app install/restart/removal, data accuracy, all secondary settings and controls, OBD sharing and sleep behavior, and BMW warning visibility with every cluster/HUD mode.
- Verify the Store discovers the `0.3.0` application manifest using an owner-approved branch source. Numeric version is required by the source validator; release label `0.3.0-beta` remains in product metadata. SDK-linked package generation and head-unit installation are unverified.
- Exercise all live write features, optional light/holiday workflows, USB export and third-party app coexistence in the corresponding supported vehicle conditions. The offline suite does not certify safe real-car operation.
- Secondary screens have been revised while preserving the original controls. Further refinements and all physical HMI interaction tests remain open.
