# Changelog

## 0.5.4-DEV06 local engineering preview

- Prioritized selected log columns. Shared a fresh lambda sample with visible readouts, offered an explicit pre-recording pick and added a paused indication for saturated recordings.
- Blocked throttle plate input from pull detection, automatic recording and lift confirmation. Identified the pedal provider in new logs and separated input histories.
- Identified the dashboard pressure fallback in Sensors. Kept the barometer estimate and unverified sensor locations separate from qualified gauge comparisons.
- Reduced first-use image processing for Live View and Exhaust. Added checks for popup stalls, parked HUD grants, factory withdrawal and display recovery.

- Kept normalized and absolute pedal samples separate during recording. Applied per-field support checks to the existing fallback decoders.
- Shared one mixture refresh across the dashboard and cluster during recording. Clarified gasoline-equivalent AFR, tentative reference labels, pressure references and unavailable readers.

- Integrated the platform pages with separate reference and vehicle labels. Withheld generic boost and throttle-angle associations and honored the volume and airflow units on gauges.
- Used spare serialized reads for visible AFR on Sensors and during logging. Kept the three-second expiry and the recording selection.
- Separated engine pressure providers and suppressed unverified comparisons, including in historical analysis. Removed relative rail pressure from low-side selection and restricted gearbox diagnostics to the existing qualified path.
- Distinguished generic engine ethanol refusals, absent replies, malformed data and unconfirmed zero. Separated missing readers from disabled qualification.

- Added 23 source-qualified powertrain measurements with category filters, six-gauge pages, shared logger choices, held preferences and frozen CSV columns. Air mass, bank 1 trims and commanded mixture can refresh outside Sensors.
- Kept requested and measured boost separate. Marked calculated MAP, separated pressure and temperature sources and clarified unavailable engine ethanol. Unqualified oil pressure, knock and external controller bindings remain disabled.
- Refreshed displayed cluster mixture after center-page changes and preserved the popup retry budget during menu ownership. Separated renderer status and current versus historical settings corrections.
- Added parked GitHub drafts, filtered diagnostic and recording previews, local copies, optional relay receipts and cancellation handling. Uploads remain disabled.
- Raised the numeric version above the four prior testing builds. Included DEV05 in the frozen reference, migration and recovery checks.

See [engineering evidence](docs/DEV06.md), [coverage](docs/DEV06-POWERTRAIN.md), [support privacy](docs/DEV06-SUPPORT.md) and [qualification](BETA_TEST_PLAN.md).

## 0.5.3-DEV05 · local preview

- Improved Quick settings, Advanced navigation, history, storage recovery and parked editing guidance.
- Fixed stale paused traces, missing status on two faces, contrast and deterministic Cluster sorting.
- Report delayed renderer writes, cancel late cabin discovery, filter identifying startup text and optimize desktop canvas drawing.
- Freeze distributed 0.5.2-DEV04, test direct migration and update the offline simulator and gallery.

See [engineering notes](docs/DEV05.md) and the [stationary checklist](BETA_TEST_PLAN.md). No general release or installation is authorized.

## 0.5.2-DEV04 · published for supervised testing

- Share telemetry across twelve full dashboards, restore six numeric peak displays, enlarge Pro readouts and use consistent physical thermal bars. Retain live warning updates alongside 200 ms numerical smoothing.
- Replace acceleration selectors with transmission temperature while preserving existing saved values, log columns and xDrive. Retain passive tyre details in Sensors.
- Keep B58 and S58 oil pressure, knock status and mean retard off pending separate qualification. Enforce fresh samples, scheduler capacity, validated reply formats and existing transport limits.
- Remove the unused identity request, filter identifying error text, release settings observers and explain locked settings and unavailable readings.
- Add the offline flag sequence, linked phone gallery, simulator fixtures, release and recovery checks. See [scope and evidence](docs/DEV04-INTEGRATION.md).

## 0.5.1-DEV03 review candidate

- Cancel fault clearing when signals expire, motion starts or activity changes. Mark retained results after a failed rescan. Invalidate stale pressure references and queued Sensors actions.
- Keep unreadable settings inactive and locked. Preserve original bytes and retry partial backup writes on restart.
- Pace ID7 image uploads against shared bandwidth. Recover from late renderers and transient faults with short backoff and an hourly limit.
- Preserve all 261 DEV02 settings definitions, twelve layouts, six profiles, USA defaults, selectable Lambda and gasoline-equivalent AFR. Refresh migration, Store and recovery checks.

## 0.5.0-DEV02 supervised build, on hold

Distributed for supervised testing only. Suspend vehicle testing due to the missing Clear All motion interlock. Keep the testing ref frozen.

## Earlier testing records

See [R02](docs/RELEASE-042.md), [0.4.1](docs/RELEASE-041.md) and [0.4.0](docs/RELEASE-040.md). Older entries below are historical.

## 0.3.3-beta

Correct ID7 slot interpretation, require independent target and layer acknowledgements, clear layout caches on design changes and reserve the center display navigation inset. Add Cluster Diagnostics, privacy-safe timer error categories and main-frame timing. Keep the existing Store identity and settings.

## 0.3.2-beta

Added RACE PRO and TWIN PRO, eight themes including Phantom Blue and Motorsport Yellow, independent appearance controls, side telemetry selection, adjustable visual scales and simulator reference, shift and high-boost presets. The existing app identity and diagnostic safeguards are preserved. Build 0.3.2-beta.2 adds local software history, marked incidents, paginated reports, manual export and simulator RGB controls.

## 0.3.1-beta

See [release notes](RELEASE_NOTES.md). Isolated startup, desktop simulator, per-session control activation, startup sweep, local feedback, endurance and Store regression.

## HEZIFIED 0.3.0-beta

Private offline candidate for review. Numeric Store version 0.3.0. SDK compilation, installation and every vehicle interaction remain pending.

### Changes

- Eight dynamic dashboards and layout-aware ID7 panels, bounded ID8 widgets and HUD compositions. PHANTOM emphasizes speed and gear, APEX a central tach, VELOCITY a wide bar, STEALTH a sparse dark face and CIRCUIT a dense instrument bank. DRAG adds paired rev ladders, TWIN paired sweep gauges and TRACE a rolling plot. DRAG is a display layout without validated launch times.
- Added two fixed gauge slots and accent selection per layout, day/night contrast, a stationary or demo startup light sweep and configurable temperature alerts. The graph samples at most eight times per second with discontinuity handling. Shift indicators and existing display profiles remain available. Editing uses predefined positions.
- Use Settings or the rail-free logo shortcut. Try a dashboard before saving it. Cancel leaves the stored choice unchanged. New in-app fields stay out of the generic HMI string table. Retained the 119 previous setting keys, IDs and defaults. Existing configuration remains in the hezified namespace. Verify preferences and keep backups before any future upgrade.
- Budgeted target pressure and fuel reads inside existing scheduling limits. Guarded ethanol source changes, invalid or stale peaks, empty channels, incomplete pull reports and best-run replacement. Optional log metadata describes quality and ethanol provenance. Exclusive CSV creation prevents same-second overwrites.
- Refined warning and shift precedence, wide and missing-value layouts, simulated fixtures, sensor labels, recording indicators and legacy bitmap spacing. Competing display targets, missing panel inputs and Stop all release dependent outputs. Reconnect, interrupted reporting and stale timing have regression tests.
- Added a self-contained review gallery, direct comparison to the five prior layouts, scenario matrix, per-file visual comparison, instrumentation tests, benchmarks and generated settings and channel references.

See TEST_RESULTS.md, FEATURE_PARITY.md, BETA_TEST_PLAN.md and docs/CLUSTER_CAPABILITIES.md. The SDK and proprietary vehicle data are excluded.

## 0.2.0-beta — development candidate

- Integrated upstream 1.1.6 steady digits and manual upshift assessment, 1.1.7 instant page changes and honest port status, and 1.1.8 LPFP/engine-reported ethanol definitions.
- Added per-reading freshness and provenance, data-coverage-aware Pull Coach and Tune Analyser, compatibility with earlier logs, and independent pending pull popup delivery.
- Improved Phantom Blue dashboards, ID7/ID8 widgets and HUD plus presentation profiles, gauge choices and shift-light styles.
- Added a sensor availability page, offline log comparison, custom timing intervals and native-render replay.
- Extended the frozen parity contracts, mock-safety checks, negative tests and deterministic galleries. The private historical branch is preserved.

## 0.1.0-beta — release candidate for 2026-12-18

- Created independent HEZIFIED app identity, icon and Phantom Blue visual system.
- Added PHANTOM, APEX, VELOCITY, STEALTH and CIRCUIT layouts with persisted selection in Quick settings.
- Added layout-aware ID7 panel, ID8 widget and HUD styling, retaining the original design choices and independent optional ID8 background tool.
- Preserved the Queensland Motorsport 1.1.5 setting, signal, scaling, navigation and logger contracts. Updated USB export location and optional counter identity.
- Retained original diagnostic safeguards and disarmed controls. Adopted conservative default visibility and disabled installation-count reporting until configured.
- Added deterministic dashboard comparisons, cluster/HUD preview renders, settings persistence checks, mock diagnostic guard checks, original sleep-guard tests and GitHub CI validation.
- Repository-tree Store source prepared. Vehicle qualification and SDK-linked installable-package validation remain open.
