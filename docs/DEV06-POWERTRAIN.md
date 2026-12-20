# Powertrain selection and evidence

## Pedal and throttle plate

The normalized vehicle signal, the engine's absolute position and the throttle plate are separate observations. Compact readouts say PEDAL, ABS PED or PLATE. INPUT means no identified provider. No rest offset or full-travel scaling is inferred. Only fresh driver pedal input qualifies for a pull, an automatic recording or lift confirmation. A valid lift still allows the normal recording tail. A timing gap on an otherwise valid, unchanged pedal provider may keep the file open for less than two seconds from acquisition. Expired samples stay blank and cannot renew the trigger, qualify a guard or sustain a pull. Disabled auto, malformed data, lost identity, plate-only input or a different provider ends automatic capture immediately. The historical sport-power guard accepted only normalized travel. That display and its acquisition have since been retired.

The first eligible provider pins `pedal_pct` for one recording. A provider change leaves that column blank until the original source returns. The throttle plate has its own `throttle_plate_pct` column. A manual recording continues if either reading is lost. Saved selections, marks, historical CSVs and both column layouts are preserved.

With quality enabled, a filled sample identifies `pedalSource=VEHICLE_NORMALIZED` or `pedalSource=ENGINE_ABSOLUTE` inside `sample_quality`. With quality off, keep the matching `.csv.pedal.txt` file beside the CSV. The existing manual USB export copies both. A source note that cannot be saved causes the pedal column to stay blank. A conflicting USB pair is skipped without replacement and the remaining files continue. A reviewed support export adds only the allowlisted provider or UNKNOWN. Keep the original alongside its note.

## Scope

The unchanged inventories contain 215 publisher-specific entries across configurations. They are a lower bound. After the [channel cleanup](DEV06-CHANNELS.md), 27 labels have a related native candidate and 188 do not. Eight measurements occur in both comparison sets, leaving 19 distinct candidates. HEZIFIED readings includes 21 native measurements, adding engine boost actual and throttle plate percent. No channel was verified against a vehicle or an external publisher in this pass.

| Reference group | Entries | Candidate labels | Still open |
| --- | ---: | ---: | ---: |
| MHD standard | 102 | 16 | 86 |
| MHD+ | 13 | 0 | 13 |
| PI+ | 20 | 0 | 20 |
| ReFlex labels in MHD | 12 | 0 | 12 |
| BM3 standard | 31 | 11 | 20 |
| BM3 RAM | 35 | 0 | 35 |
| BM3 specific | 2 | 0 | 2 |

The 45 extension entries are already included in the MHD total of 147. ReFlex labels do not identify a controller generation. The BM3 inventory provides no confirmed REV2-specific labels. The injection end angle unit is unknown. Each cylinder correction had one readable unit and one damaged field. Neither timing advance nor a generic knock value can fill those gaps.

The source registry describes quantities already available from existing subscribers and readers. It contains no diagnostic addresses, tune definitions, raw exports or guessed values. A label match alone cannot establish sensor location, calibration, filtering or equivalence to an external tool.

## Using the catalog

Open **Live → Channels**. Choose **MHD** or **BM3** and browse by family or function. Each list remembers its own position during the session. **HEZIFIED readings** opens the independent native monitor. The choice filters the display without changing your tune, connecting to another app or editing your log.

| Tab | What you can browse | Live measurement candidates |
| --- | --- | ---: |
| MHD | Standard, MHD+, PI+ and ReFlex | 16 |
| bootmod3 | Standard, RAM and Flex & maps | 11 |

Engineering records retain 15 REV2, six ReFlex+ and four 8HP capabilities separately. None has a verified binding.

**Live** shows up to six gauges per page and counts fresh readings among observed channels. The source is printed below each fresh value. Use the category button to narrow the list. Both platforms always open the reference list. Choose **Related** to compare observed native readings. Unfiltered Live can discover previously unseen observation channels. Once observed, these refresh only on their visible page or under a separate logger or Sensors request. Log picks and category filters do not start discovery. Reference names retain their original units. Gauges use your display units. **Related only** flags uncertain matches such as tank volume, charge temperature, mass flow and transmission oil. **Vehicle only** indicates a fresh HEZIFIED measurement for comparison. It does not confirm a direct feed from a vendor. Throttle plate position is available only as a percentage.

While stationary in a vehicle session, tap a fresh gauge to toggle it in the shared Datalogger selection. **Log picks** shows selected readings for the current tab. Recording locks the selection. A shared reading such as RPM has one log column across both platforms. Unmapped labels and hardware references are read-only. An MHD flex fuel tune with a bootmod3 sensor still needs a verified ethanol source.

The same measured sources drive Datalogger, Recording settings and compatible dashboard, trace and designer choices. The digital view supports all 21 entries. Existing layouts support subsets according to their original slot types. The fixed Fuel & Ignition tiles, Sensors, Signal Health, safety functions and historical layouts retain their own source diagnostics.

Vehicle choices appear only after a valid sample with matching provenance. Neither the screen generation nor a tune preference enables a source. B58 and S58 use the same evidence rule. A known different family is excluded. Without family identification an observed standard reading can still appear. No family-specific feature is inferred. A stale or invalid sample leaves the selection in place with a blank. Explicit unsupported status withdraws the option. Pausing the app clears session evidence. The isolated design editor retains legacy templates.

| Measurement | CSV unit | Source constraint |
| --- | --- | --- |
| RPM, speed, gear | rpm, km/h, gear index | Vehicle signals. Estimated gear excluded from the catalog. |
| Accelerator pedal | % | Vehicle pedal or engine pedal position. Throttle plate percent and angle excluded. |
| Throttle plate | % | Measured throttle position only. The shared reader can return pedal instead, leaving this channel blank. No angle in degrees or request is inferred. |
| Rail gauge pressure | bar gauge | Direct gauge source or absolute rail pressure converted using a measured barometer. Excludes low pressure, target and rail mean. |
| Cylinder 1 advance | degrees BTDC | Timing advance for cylinder 1 only. Does not supply correction, adaptation or other cylinders. |
| Wideband sensor 1 | ratio | Actual mixture, with AFR displayed using the existing 14.7 convention. The sensor index does not establish a bank. |
| Actual boost, target boost | bar gauge | Separate engine pair with measured barometer. Both fields retain the selected engine provider and sample time. A gauge reference does not establish the pressure location. Exclude estimated atmospheric pressure and sport display. |
| Outside temperature | °C | Exterior signal. The barometer is an internal conversion reference. |
| Intake and charge air temperatures | °C | Distinct sources on the existing fallback reader. Only one can supply a sample at a time. |
| Coolant, engine oil | °C | Existing engine temperature signals and supported oil fallback. |
| TCU oil | °C | Only the specific EGS oil reader. The vehicle signal and alternate EGS candidate are excluded. |
| Air mass, short and long trim bank 1, commanded mixture | g/s, %, %, ratio | Supported-PID reads on the powertrain page, Sensors or selected recording rotation. No continuous logging guarantee. Target AFR uses the selected display convention. |
| Fuel level | L | Numeric tank signal with age and plausibility checks. Manual fuel mix inputs are excluded. |

MHD Boost and BM3 Throttle Angle have no live association. A generic pressure site is unknown and percent open cannot establish an angle. Charge air (cooler channel), fuel level (tank signal) and air mass (measured flow on both lists) are related quantities only. Two MHD barometer spellings and one vehicle transmission-temperature label in each inventory remain reference-only. Their gauges use native labels and the chosen units. The reference labels never rename a sample. The transmission controller oil reading remains independent.

The logger keeps its stricter freshness limits and freezes columns at recording start. Normalized vehicle pedal and absolute engine pedal percentage share a legacy column. The first fresh source stays fixed until the recording stops. A different provider leaves the pedal field empty. The first valid actual and target pressure providers are held independently during recording. A change leaves that field blank until its provider returns. The CSV does not contain pressure locations or provider IDs. Old IDs remain on disk. A held ID is omitted from new recordings until its exact source is eligible. Changing another toggle does not discard held IDs. Existing profiles, historical CSVs and saved groups remain readable. No automatic conversion of legacy mixed readings into different sources occurs. The graph in a vehicle session uses RPM, engine boost actual and pedal position. The legacy logger contract remains available for offline compatibility checks.

The catalog never polls as a group. Ordinary selected logging reads rotate within three slots beyond any independent engine alert input. The boost pair stays together with independent per-field failure handling. Pulls keep their dedicated schedule. EGS has its own reservation while in use. Powertrain channels and Datalogger have a category button. Advanced Diagnostics lists unobserved channels and unsupported groups. Empty groups stay out of the selectors.

The Live and Log picks views allow one spare slot for supported-PID discovery and the applicable subset of the four measurements above. Browsing reference lists adds no reads. Datalogger rotates the saved subset in its existing three-slot budget. Active recordings use their frozen columns. Bitmap reads count toward the same budget. The reader checks the session again after each response. Sharing, pulls, parking, panic and busy diagnostics suppress this work. Recording, a slow link, a page change or a busy engine reader can leave cells empty. The same bitmap chain and retry policy apply. No new timer or address was added.

## Open evidence

Confirm source identity, units and sampling against an independent reference for each applicable engine, gearbox and calibration. Verify pressure references, intake sensor location, mixture scale and gear encoding first. Cylinder corrections, boost deviation, rail pressure means, percent versus dimensionless trims, tune-specific channels and optional hardware need independent definitions. Oil pressure and knock qualification gates remain closed.

- Keep MHD active, MHD CAN, BM3 main, REV2 sensor and ReFlex+ ethanol independent. A tune selection or sensor manufacturer proves none of these sources. The existing generic engine reading stays in diagnostics.
- MHD+ needs independent definitions for modeled pressure, airflow, load, safety and loop terms. PI+ needs separate direct and port mass, duty, duration, pressure, compensation, status, requested and final split definitions.
- ReFlex evidence includes six CAN labels, two output requests, one legacy factor and three generation-unspecified labels. Keep auxiliary output feedback separate from engine requests and preserve the difference between base duty, final duty and pulse width.
- ReFlex+ capability groups include optional ethanol, injection, pressure inputs, output feedback, EGT and status. REV2 investigation covers fuel, coolant, nitrous and exhaust pressure, both EGT probes, methanol level and flow, turbine speed, ethanol, fuel temperature, ride height and injector, wastegate and pump duty. None has a qualified hardware binding. Hardware groups are excluded from the inventory totals.

For applicable 8HP configurations, clutch state by clutch, solenoid current by clutch, converter slip and clutch slip each need separate evidence. No current-to-pressure conversion is assumed. No gearbox capability follows from an engine family alone.

## Offline checks

Run `node tests/test_platform_pages.js dist/hezified preview/tests/test_platform_pages` after building the preview. This walks all 215 reference labels and checks the 25 internal capability records, checks candidate sets, verifies tap bounds and rejects delayed or locked selection changes. The PNGs use simulated data. The head-unit fixture also navigates the platform tabs and checks session retention on return from Thermals.

After `python3 kit/tools/build.py --preview-only hezified`, run `node tests/test_powertrain.js`, `node tests/test_field_readouts.js`, `node tests/test_paused_actions.js` and `python3 tools/validate.py`. These passed offline. The powertrain fixture covers 128 scheduling combinations, four mixed configurations, all 21 active CSV columns, freshness, display, unsupported and stale states, zeroes, restart, mixed-source rejection and held preferences. The channel policy regression also checks all 41 historical CSV fields, 41 gauge and trace choices, and held-only selections. The head-unit replay checks gauge navigation, the logger target list, pressure pair selection and continued AFR recovery. These tests do not qualify a vehicle or release.
