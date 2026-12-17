# Offline results · 0.3.0-beta

Clean Git archive ac9327a, Python 3.14.11 and Node 26.15.0 on Windows. The validation command was python3 tools/validate.py --full-gallery. The software preview ran without a vehicle or SDK.

- Source contracts, packaging metadata, syntax, original guards, negative mutations, emulator launch and navigation passed.
- 20 Python tests passed. Seven JavaScript test files passed, plus 23 diagnostic sleep guard checks and the separate kit emulator scenario. Preview adapter errors such as TASU unavailable are expected without a car.
- 16 scheduler traces of 32 simulated seconds, source transitions, disconnected data, history bounds, repeated captures, timing-only pulls and mock exports passed. A 12-frame log replay exercised eight layouts.
- 32 fixture states × 8 designs yielded 256 dashboards and 2,304 additional views across ID7 layers, ID7 composite, four ID8 sizes and HUD. There are 32 further schematic fit views. Automated bounds checks and representative visual review do not constitute inspection of every pixel or hardware output.
- The v0.2 preview comparison found no removed paths, 247 changed images, 12 byte-identical images, one resized sheet and 2,759 additions. The contact sheet caption was subsequently updated to use validated data and selected units.
- Renderer tests cover ownership, denied targets, interruption, missing panel inputs, Stop all and reconnect. Interactive tests cover layout persistence, preview/cancel/apply, controller focus, secondary pages and logo access.

The SDK package command stopped at the expected missing oap-sdk check. No deployable package, installation or hardware qualification. See the separate release report for the final source SHA, repeat run and remote CI status.

## Repeatability

Second clean archive eab3c8f passed the full suite. The two runs produced 2,985 identical PNGs of 3,019. Changes comprised 32 corrected contact sheets and two animation timing differences. Pinning the demo acquisition clock and priming the turbo animation in the test harness made the 29 emulator and secondary screenshots byte-identical on two consecutive runs. The added frame count assertion passed for both 104-view reference and 72-view recovery cases, with identical PNGs. These final changes affect test tools and evidence only.

A subsequent bundle restore at ecf27a4 passed standard offline validation but revealed one further engine screenshot difference. The emulator now drives the existing 200 ms digit hold with its synthetic clock. All 13 secondary images then matched across three runs. The production hold logic is unchanged.
