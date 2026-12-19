# HEZIFIED compatibility · 0.5.2-DEV04

Vehicle-qualified configurations **0**. Verify the actual head unit, software level, market, rendering targets, cluster layout, HUD and installed dependencies individually. Year and chassis alone are insufficient.

Environment | Main display | Cluster and HUD | Evidence
---|---|---|---
iDrive 7 MGU | Declared | Panel, map and variant-dependent HUD | Synthetic bitmap and mocked lifecycle
iDrive 8 MGU | Declared | Bounded widgets, popups, guide, map and HUD | Synthetic views and mocked ownership
iDrive 8.5 | Unconfirmed | Unconfirmed | Separate renderer and software qualification required
F-series iDrive 6 NBT EVO | Unsupported | Unsupported | Separate platform

All twelve layouts were rendered on the desktop. ID7 uses three composited panels for 1920 × 720. ID8 uses bounded widgets at 600 × 470, 780 × 480 and 840 × 480, plus an experimental 1140 × 480 Panorama. The 352 × 203 HUD simulation does not establish physical fit. Factory warnings, masking and release of display ownership require separate checks.

Both B58 and S58 [qualification lists](docs/DME-CHANNELS.md) are empty. Unqualified software leaves oil pressure and both knock fields unavailable. The default diagnostic schedule cannot support the proposed data set. Exact lengths for several [legacy replies](docs/REPLY-FORMATS.md) remain unverified on hardware.

Potential stationary candidate | Required evidence | Status
---|---|---
2023 G80 M3 | Actual HU and software, M cluster geometry, S58 signal availability, HUD | Pending
2024 G87 M2 | Actual HU, cluster profile, gearbox and HUD | Pending
2024 G20 M340i | Actual HU, B58 engine data, display profile and HUD | Pending
2023 G01 X3 30i | Actual HU, engine-specific telemetry and supported targets | Pending

Use the matching MGU Store environment, mgu-inputgate 1.1.0 as declared and a legitimate compatible stock donor on the head unit for Store source builds. The optional desktop SDK-linked package has a separate local SDK prerequisite. Cluster-render is optional for additional displays. The optional hezified-cluster-bg component is experimental and ID8 only. Physical USB, tuning integrations, steering controls, all diagnostic behavior, warning priority, display restoration and sleep require separate verification. No installation or vehicle test was performed.
