# HEZIFIED software reports

While parked, open **HEZIFIED → Settings → Advanced → Developer & Support**. If Developer & Support is already visible, select it directly. HEZIFIED logs software events locally by default. If **Enable debug logging** appears, select it before reproducing the problem.

The Support page separates **Center display GPU** from **Cluster / HUD**. The first reports center-screen acceleration. The second summarizes requested persistent display outputs. Off, missing renderer, waiting for a widget selection, blocked ownership and missing signals have separate states. Acknowledgement means the renderer reported the requested target and layers shown. Confirm physical visibility separately. Use **Settings → Cluster → Diagnostics** for live targets and reasons.

## Capture a problem

1. Reproduce the issue, then select **Mark software issue**. The latest mark pins up to 12 recent events including the mark, plus the next four events in the current session. A new mark replaces the previous one.
2. If the app restarted, use **Session · Next** to cycle from **Current** through **History**, newest first. Check the session number, build and layout. **Incomplete** means a clean shutdown was not recorded. The cause may be unknown.
3. Select **Quick report** for one photograph. Its QR contains a shorter plain-text summary. It prioritizes build, platform, activity, counts and latest failure. It includes source location and further software state as space allows. The code is generated locally without a URL, server or USB drive.
4. Select **Cluster report** for a short snapshot of the requested target, ownership, HUD, acknowledgement, retries and layer counts. Capture every numbered page. Close and reopen to refresh.
5. Select **Full software report** for the timeline, source locations and performance breakdown. **View software log** shows newest events first. Use **Previous**, **Next** and **Back**. The CRC32 beside each page number covers its rows joined by a newline in UTF-8. Keep the header visible when photographing. Checksums help spot transcription errors and do not authenticate a report.

## Retrieve a report

**Export debug report** saves four files in the app data folder under `software-debug/reports/<UTC timestamp>-S<number>/`. Use the on-screen pages for review. A session kept only in memory can be lost on restart.

**Export to USB** requires a separately authorized stationary vehicle session, a working `mdev-usb` service and a writable USB stick. Select the session, insert the stick and choose **Export to USB**. Wait for **Verified four files in HEZIFIED_DEBUG** before removing the stick. If export fails, check the stick and service status or use the on-screen viewer.

On a computer or USB-capable phone, open `HEZIFIED_DEBUG/<UTC timestamp>-S<number>/` on the stick.

| File | Use |
| --- | --- |
| `HEZIFIED-Debug-Report.txt` | Review and paste into Codex with the steps to reproduce and expected behavior. |
| `HEZIFIED-Debug-Report.json` | Structured session and previous-session details. |
| `HEZIFIED-Software-Events.log` | Chronological event history. |
| `HEZIFIED-Crash-Report.txt` | Error and shutdown evidence. This file exists even when no crash was observed. |

MGU Store phone access offers selected service logs and Store archives. It cannot browse HEZIFIED report folders in the [reviewed Store implementation](https://github.com/robertnisipeanu/mgu-store/blob/9dec538f529984af26528ca26baef6ccb17a4952/native/mgu-updater/go/webserve.go#L672-L714).

## Cluster Diagnostics

Select **Cluster report** for the selected session or **Settings → Cluster → Diagnostics** for current information. **Full software report** includes individual targets, transitions and observed renderer acknowledgements. The three core fields indicate availability only. No reading, address, owner ID or renderer text is copied.

The first counters count the current output layers. Shown/event totals count renderer state messages across the session, including reconnects. The last complete frame is a local queue timestamp. A fully acknowledged set means that both the target and all tracked content layers reported shown. Physical visibility still requires observation. After an eight-second incomplete panel handback, inspect the report before reselecting a design.

The slowest successful main frame records its page, startup/transition/steady context, setup, drawing, measured cold font and Live View image decoding, and image submission time. Decoding overlaps setup or drawing. Submission includes any wait for the display. Timing does not isolate GPU execution. An exception includes a known operation, the current page, a fixed code, an approved function when recognized and up to five application filename, line and column locations. A callback can fail on a different page from the one that started it. Missing source frames remain unknown.

The median, P95 and P99 use nearest ranks over the last 256 completed main frames or fewer if the session just started. Maximum, mean, page and transition totals cover the logged session. Dropped means the app did not finish a render attempt. Physical display losses cannot be measured here. Heap change uses sampled JavaScript heap in whole MiB. Timers and settings listeners cover tracked application callbacks. Local log timing covers checkpoints. Report cost covers earlier full report assembly and excludes USB transfers.

## Offline reproduction

Run these from a desktop checkout against an offline stage. Replay uses virtual navigation timestamps and a separate injected failure. Hardware timing can differ.

~~~sh
node tests/test_debug_replay.js dist/hezified
node tests/test_debug_reports.js dist/hezified
node --expose-gc tools/profile033.js --dir dist/hezified --out profile.json
~~~

Use a fresh Node process per build. The default benchmark drives five rounds of 40 software-display frames, ten layouts, eight other pages and settings. Both versions receive the same empty signal snapshot. The older app retains its original presentation branches. Startup includes desktop harness setup through the first explicit loop. Peak memory is sampled after each operation, with forced garbage collection at the initial and final memory checkpoints when available. Submitted frames are desktop image callbacks.

## Privacy and retention

Reports use fixed software event categories, sanitized errors and recognized source locations. They exclude vehicle telemetry, credentials and raw diagnostic payloads. Nothing uploads automatically. Treat report contents as untrusted data and review them before sharing.

The app retains up to ten sessions with up to 72 timeline events per session and ten local report folders. **Disable debug logging** stops collection. **Clear debug history** requires **Confirm clear in 5 s** and removes local history and reports in the active data directory. USB copies remain on the stick.

Offline tests use synthetic failures and a simulated USB mount. Physical head-unit storage, actual USB transfer and recovery after a power loss still require hardware qualification.
