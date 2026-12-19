# HEZIFIED 0.5.1-DEV03

Review-only source. No customer release, installation or vehicle qualification. Keep the existing customer subscriptions unchanged.

**Safety hold for DEV02 testers.** Suspend vehicle testing of 0.5.0-DEV02. Its Clear All action lacks a motion interlock. Do not use it. Preserve the original installation, settings and test records. DEV03 requires its own review and separate owner authorization before supervised use.

## Changes verified offline

- The real fault page and guarded scanner require fresh, valid vehicle speed and RPM readings of exactly zero. Movement, missing updates, invalid data, interrupted freshness, Stop All and activity changes cancel confirmation or pending work. A command already handed to the transport cannot be recalled. The scanner rechecks before each subsequent request and disables transport-internal retries during the operation. The original write allowlist and diagnostic gate are unchanged. The validator pins the stronger scanner separately. Tests use a synthetic transport only.
- A missing file on first install still uses normal defaults. An unreadable existing file, malformed JSON or damaged UTF-8 instead leaves HEZIFIED inactive with changes locked. Retain the original and contact support before reinstalling or resetting. Up to three exclusive damaged-file copies are tried, with verification by byte comparison. On a write failure the loader cleans up only the new slot it opened. The screen distinguishes an unconfirmed copy. Restoring valid settings and reloading does not restore optional grants.
- A 45-second handshake timeout or an uncaught frame failure gets at most three automatic retries after 5, 15 and 30 seconds. Thirty seconds of acknowledged output resets the short backoff. Frame and handshake retries share a six-attempt rolling hour limit. Each affected layer target has a separate six-attempt rolling limit. When a further retry is refused, that output stays withdrawn until a guarded manual retry. A pause, reconnect or healthy interval cannot erase the hourly history. Local widget, HUD and strip stalls allow two retries spaced 15 seconds apart, replenished independently after healthy acknowledgements. A live renderer retains ownership evidence across frame recovery. The seasonal overlay timer also stops during backoff. Protocol mismatch and quarantine stay latched. Factory and peer priority, target refusal and missing panel data continue to gate output.
- The protocol 1 renderer at 2960c14 reports shared upload capacity in KiB/s. Its fps_cap holds video producers. HEZIFIED submits images, so video-only hints do not slow the 10 Hz instrument tick or override upload pacing. Only an explicit zero cap and zero maximum with the governor’s no-limit reason clear an existing limit. Malformed hints leave it intact. A healthy 10 Hz panel usually operates below native video limits. Pacing applies to subsequent three-section revisions, with a maximum 500 ms budget delay. The three initial bitmaps still arrive one per tick. The renderer enforces shared bandwidth. This application cannot guarantee a hard global cap. Ownership and required signal checks run before pacing.
- The field pressure reference and pending Sensors actions are invalidated across activity changes. The historic ID7 exception remains unattributed.

## Independent QA follow-up

- The production transport test exercises the guarded send path with synthetic replies. All callers await it inside error handling. The existing synchronous guard rejection remains covered alongside rejected promises. A loss of motion evidence stops further requests, even if an extended session was entered. No extra command is sent to close it. Its timeout and the availability of RPM with the engine off require separate evidence.
- After clearing, the rescan remains single-shot. On a busy failure the previous list is labeled PREVIOUS SCAN. A failed scan cannot establish that faults are gone. No live clearing is part of the qualification plan.
- A byte-order mark is treated as damaged input. The application writes UTF-8 without a mark. Recovery keeps the source unchanged.
- The current build label, production startup guidance, pinned motion guard and noreply release identity were verified against the integrated source. The diagnostic transport, original write allowlist and settings schema remain unchanged.
- The [renderer protocol](https://github.com/robertnisipeanu/idrive-apps/blob/2960c1476a862df116564d060703eeade3504cb5/native/cluster-render/PROTOCOL.md) distinguishes videos from image updates. The shared governor remains authoritative. An actual display rate cannot be inferred from offline submission counts.

## Measurements and alert settings

New installs use Fahrenheit, mph, psi, lb-ft, mechanical HP, miles, US gallons, US MPG and gasoline-equivalent AFR. Existing explicit units, per-gauge overrides and driver profiles remain selectable. Quick settings → Measurements changes display preferences while parked. The Metric preset and the separate raw Lambda option remain available.

Appearance cards and picker rows both convert the stored choice for display. Coolant 110 °C displays as 230 °F and gearbox 115 °C as 239 °F. Choosing a row writes its original key, never a rounded reverse conversion. Intake and oil follow the same rule. Temperature differences use only the scale factor. Raw alert comparisons, independent factory-related warnings, stored graph samples, diagnostic data, CSV and saved profiles keep their original units. The boost-light setting retains its gauge percentage and derives its pressure hint from the selected dial. Pull report flags, headlamp temperature messages and front axle torque follow display units.

## ID8 first image and recovery reports

Four 2024 ID8 screens from 0.4.2-R02 showed five idle, free targets, both widget and HUD failed, last rejection “layer stalled”, six allocations, six releases, four layer retries and no manual retries or reconnects. Quick Report showed 24,940 frames, five warnings, slowFrame, P95 33 ms and maximum 1,511 ms. These are separate snapshots. The timing sample cannot establish why the layers stalled.

The Protocol 1 image client sends layer creation separately from pixels. A successful local queue operation can precede socket drain. The reference compositor can report stalled until content exists. R02 and the earlier DEV03 code immediately dropped the reference, which can discard the pending pixels. A connected service and an idle target provide no proof of delivery. The installed service version and actual event order are unknown.

The offline replay delays socket drain. A new ID8 widget or HUD has a single three-second window from allocation for initial stalled status to clear. Duplicate events cannot extend it. No extra upload, ownership request or display claim is issued to clear the stall. Refusals, priority changes, Stop All and loss after acknowledgement still withdraw immediately. A persistent stall follows bounded cleanup and retry. Quick Report separates manual attempts, layer retries and actual reconnects. Contradictory old snapshots are interpreted without rewriting them.

While parked under separate approval, compare initial stall, target and layer acknowledgements, actual visibility and factory handback. Acknowledgements alone do not prove projection. Keep the renderer and other clients in place.

## Panel regression

The same 50 synthetic steps at 100 ms intervals varied speed, RPM, boost and throttle. We measured submitted pixels plus 19 framing bytes and eight bytes per rectangle. The initial three bitmaps used 3,110,457 bytes in both implementations. TWIN PRO went from 2,471,316 to 1,400,020 bytes/s. RACE PRO went from 1,627,590 to 1,083,398 bytes/s. The native client reconstructed identical RGBA sequences for each workload. These figures exclude service-side scheduling and physical display behavior.

## Candidate checks and remaining evidence

Use the release checklist and the external validation record keyed to the exact commit. A local Store rehearsal must cover the frozen DEV02 schema, all historical manifests, direct inputgate versions, synthetic subsequent update, protected settings, source archive, tests and recovery. Preserve the public DEV02 ref separately from the five customer destinations. Do not promote a development label.

Before supervised qualification, review the exact tree and obtain separate owner authorization. Verify the actual unit and dependencies, one tile after both upgrades, settings and profiles, real signal availability, disarmed controls, sleep, factory warning priority and handback on both ID7 and ID8. Keep fault clearing and all other vehicle writes outside that plan. Offline emulation cannot establish any hardware result. The earlier four-hour workload covers the DEV02 runtime only.
