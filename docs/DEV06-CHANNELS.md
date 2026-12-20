# DEV06 channel policy

This change follows the local performance checkpoint `34355a6`. The version remains 0.5.4-DEV06. The integration branch is for engineering review. Evidence consists of source checks and synthetic head-unit runs. No vehicle or tuning platform has been qualified.

## What is available

The policy retains **38** features. Eligibility depends on the reader, configuration, source and age of each observation.

| Count | Where it appears | Limits |
| ---: | --- | --- |
| 21 | [Powertrain catalog](DEV06-POWERTRAIN.md#using-the-catalog) and new recordings | A qualified sample must be observed first. Input providers, intake sites and pressure sources stay distinct. |
| 9 | Existing instruments and diagnostics | LPFP, engine ethanol, measured manifold absolute pressure, bank 2 short and long trims, misfires, engine torque, selector and drive mode. Existing gauge slots for LPFP, engine ethanol and torque require a recognized observation for a new pick. These fields have no new logging permission. |
| 2 | Live View models | Shaft speed is **CALC**. Wastegate position is **EST**. Both require a running engine and valid model inputs. |
| 6 | Gated or unavailable | Boost deviation requires a verified common pressure site. Oil pressure and knock have no enabled qualification. Battery voltage, port injection duty and cylinder corrections have no qualified source. |

All 215 publisher labels and 25 hardware or transmission capabilities remain in the reference inventory. An inactive association displays **Reference only**. No change identifies a tune, enables a diagnostic address, connects to a controller or grants an output.

## Existing installations

- The original setting keys, old choice values and option order remain readable. The 41 gauge and trace menus only offer eligible choices. New and reset settings use EGS oil or qualified actual pressure in the 13 affected defaults. A saved retired slot asks for a new choice. Pick one explicitly. No old signal is relabeled as a different sensor.
- Loading a group, profile or rollback preserves held IDs. An active recording freezes its available subset. A selection containing only retired or unsupported IDs cannot start a manual or automatic recording. Deselecting the last pick leaves an explicit empty selection. The optional **+ LAMBDA** button never edits an active recording.
- Historical CSV headers and the 41 accepted measurement fields keep their original meanings. For a pedal column without verifiable identity the reviewed report adds `pedal_source=UNKNOWN`. The original CSV is never rewritten. Keep any [pedal identity note](DEV06-POWERTRAIN.md#pedal-and-throttle-plate) beside its CSV. New pull histories preserve old array offsets, leave the retired load pair empty and separate reported-gear bests from historical bests.

## Retired outputs and shared dependencies

The 29 retirements cover visible channels and work used only to produce those channels. Legacy manifest declarations, settings migrations and file parsing remain where required for compatibility.

| Retired outputs | Runtime behavior |
| --- | --- |
| Atmospheric pressure as a reading | The measured reference still converts absolute pressure to gauge pressure, including the absolute rail fallback. A converted sample expires with the earlier of its own TTL and its reference. A later reference cannot revive it. Stop All and inactivity clear reference state. |
| Vehicle transmission oil, alternate gear program and inferred gear | The existing one-byte EGS reader supplies transmission oil. Preserve reported gear, selector and mode. No fallback from a vehicle oil value, inferred ratio or a stationary speed to a reported gear. |
| G forces, brake state, tire pressures, tire temperatures and tire targets | Retire the display, dedicated subscriptions and histories. Preserve speed, motion, RPM, fault-clear and control guards. Stationary-only report and channel actions require continuous fresh evidence of zero speed while active. |
| Selected, Sport, engine and second-bank boost outputs | The source preference still feeds existing warnings, cabin lighting and the two Live estimates. A Sport value can never qualify actual boost. Stop second-bank pressure polling. Keep twin-engine identification and applicable misfire monitoring. |
| Actual and requested air charge, mean knock retard | No dedicated polling from Fuel, Sensors, slow rounds, pull analysis or a dormant profile. Generic knock qualification remains closed. |
| Sport power and torque shares, scaled Sport power and calculated engine power | Keep the common FES provider for torque, private pressure input and independent vehicle functions. No live power conversion. |
| Rear torque split, transfer-case front torque, AWD mode and qualifier | No dedicated live subscription, calculation, cache update or transfer-case fallback. |
| Pressure ratio, calculated MAP, Turbo target gap, intake above ambient and cam indicator | Pressure ratio remains internal to calculated shaft speed. Measured MAP stays separate. Pull intake change over time and independent fault handling remain available. |

## Acquisition and accuracy

- The engine pair still reserves two serialized slots. A failed target can no longer suppress a qualified actual reading on an unshared link. Retry suppression applies independently after three failures, with a 30-second wait. No additional fallback is attempted after a target failure while sharing.
- On an unshared link, a valid F470 or OBD 70 target reply can also carry actual pressure. Only the immediately following matching reader, service, ECU and field can consume it. The two fields retain their own support, range, source and retry checks. A shared reply has one timestamp, expires normally and never establishes a physical comparison site. The private warning input remains separate. No packet is used again after the pair.
- On a dashboard recording, a selected lambda refresh can arrive too early when pressure uses one reply. If that happens, recheck the same skipped slot once after the remaining reads. The selection, minimum sample age, maximum one lambda request, expiry and session checks still apply. A display-only request cannot claim this recheck.
- Both pressures require measured atmosphere, valid field support, a qualified provider and their own original timestamps. A comparison or target overlay also requires a known common location and at most 500 ms of skew in both timestamps and ages. No current vehicle reader establishes that location.
- Turbo omits the fuel rail reads unless another consumer needs them. Port, visible external fields, recording and pull demands remain distinct. A visible widget or HUD can reuse a current reading. Independent display rounds retain the existing timer, three-slot budget and fourth-round EGS reservation. Unused slots serve due slow checks. Sharing, parking, Stop All and session boundaries still apply.
- An open Datalogger without an active file can share its preview slots with an acknowledged display. On a crowded preview, reserve one lambda read every other round and rotate the remaining fields. Only an active display can request that work. No temporary pick enters the settings or the CSV. Starting a recording restores the recording schedule. The Fuel page also keeps the pressure input for active warnings and lighting on the unshared link.
- A saved but unobserved field stays held. Leave the logger preview open for the first observations. Eligible saved intake, timing, rail, lambda and engine pressure readers share that rotation. A full preview yields a slot for the initial EGS oil check on its existing fourth turn. A hidden reader, excluded family, busy or shared link cannot start the new preview work. An EGS-only preview rechecks the visible selection and link before the read and when the reply arrives. Link sharing, withdrawal or a parked or off indication stops this preview. An active recording retains its own selection and existing diagnostic limits. If a file starts while some choices are still held, only the available subset enters that file. The remaining choices stay saved for a later recording. No placeholder column or guessed value is inserted.
- [Recording-first acquisition](DEV06.md#recording-first-scheduling) keeps the dashboard order. Outside the dashboard, an eligible partial rotation staggers a selected lambda sample away from its next spare opportunity. A display-only request can lose its slot under saturation. Missing numbers stay blank. A private engine pressure input for alerts can still cost response time when Sport pressure is unavailable.

## Offline verification

Build the local preview using `python3 kit/tools/build.py --preview-only hezified`. Run the Node fixtures in `tests/test_channel_policy.js`, `tests/test_channel_inputs.js`, `tests/test_channel_demand.js`, `tests/test_recording_schedule.js`, `tests/test_displays.js`, `tests/test_data_integrity.js`, `tests/test_powertrain.js` and `tests/test_migration.js` against `dist/hezified`. Run `python3 tools/validate.py --full-gallery` with the frozen upgrade definitions. Keep timing data, captures and recovery archives outside this repository.

The PC simulator also tests shutdown before the app loop starts. Automatic renderer discovery must cancel its pending check, including after repeated shutdown and later settings changes. The head unit retains its existing exit and display restoration sequence.

A settings rehearsal can use an isolated copy of a pre-cleanup presentation with retired choices in each of the 41 gauge and trace positions. Verify profile import, restore, reload, the previous reader and forward migration again. Preserve the old selectors in storage, refuse empty captures and compare historical CSV bytes before and after the round trip. This checks local file compatibility only.

## Parked checks

These require separate authorization and a supervised, stationary vehicle. Do not use simultaneous diagnostic clients or provoke warnings.

1. On each head unit, check the single app identity, stored choices, rollback and disarmed restart. Review any held slots and make an explicit new selection. Check mobile report drafts and cancellation with the relay disabled.
2. Check all layouts, both Live tabs, the five Sensors pages, Fuel, Thermals, channel pages and Datalogger. Compare source, units and age of each available field to an independently verified reference. Confirm EGS provenance and verify reported selectors with the vehicle secured.
3. Check pedal, throttle plate, pressure reference and sites, EGS, engine ethanol and both fuel rails. Independently confirm the supported-field definitions. Keep comparison and unsupported hardware fields unavailable without evidence.
4. Compare selected and omitted lambda during short recordings, including page changes, cluster menu, parked HUD and late grants. Check independent acquisitions, blanks, pauses and recovery. Review CSV columns, marks, pedal identity, historical preview and saved groups.
5. Verify factory warning and navigation priority, popup withdrawal, restoration after interruption, Stop All, restart consent and final release. Compare frame timing and resource use on the actual hardware. No pull, driving test or ECU operation is authorized here.
