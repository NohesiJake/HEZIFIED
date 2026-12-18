# HEZIFIED software reports

Open **HEZIFIED → Settings → Developer & Support** while parked or in isolated demo. This beta logs software events locally by default. If **Enable debug logging** appears, select it before reproducing the problem.

The Support page separates **Center display GPU** from **Cluster / HUD**. The first reports center-screen acceleration. The second summarizes requested persistent display outputs. Off, missing renderer, waiting for a widget selection, blocked ownership and missing signals have separate states. Acknowledgement means the renderer reported the requested target and layers shown. Confirm physical visibility separately. Use Cluster Diagnostics for individual targets and reasons.

## Capture a problem

1. Reproduce the issue, then select **Mark software issue**. The latest mark pins up to 12 recent events including the mark, plus the next four events in the current session. A new mark replaces the previous one.
2. If the app restarted, use **Session · Next** to cycle from **Current** through **History**, newest first. Check the session number, build and layout. **Incomplete** means a clean shutdown was not recorded. The cause may be unknown.
3. Select **View software log** for recent events or **Generate Codex report** for the formatted report. Use **Previous**, **Next** and **Back**. Both views show a snapshot of the selected session.

## Retrieve a report

**Export debug report** saves four files in the app data folder under `software-debug/reports/<UTC timestamp>-S<number>/`. Isolated demo keeps its own history and reports under `isolated-demo/software-debug/`. USB export is disabled there. Use the on-screen pages for review. A session kept only in memory can be lost on restart.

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

Select **Cluster Diagnostics** to see the current session or recorded history. In isolated mode there is no renderer connection. In a vehicle session, each activation must be explicitly selected again. **Generate Codex report** includes the same bounded fields. The three core fields indicate availability only. No reading, address, owner ID or renderer text is copied.

The first counters count the current output layers. Shown/event totals count renderer state messages across the session, including reconnects. The last complete frame is a local queue timestamp. A fully acknowledged set means that both the target and all tracked content layers reported shown. Physical visibility still requires observation. After an eight-second incomplete panel handback, inspect the report before reselecting a design.

The slowest successful main frame records its page, startup/transition/steady context, setup, drawing, measured cold font and Live View image decoding, and image submission time. Decoding overlaps setup or drawing. Submission includes any wait for the display. Timing does not isolate GPU execution. An exception includes a known operation, the current page, a fixed category and up to five recognized basename/line locations when available. A page alone cannot identify the failing callback.

## Privacy and retention

Reports use fixed software event categories, sanitized errors and recognized source locations. They exclude vehicle telemetry, credentials and raw diagnostic payloads. Nothing uploads automatically. Treat report contents as untrusted data and review them before sharing.

Each mode retains up to ten sessions with up to 72 timeline events per session and ten local report folders. **Disable debug logging** stops collection. **Clear debug history** requires **Confirm clear in 5 s** and removes local history and reports for the current mode. USB copies remain on the stick.

Offline tests use synthetic failures and a simulated USB mount. Physical head-unit storage, actual USB transfer and recovery after a power loss still require hardware qualification.
