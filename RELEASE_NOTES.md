# HEZIFIED 0.3.0-beta

Private offline candidate for review. Numeric Store version 0.3.0. SDK compilation, installation and every vehicle interaction remain pending.

## Changes

- Eight dynamic dashboards and layout-aware ID7 panels, bounded ID8 widgets and HUD compositions. PHANTOM emphasizes speed and gear, APEX a central tach, VELOCITY a wide bar, STEALTH a sparse dark face and CIRCUIT a dense instrument bank. DRAG adds paired rev ladders, TWIN paired sweep gauges and TRACE a rolling plot. DRAG is a display layout without validated launch times.
- Added two fixed gauge slots and accent selection per layout, day/night contrast, a stationary or demo startup light sweep and configurable temperature alerts. The graph samples at most eight times per second with discontinuity handling. Shift indicators and existing display profiles remain available. Editing uses predefined positions.
- Use Settings or the rail-free logo shortcut. Try a dashboard before saving it. Cancel leaves the stored choice unchanged. New in-app fields stay out of the generic HMI string table. Retained the 119 previous setting keys, IDs and defaults. Existing configuration remains in the hezified namespace. Verify preferences and keep backups before any future upgrade.
- Budgeted target pressure and fuel reads inside existing scheduling limits. Guarded ethanol source changes, invalid or stale peaks, empty channels, incomplete pull reports and best-run replacement. Optional log metadata describes quality and ethanol provenance. Exclusive CSV creation prevents same-second overwrites.
- Refined warning and shift precedence, wide and missing-value layouts, simulated fixtures, sensor labels, recording indicators and legacy bitmap spacing. Competing display targets, missing panel inputs and Stop all release dependent outputs. Reconnect, interrupted reporting and stale timing have regression tests.
- Added a self-contained review gallery, direct comparison to the five prior layouts, scenario matrix, per-file visual comparison, instrumentation tests, benchmarks and generated settings and channel references.

See TEST_RESULTS.md, FEATURE_PARITY.md, BETA_TEST_PLAN.md and docs/CLUSTER_CAPABILITIES.md. The SDK and proprietary vehicle data are excluded.
