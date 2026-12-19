# HEZIFIED 0.5.3-DEV05

This local development build follows the distributed 0.5.2-DEV04 test release at 698d4ca. Store metadata stays numeric. The in-app label distinguishes the development build from a general release.

## Customer changes

The dashboard shortcut opens Quick settings. Advanced still exposes the full menu. History excludes menu navigation and the current active switch. Undo preserves those choices, including when reading older snapshots. Temporary navigation expires once changes can be saved. Stationary editing distinguishes missing speed from motion. Optional display permissions still reset after a pause or restart.

The Datalogger discards its in-memory trace on pause. Saved recordings remain intact. VECTOR and HALO now show NO DATA when both speed and RPM are missing. Live view, the diagnostics footer and color swatches use higher contrast. Cluster cards use a deterministic tie breaker on older engines.

Cluster Diagnostics leads with a reason and a next step. Sustained socket backpressure for 15 seconds changes the reported phase to stalled. A drain restarts observation. This makes no additional request, ownership claim or retry. Renderer acknowledgement cannot establish physical visibility. The existing outage limit and manual parked recovery remain in place.

## Reliability and compatibility

A single valid UTF-8 BOM is accepted in settings and history. Corrupt settings remain locked. The reader declines settings above 4 MiB and history above 16 MiB to limit startup memory. Oversized settings stay in place for recovery. Incomplete atomic writes remove only their own temporary file. Settings and history failures warn the owner. The fuel calculator checks the two hidden blend percentages against 0–100. Cabin teardown cancels delayed discovery and ignores late callbacks.

Startup steps and legacy log messages receive additional identity filtering. Report sharing still requires inspection. The desktop canvas reuses opaque scanlines, caches glyph column calculations and skips pixels outside arc bounds. The original blend and boundary rules remain in force. No changes to diagnostic budgets, DME qualification, fault-clear guards or renderer ownership are intended.

## Remaining engineering work

- [ ] Independent review of the exact integrated revision, including callback teardown, guarded history and display backpressure.
- [ ] Native Node 8.16.2, SDK-linked package, iDrive controller navigation, power interruption and actual display visibility on both platforms.
- [ ] Reproduce the historical ID7 Sensors exception if it recurs. Preserve a sanitized report. Recheck physical output on ID8 after the R02 symptom.
- [ ] Resolve the trusted-base preflight through a separately reviewed maintenance decision. Complete hosted checks before any release. Verify real upgrade, second update, one tile, saved choices and recovery.
- [ ] Keep both DME gates disabled pending documented per-software compatibility, scheduling capacity and separate authorization. Extended endurance remains unverified.

Use the [stationary checklist](../BETA_TEST_PLAN.md) only after separate approval. Existing users should keep their current source. Development has no publication or vehicle authorization.
