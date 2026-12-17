# HEZIFIED 0.2.0-beta

Private development candidate. Store manifest version 0.2.0 on the authorized development/v0.2.0 branch.

## Changes

- Adapted Queensland Motorsport 1.1.6 steady readouts and manual upshift assessments, 1.1.7 instant navigation and port status improvements, and 1.1.8 read-only LPFP and engine-reported ethanol source definitions.
- Corrected incomplete-telemetry pull grades and Tune Analyser verdicts, stale target handling and independent cluster pull report delivery.
- Improved Phantom Blue dashboard and secondary pages, five distinct ID7 and HUD layouts, and fifteen ID8 size/layout combinations.
- Added sensor availability, presentation profiles, per-layout gauge choices and configurable shift indicators.
- Desktop log analysis, custom speed intervals, aligned comparisons and native-render playback from local CSVs.
- Versioned original source contracts, negative tests, mock diagnostic and renderer tests, and expanded preview galleries.

## Release evidence

| Gate | Status |
|---|---|
| Original setting, signal, logger and dependency contracts | SOURCE VERIFIED |
| Offline build, emulation, mock data and safety checks | See [test results](TEST_RESULTS.md) and [validation](docs/VALIDATION.md) |
| Actual BMW SDK package, Store discovery and install | HARDWARE VERIFICATION PENDING |
| Native renderer, factory-warning priority, supported ECU sources, physical vehicle controls, USB and coexistence | HARDWARE VERIFICATION PENDING |
| Private source synchronization | Implementation commit 75796c2 verified on private development branch; offline GitHub CI passed. See the final development report for archived documentation checkpoint SHA. |

The original private beta is recoverable on overnight/v0.1.0-beta. No credentials, BMW SDK or vehicle logs are included. No public release or vehicle installation occurred.
