# HEZIFIED 0.4.2 · tester guide

**Testing only.** Leave your Store source alone until the owner confirms the supervised build. The permanent customer source remains **NohesiJake/HEZIFIED → stable** after approval.

## Send a report with your phone

Park first. Do not change optional controls or dismiss BMW warnings for a test.

1. Open Settings → About HEZIFIED. Look for **0.4.2-R02**. If you see 0.4.1, photograph that screen and mention when you downloaded it. Two older builds share that number. A download alone does not identify the running build.
2. For a missing display, open Settings → Cluster → Diagnostics → **Why no widget?** Photograph that page. Leave the other display apps alone. If BMW has priority, wait.
3. Open Settings → Developer & Support → **Quick Report**. Use the current session. Photograph the report. No QR scan, USB drive or log export is needed.
4. Crop to the app. Exclude names, locations, notifications, identifiers and reflections. Send the two pictures privately to the tester contact with one line giving iDrive version, last action and what appeared. For example, “ID8, selected TWIN PRO, factory gauges stayed visible.”

## First use

Open Quick settings → Getting started. Dashes mean no usable reading. See Signal Health for missing or stale data. Cluster output is optional. Check cluster-render 0.9.11 separately in Store. Software can detect the client and connection but cannot verify the installed service version or what you see.

- **iDrive 7** — Start with the compact map widget. The experimental panel requires valid speed, RPM and selector data. Report whether the original display returns after Restore factory.
- **iDrive 8** — Start with Compact and choose the widget in the BMW cluster widget menu. Report the selected size and whether the widget appears. An unclaimed display is not an ownership grant.
- **Both** — Check existing colors, profile and units before editing. Stop testing if a warning is obscured, the display flickers or the factory display fails to return. Keep the earlier source and settings intact. Do not uninstall to troubleshoot an update.

## Engineering changes and limits

The Store sees numeric 0.4.2 above both 0.4.1 revisions. About, System Health and current software reports use a distinct build label. The new widget explanation reads the existing diagnostic snapshot without requesting a display. The report flags timer excerpts with no approved source frame. The attached timer logger redacts the raw excerpt. Large flat software panels reuse identical pixel blends. The original iDrive 7 exception is still unexplained.

Before customer distribution, qualify migration, visibility, factory priority and restoration on each parked platform. Obtain owner approval for the exact revision. If a distributed build needs correction, recover the known source and prepare a higher numeric version. Keep [the previous candidate record](RELEASE-041.md).
