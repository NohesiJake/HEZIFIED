# Independent QA review of 0.5.2-DEV04

Reviewed commit: `f12edf4` ("Unify telemetry across twelve center dashboards and migrate retired G gauges"), one commit on top of the CI-passed DEV03 candidate `a768824`.
Review branch: `t3/dev04-qa` in a separate worktree. Codex's checkout, the published DEV03 candidate and the other review branches were not touched. Nothing was published and no vehicle was contacted.

Evidence classes used below: **source** (read in the diff), **emulator/host** (the SDK-free build rendered and exercised in Node on the development PC), **not measured** (needs the head unit or a vehicle, and is outside this offline review).

## Verdict

DEV04 meets the brief. All twelve faces are still distinct, they show the same fourteen essential readings, the G-force meter is gone without losing a saved setting, and missing data reads as dashes.

I found one regression against DEV03 and one release-tooling slip. Both are fixed and tested on this branch. Several smaller observations are listed for Codex to decide. None of them blocks the build.

| # | Finding | Severity | Status |
|---|---------|----------|--------|
| 1 | The shared rows bypassed the 200 ms digit hold. Phantom, Stealth, Drag and Twin changed digits on 99 of 100 frames where DEV03 changed them 8 times. | Important (readability) | Fixed in `6cb6311` |
| 2 | `release/channels.py` `publish()` carried a second DEV03 contract check with a duplicated dictionary key that dropped the frozen DEV02 history. It was a weaker copy of the line above it, and a latent trap for the next edit. | Release tooling hygiene (no effect on the outcome today: the stronger check above it still ran) | Fixed in `38d0dab` |
| 3 | Peak power and torque *values* no longer print on Phantom, Apex, Stealth, Drag, Twin and Trace. The peak tick on the power and torque bars remains. | Behavior change | Reported |
| 4 | Twin Pro and Race Pro dials are about 16 % smaller (76 of 468 logical px go to the permanent strip). The speed, gear and RPM readout inside the dial is small. | Readability trade-off | Reported |
| 5 | OIL PRESS and KNOCK read `--` on every face for every user today. `oilPressure` is UNSUPPORTED and no knock counter exists. | By design, documented | Reported |
| 6 | `drawChassis()` in `main.js` has no caller (also true in DEV03). DEV04 edited it to print "Transmission temperature", but it cannot appear. Its header comment on line 17 and `app.json` `_optional` still mention the g-meter. | Dead code | Reported |
| 7 | Thermal bar scales differ by family: Phantom-style faces use 150/125/80/140 °C (oil/coolant/intake/gearbox) and Pro faces 160/140/100/150 °C. | Minor | Reported |
| 8 | The label reads `ENGINE E`. DEV03's Pro faces read `ETHANOL`. | Nit | Reported |

## What was checked

### 1. Twelve distinct designs, consistent essential telemetry
- Rendered DEV03 and DEV04 side by side for `normal`, `metric`, `warning` and `missing` (committed in `docs/qa-dev04/`, two sheets each, DEV03 left and DEV04 right). `redline`, `maximum`, `stale` and `cold` were rendered during the review and are not committed.
- Distinctness metric (mean pixel difference between every pair of the twelve faces, ID7, 0 to 255). Higher means more different.

| Fixture | Closest pair DEV03 | Closest pair DEV04 | Median DEV03 | Median DEV04 |
|---|---|---|---|---|
| normal | 9.67 (twin/trace) | 10.36 (twin/trace) | 19.4 | 19.7 |
| warning | 11.33 (twin/trace) | 11.34 (twin/trace) | 25.6 | 25.2 |
| missing | 4.30 (twin/trace) | 4.93 (twin/trace) | 12.95 | 13.04 |

  The faces converged slightly in the right-hand panel (eight faces now share one temperature and counter list) and diverged in the centre. Net distinctness is unchanged. `tests/test_dashboard_qa.js` now fails if the closest pair falls under 8.
- Every face, on ID7 and ID8, across all 33 fixtures, drew with no text outside the content area, no overlapping text and no `NaN`, `undefined` or `Infinity`. DEV03 passes the same sweep.
- Essential set on every face: RPM, boost, target, AFR/lambda, HPFP, engine ethanol, oil pressure, throttle, oil, coolant, intake and transmission temperature, knock, misfire. Speed, gear, power and torque stay. Vector and Halo went from 4 readings in DEV03 to the full set through their strip.

### 2. Transmission temperature
Gearbox is preferred. An out-of-range or stale gearbox value falls back to the EGS value, and both missing shows `--`. Zero degrees is a reading. The alert at the configured threshold (default 115 °C) colors the value and raises `GEARBOX HOT`. The Phantom-family headers keep their gearbox line, and every face shows the value in its rows or strip. Covered by `test_telemetry.js` and section 6 of the new test. A gearbox sentinel of 255 now has a test.

### 3. G-force removal
- No face on ID7 or ID8 draws G-FORCE, LATERAL, LONGITUDINAL, BRAKING or a g value, even when the input carries acceleration (new test).
- The 16 Twin Pro and Race Pro selectors that offered Lateral G or Longitudinal G no longer list them, and both stored values alias to gearbox temperature. `flipLong` is hidden but kept.
- The signal subscriptions, the `g` logger channel, the Sensors rows and the health rows still exist. That preserves historical log columns and diagnostics.

### 4. Gauge accuracy
Dial and arc geometry code is unchanged from DEV03 (no `arc`, `needle`, `angle` or `sweep` line in the diff). For the new bars, the new test reads the recorded drawing operations:
- Phantom thermal bars equal native value divided by scale, for oil, coolant, intake and gearbox, in US and metric.
- The boost bar equals boost over the configured maximum, in psi and bar. The target marker sits at the target fraction.
- Zero draws no fill. A reading above the maximum clamps to a full track.

### 5. US units, AFR, lambda
Defaults are °F, psi, mph, hp, lb-ft and AFR in a new install. AFR is raw lambda times 14.7 to two decimals, and raw lambda stays selectable and is what the logger records. Metric and explicit Studio corner units win over the default, and the shared row is used only in `auto` mode. Unchanged from DEV03: the defaults in `app.json` are identical in both builds.

### 6. Readability
Smallest drawn font, logical px, over ten fixtures on all faces and both platforms: DEV03 **11**, DEV04 **14**. Text items per face rose from 15 to 60 in DEV03 to 45 to 74 in DEV04, with no overflow or overlap (see 1).

### 7. Missing-data handling
- All fourteen essential keys show `--` for UNAVAILABLE, UNSUPPORTED, STALE, INVALID, expired (age at or beyond its TTL) and out-of-range input.
- Valid zero and vacuum stay visible: boost 0 → `0.0`, boost −0.5 bar → `-7.3` psi, throttle 0, HPFP 0, ethanol 0, knock 0, misfire 0 (new test).
- The boost target is dropped when it is not coherent with boost. `--` replaces a held digit on the same frame (new test).
- The misfire total is `--` unless every cylinder count is a valid integer.

### 8. Historical settings migration
- A `settings.json` holding all 16 retired selectors loads through the real head-unit stub with every one reading `gearbox`, and all other keys unchanged (new test).
- Profile import and export of those values is covered by `test_profiles.js` (existing, extended by DEV04).
- The Store schema gate accepts the removed options only for those 16 keys and only with the `gearbox` alias. Four negative cases are now tested.
- The full historical-manifest rehearsal in `tools/validate.py` passes (see the results below).

### 9. Rendering performance (emulator/host, not head unit)
Node 26 on the development PC, 2,000 frames per face after warm-up, `drawQm` into the kit's Recorder. Best of two interleaved runs.

| Face | DEV03 median ms | DEV04 median ms | DEV03 draw ops | DEV04 draw ops |
|---|---|---|---|---|
| Phantom | 0.21 | 0.24 | 2,687 | 3,048 |
| Apex | 0.20 | 0.24 | 2,733 | 2,836 |
| Velocity | 0.24 | 0.28 | 3,020 | 3,315 |
| Stealth | 0.17 | 0.21 | 2,289 | 2,624 |
| Circuit | 0.19 | 0.23 | 2,607 | 3,056 |
| Drag | 0.18 | 0.22 | 2,325 | 2,688 |
| Twin | 0.20 | 0.24 | 2,723 | 3,058 |
| Trace | 0.19 | 0.25 | 2,525 | 3,204 |
| Twin Pro | 0.20 | 0.30 | 2,206 | 3,084 |
| Race Pro | 0.21 | 0.32 | 2,363 | 3,241 |
| Vector | 0.11 | 0.21 | 1,296 | 2,456 |
| Halo | 0.09 | 0.19 | 1,446 | 2,606 |

- Worst p95 in DEV04 is 0.80 ms (Race Pro). Vector and Halo roughly double because they now carry the full strip. Most of the cost is the added text.
- Garbage collection is unchanged: about 670 to 720 collections and 130 ms in total for 12,000 frames in both builds, with flat heap growth.
- Polling traffic (source): every full face now sets `ethanol:true, pressure:true` in the existing bounded rotation. Faces that did not poll those rails before gain about five reads per eight rounds. The per-round envelope, recording priority, sharing gate and the throttle and lambda cadence do not change.
- **Not measured:** head-unit frame time, bus load and the endurance tests. The two endurance processes were left running. The host margin (0.3 ms against a 33 ms frame) is large, but it is not evidence for the head unit.
- The new test caps draw operations at 4,200 per face. The warning fixture peaks at 3,423 in DEV04.

## Fixes (commits on `t3/dev04-qa`)

| Commit | Change |
|---|---|
| `deb6100` | `tools/compare_sheets.js`: the side-by-side sheets and the pairwise distinctness metric. |
| `6cb6311` | `hezified_layout.js`: hold only the text of the shared rows, so bars, warning colors and dashes stay immediate. `tests/test_dashboard_qa.js`: digit steadiness, bar scales, zeros, G-force absence, distinctness, op budget, transmission fallback and migration. |
| `38d0dab` | `release/channels.py`: remove the duplicated, weaker publish check. `tests/test_store_floor.py`: the retired-selector exemption and a duplicate-dictionary-key guard over `release/*.py`. |

Mutation checks (each fails the matching assertion and passes again once restored): digit hold removed, a thermal scale changed, gearbox range widened to 300, zero treated as missing, boost target marker moved, and the pre-fix `channels.py`.

## For Codex to decide
- Items 3 to 8 in the table. If peak values are wanted on the six faces, the peak tick data is already in `o.peakPower` and `o.peakTorque`.
- `drawChassis()` and its comments can be deleted in a separate cleanup.
- A hold on the shared rows also steadies Twin Pro, Race Pro, Vector and Halo, which DEV03 left unheld. That is deliberate and consistent.

## Results on the final tree (`38d0dab` plus this report)
- `python tools/validate.py` passes end to end ("Offline build passed"), with no traceback or failed assertion in the log. That covers 30 Python tests (28 plus the two added here), 48 JavaScript test files (47 plus `test_dashboard_qa.js`), the layout, cluster, emulator and offline-preview renders, and the historical-settings upgrade rehearsal.
- The same command also passed on `f12edf4` before any change, so the baseline and the fixed tree agree.
- The SDK-linked package build was not run. It remains a separate validation.

## Not done and why
- No head-unit, ID7/ID8 hardware or vehicle evidence. Vehicle qualification needs separate owner authorization.
- No publication, no remote fetch and no change to any customer channel.
- The release tooling still requires the real `origin/release/0.5.1-candidate` ref to equal `a768824`. That was read in the local clone (it matches), and the remote was not contacted.
