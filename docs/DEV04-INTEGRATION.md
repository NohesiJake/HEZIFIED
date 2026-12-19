# HEZIFIED 0.5.2-DEV04 · Integration record

**Offline engineering only.** The Store orders the application as 0.5.2. The support label is 0.5.2-DEV04. This tree is outside customer distribution, including the two frozen supervised builds. It grants no installation, vehicle, diagnostic or publication authority.

The integration joins the engine channel work at `ca656a16f59ec6ee3cccd0ab283551bbe8b1235c` and the reviewed dashboard work at `7d4aa93994ee46a6ab74bc57d45a04c4bf8251b7`. Their common base is `f12edf46fdaa5cd9f0e260707394eec3bbc42525`. The [original review](QA-REVIEW-DEV04.md) and its sheets describe that earlier work. The new revision has separate validation, timing and recovery evidence. DEV02 endurance results establish nothing about DEV04.

## What changed in the application

- Every [center dashboard](DASHBOARD-TELEMETRY.md) keeps the full engine set. Larger TWIN PRO and RACE PRO readouts retain the selected dial ranges. PHANTOM, APEX, STEALTH, DRAG, TWIN and TRACE again show numerical power and torque peaks when usable. Peak markers remain.
- Bars use native readings. The fixed temperature limits for oil, coolant, intake and transmission are 160, 140, 100 and 150 °C. Customer range overrides and early alerts remain independent. ETHANOL is engine-reported. An external sensor has its own source.
- The 200 ms digit hold covers continuous values. It never holds KNOCK, a misfire count, a warning change, a missing reading or a newly available signal. Bars, markers and warning colors move immediately. Unit, layout and profile changes invalidate prior text.
- The retired chassis page has no callers. The tyre detail card remains accessible from pressure rows in Sensors with tyre information shown. It adds no requests. Existing logs, xDrive, internal acceleration signals and saved settings remain compatible.
- Profile, unit and designer screens distinguish parked-edit restrictions, temporary settings and unreadable saved data. Health reports the storage problem. Shutdown releases the app, display and engine observers without removing another consumer's listeners.
- The shared diagnostic reader validates complete records before extracting fields. The known percent conversion endpoint for four throttle definitions is 100 at byte 255. Unknown record suffixes, malformed records and mismatches fail closed. The engine identity query no longer requests a VIN. Status output contains only five approved booleans.
- Store validation includes ES2017 parsing and local import resolution. The rehearsal retains the stronger history and version checks. Existing identity, dependencies, data paths and licensing stay in force.

## Independent DME findings

| ID | Resolution and evidence | Remaining limit |
|---|---|---|
| F-01 | Corrected. [Smoothing enabled](../tests/test_dashboard_transitions.js) on all 24 placements, including CLR → SET at 50 ms and CLR at 100 ms. | Samples between renderer frames can still be missed. |
| F-02 | Capacity failure reproduced with the production scheduler. [Admission tests](../tests/test_dme_schedule.js) cover 686 configurations, 44 admitted and 642 denied. Fixed phase assignments preserve existing priority and reserve the EGS fallback. | No default capacity for reliable acquisition. All three optional groups cannot fit within the one-second lifetime. No increased limits, retries or lifetime. |
| F-03 | [Record-specific validation](REPLY-FORMATS.md) and [malformed-input tests](../tests/test_reply_formats.js) protect existing fixed, compound, monitor and bitmap formats. | Confirm complete legacy records for 580B, 480C, 6000 and DA12 and all proposed channels separately. Synthetic widths cannot establish vehicle compatibility. |
| F-04 | Signal Health distinguishes unqualified software and capacity. Help explains paired oil pressure, condition flags and the signed mean. | Unsupported fields stay unavailable. |
| F-05 | SET is informational in light blue. No severity score. Zero KR AVG cannot exclude an individual cylinder correction. | Sign, latching and the meaning of zero need independent evidence for each software variant. |
| F-06 | Genuine measured zero survives. Negative gauge pressure and invalid or expired pairs produce dashes. | No manufacturer warning curve is established. No invented low-pressure alert. Follow factory warnings. |
| F-07 | [Seven synthetic states](../tests/test_dme_gallery.js), plus 72 timed frames across 12 designs and two platforms. | These fixtures exercise presentation only. |
| F-08 | AFR and Lambda use distinct smoothing contexts even with an empty unit suffix. | AFR is gasoline-equivalent throughout. |
| F-09 | An ambiguous flag zero clears the display without starting a transport backoff. | CLR requires explicit evidence for that variant. A failed request retains its cooldown. |
| F-10 | [Privacy regression](../tests/test_identity_privacy.js) checks the original logging point, file and SDK logs, encoded identity replies, errors, safe boot, support and old QR paths. | Only fabricated markers were used. Historical user files were untouched. |
| F-11 | Explicit family, controller, software, calibration, stock tune and uniqueness gates. Changed identities and observed holds invalidate the previous profile. | The present identity source cannot attest the complete match or detect every in-session software change. Both approval lists stay empty. |

## Qualification boundary

The [DME evidence matrix](DME-CHANNELS.md) separates reference decoding from software-specific assumptions. Qualify each B58 and S58 variant independently. Require documented identity and calibration evidence, source semantics, complete record boundaries, comparison readings, rejection and freshness tests, measured scheduler occupancy and verified reacquisition after interruption. Never provoke knock. A successful decode, a family name or an available renderer does not establish support.

Keep diagnostics disarmed. A link, frame submission or layer acknowledgement alone cannot prove visible output. Physical readability, factory priority, masking, restoration, sleep, resource impact, donor compatibility and in-place Store updates require separate approval and evidence on each platform. See the [parked checklist](../BETA_TEST_PLAN.md).

## Reproduce offline

Run `python3 tools/validate.py --full-gallery`, `python3 tools/privacy_check.py`, `python3 tools/check_store_source.py` and `python3 tools/review.py preview/phone --linked` in a clean tree with the existing host tools. The Store test uses a temporary synthetic placeholder. It leaves no installable package. Open `preview/phone/index.html` alongside its assets. The optional Chrome check is `node tools/test_review_gallery.js CHROME_PATH preview/phone/index.html preview/phone-check`.

For this candidate, use the short offline test only. Use a dedicated clean Git archive with its verified full SHA in an adjacent file named after the extraction directory with a `.sha` suffix. From that tree, build the preview and run `node --expose-gc tools/dev04_endurance.js dist/hezified ID7 NEW_DIRECTORY --short` and an independent ID8 process with its own new directory. Leave the staged files untouched through shutdown.

The short check covers nine minutes, 24 checkpoints and four timed fault trials per platform. The app runs against an isolated in-memory service, including late subscription callbacks and one-second signal expiry. The normal reconnect worker verifies ownership and release. A separate worker measures real elapsed deadlines on a mock renderer. Physical visibility, network behavior and real renderer latency remain unverified. The projected canvas includes text checks and software composition.

Frame intervals include checkpoint work. Steady intervals exclude the adjacent navigation and checkpoint gaps. Post-GC samples from this check cannot establish long-run memory stabilization. Extended endurance remains unverified. Earlier interrupted samples and smoke tests are separate evidence.

### Privacy regression

Compare the entire output to the omission sentinel for sensitive fixtures. Searching for the original token can miss hexadecimal bytes with individual prefixes and decimal bytes separated by spaces. The checks cover these and grouped text before SDK delivery, crash persistence and QR truncation. Ambiguous 17-digit tokens remain suppressed. No filter can guarantee removal of arbitrary encodings. The application avoids requesting the vehicle identifier and logs only the five DME status flags.
