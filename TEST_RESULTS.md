# Offline test results

Candidate HEZIFIED 0.2.0-beta, Store manifest 0.2.0, December 17, 2026.

| Check | Evidence |
|---|---|
| Pinned upstream contracts | SOURCE VERIFIED — 110/110 original settings, 305/305 option IDs, 111 numeric steps, 16/16 signal groups, 20 original logger channels, dependency and protected diagnostic hashes |
| JavaScript syntax and preview build | OFFLINE TEST PASSED |
| Sleep guard | 23 original checks passed |
| Mock diagnostic transport | Expected reads and specific permitted feature command accepted; unauthorized services blocked |
| Data integrity and shifts | OFFLINE TEST PASSED — exact missing-channel reproduction, stale/invalid/legacy samples, interrupted pulls, partial-data warnings, manual classifications and delayed gear |
| Runtime telemetry | OFFLINE TEST PASSED — steady-number timing, page change, expiry/recovery and mock fuel/ethanol selection |
| Cluster delivery and ownership | OFFLINE TEST PASSED — pending report, cancellation, disabled/startup/warning preferences, competing ownership, restart and failed upload retry |
| Display compositions | SIMULATION VERIFIED — all five dashboards and both right-panel states, five ID7 designs, 15 ID8 sizes/designs, five HUDs, bounds and 80+ labels/layout checks |
| Secondary screens | SIMULATION VERIFIED — actual page navigation and mock controls, warning/unavailable cases, wide layouts, Port states, Sensors paging, mix increment and history gaps |
| Logger | OFFLINE TEST PASSED — original CSV precision, opt-in ethanol, 12 rows, marker and mock USB export |
| Desktop tools | OFFLINE TEST PASSED — analysis, custom intervals, aligned log comparison, missing-data replay and native frame rendering in all five layouts |
| Python suite | 20 tests passed, including nine negative contract checks and eleven analysis/replay cases |
| Visual scenarios | SIMULATION VERIFIED — shared comparison, cold, idle, normal, high/low, redline, shift, braking, warning, signed values, invalid, stale and missing scenarios; four formerly variable screenshots matched on repeated fixture-clock runs |
| Baseline CI | GitHub offline workflow run #1 succeeded for the prior beta commit |
| 0.2.0 clean source and CI | Full clean-source suite and all 72 visual hash comparisons passed at implementation commit 75796c2; private GitHub offline workflow #2 succeeded. See docs/VALIDATION.md and final report for final documentation checkpoint verification. |
| SDK and vehicle qualification | HARDWARE VERIFICATION PENDING |

The initial 0.2.0 integrated regression identified an incorrect dictionary removal in a new negative-test fixture. The test was corrected to remove a real original signal key; the full 20-case Python suite and remaining offline regression groups passed. Visual inspection also exposed low-contrast incomplete pull-report styling, a logo overlapping the new Sensors tab and a wide-screen test fixture with incorrect recorder width. The design and test fixture were corrected and rechecked.

All diagnostic and display testing used software fixtures or isolated mock transports. Real MGU rendering, warning priority, physical ECU response/cadence, USB and supported controls remain hardware verification pending. See FEATURE_PARITY.md and PERFORMANCE.md.
