# HEZIFIED v0.3.3-beta.3 changelog

Changes from `0.3.3-beta.2` at `2486b32` on `development/v0.3.3`. The Store version remains `0.3.3`. Check the full build revision in the software report.

## Startup and data

- The installed app opens the saved dashboard and uses vehicle sources only. Desktop fixtures remain available separately. The optional startup sweep is decorative.
- **Settings → System → HEZIFIED active** pauses or resumes this app. Pausing drops optional subscriptions, stops recording and releases this client's display resources. It leaves shared Stop All alone. Optional feature grants reset on pause and launch.
- Status distinguishes initialization, waiting, partial availability, live data, disconnection, reconnection and inactivity. Failed subscription setup uses bounded delays. A callback from a retired subscription cannot refresh a new session's readings.

## Cluster and HUD

- **Settings → Cluster → Diagnostics** separates renderer connection, target offers, ownership, signal requirements, layer creation, submission and renderer acknowledgement. **Restore factory display** turns off HEZIFIED output requests. The driver still needs to verify actual restoration.
- **iDrive 7** checks the full panel's dimensions, current speed, RPM, gear and layer set. It releases incomplete output. A separately enabled map widget can use a supported map surface when eligible.
- **iDrive 8** hides the ID7 panel choice while retaining its saved value. Menu selection and automatic popup requests use distinct paths. A pending welcome can no longer hide the widget indefinitely when no popup layer exists.
- Unknown ownership blocks drawing. HEZIFIED respects reported factory priority, competing clients and fresh peer HUD claims. It discards stale layer references after a disconnect and limits recovery attempts.

## Diagnostics and desktop review

- **System Health**, **Signal Health** and **Help** provide software status, per-signal availability, freshness, configured polling and troubleshooting.
- **Developer & Support** adds a quick photo report with local QR, cluster summary and full software report. Numbered pages include checksums. Error records retain recognized software locations while excluding raw payloads. USB export checks for an active production session.
- The Windows simulator adds X3 and G80 M3 presets, renderer events, widget selection, priority, peer, HUD, failure and recovery scenarios. It uses synthetic data.
- New offline coverage includes delayed errors, two-client coordination, repeated pause and resume, renderer interruptions, phone reports and desktop profiling.

## Continuity

All ten dashboard choices remain available. The original holder-token fix predates this revision. Beta.3 tests its behavior and addresses a separate opacity defect. The beta.2 readout corrections for Turbo, engine-off comparisons, units, Sensors refresh and supported ethanol sources carry forward.

No new diagnostic probe, forced display takeover or automatic public reporting was added. The original delayed exception and physical display outcomes remain open. See `docs/KNOWN-033.md` and `docs/HARDWARE-033.md` in the source archive.
