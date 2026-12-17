# HEZIFIED historical 0.1.0-beta morning report

This report records the earlier offline release. Its Git upload completed and remote SHA `e442ba11cf197da7e29f320793ec1e539845dd9f` was verified on `overnight/v0.1.0-beta`. Statements below about pending upload and the original local branch describe that earlier milestone. Current development uses `development/v0.2.0`; see the 0.2.0 beta release report.

**Release candidate 0.1.0-beta · December 17, 2026 · offline verified**

## Project status

- App identity: `hezified`, display name HEZIFIED, signature blue `#0088FF`. The Store manifest uses numeric `0.1.0` to satisfy its version parser.
- Project directory: `work/hezified` in the current Codex project. Branch `main`. Implementation checkpoint `8dbf52c35215068b6233fcea1325ef2df82d072b` passed a complete offline build and regression from a clean ZIP extraction.
- Private [NohesiJake/HEZIFIED](https://github.com/NohesiJake/HEZIFIED) created and visibility verified in GitHub's web interface. Local authentication for pushing was unavailable. No public publication or vehicle access occurred.
- December 18, 2026 remains the target release date. Hardware and SDK checks are outstanding.

## Feature parity

Baseline Queensland Motorsport 1.1.5, commit `2e781ad2e585e949cdf741b1df25ab8998536452`.

| Contract | Preserved |
|---|---:|
| Original settings and options | 110/110 |
| Signal groups | 16/16 |
| Logger channels and precision | 20/20 |
| Identified feature groups represented in source | 25/25 |
| Total HEZIFIED settings | 112 |
| Feature groups qualified on vehicle | 0 |

The original features are represented in the source inventory, including engine/thermal/fuel information, fuel blend, exhaust, tuning, steering shortcut, logger, pull scoring, tune analysis, faults, cluster/HUD, ambient/cabin/exterior lights, OBD sharing and Stop all. Critical diagnostic and sleep-guard source hashes match the pinned upstream. Feature-group presence is a source check; see the per-feature evidence and remaining limitations in [FEATURE_MATRIX.json](FEATURE_MATRIX.json) and [FEATURE_PARITY.md](FEATURE_PARITY.md).

Modified: branding and dashboard geometry, layout selector and accent, cluster/HUD art, independent storage/renderer IDs, safer startup preferences, and procedural winter artwork. The optional anonymous install-count endpoint is unset and off by default. Secondary screens retain their established information and controls with layout-specific styles. Bespoke geometry for all secondary screens and full hardware qualification remain incomplete.

## Five dashboard layouts

All five are implemented, selectable in Settings and persist across restarts in the PC test environment. The renders use identical simulated 6500 RPM, 100 mph, fourth gear, 28 psi boost, 215°F oil, 195°F coolant and 85°F intake temperatures.

![The five native dashboard layouts compared](docs/screenshots/compare.png)

| Layout | Design |
|---|---|
| PHANTOM | Premium blue panels and large central speed/gear |
| APEX | Large central tachometer |
| VELOCITY | Full-width RPM band |
| STEALTH | Minimal dark instrumentation |
| CIRCUIT | Dense vertical racing gauges |

### Before and after

![Queensland Motorsport baseline, simulated](docs/screenshots/upstream.png)

![HEZIFIED PHANTOM with matching simulated data](docs/screenshots/phantom.png)

### Appearance and displays

![HEZIFIED app icon](apps/hezified/icon.png)

![Layout selection in settings](docs/screenshots/settings-layout-picker.png)

![ID7 panel concept](docs/screenshots/id7-phantom.png)

![ID8 widget concept](docs/screenshots/id8-big-phantom.png)

![HUD concept](docs/screenshots/hud-phantom.png)

The preview gallery contains all five ID7 panel, ID8 widget (normal, wide and big) and HUD styles, settings, datalogger, tune analyser and secondary pages. The physical displays and native MGU GPU output need qualification.

## Tests and defects

The final clean-source suite exited successfully. Original settings, interfaces and guarded code checks passed. All 23 sleep-guard checks, five layout selections and persistence, mock diagnostic restrictions, logger recording and marker, mock USB export, three log analysis unit tests, screen and cluster/HUD renders passed. The suite produced no failing assertions. Hardware-dependent tests and the SDK-linked package were skipped.

Corrected defects include overcrowded nine-tab navigation, oversized fuel pressure labels, independent cluster owner and USB export path, persistent settings migration and missing-data handling. Host rendering recorded median draw times of 0.27–0.52 ms and software replay medians of 5.45–16.96 ms over the five layouts. These are desktop values. See [TEST_RESULTS.md](TEST_RESULTS.md), [PERFORMANCE.md](PERFORMANCE.md) and [KNOWN_ISSUES.md](KNOWN_ISSUES.md).

## GitHub and distribution

| Item | Status |
|---|---|
| Owner/repository | NohesiJake/HEZIFIED |
| Visibility | Private, web UI verified |
| Remote | https://github.com/NohesiJake/HEZIFIED.git |
| Branch | main |
| Verified remote commit | None; source push pending Git authentication |
| Store discovery | Static catalog and manifest contract checked; actual discovery/install pending |
| SDK build | Pending authorized BMW OAP SDK |

Authenticate local Git to the existing repository using Git Credential Manager or another supported GitHub sign-in, then run `git push -u origin main` from the project. Configure read access to the private source in the Store's Accounts interface when authorized for vehicle validation.

Release files are delivered alongside this report:

- `HEZIFIED-v0.1.0-beta-Source.zip` — verified source tree, README, tests, licenses and screenshots.
- `HEZIFIED-v0.1.0-beta-Previews.zip` — native-render gallery with `index.html` and 15 groups.
- `HEZIFIED-v0.1.0-beta-ReleaseNotes.md` — release notes.
- `HEZIFIED-v0.1.0-beta-SHA256.txt` — distribution checksums.
- `HEZIFIED-development.bundle` — local Git recovery history.

There is no installable `hezified@0.1.0.tgz` at this milestone. The source ZIP is the clean build input.

## Next development steps

1. Authenticate and upload the reviewed source to the existing private repository.
2. Obtain an authorized BMW OAP SDK and verify the installable package locally.
3. Review the dashboard designs and prefer the chosen default layout. Complete any additional secondary-screen refinements.
4. With explicit owner approval, qualify the 2023 G80 M3 ID8 head unit while stationary, starting with installation, removal, read-only telemetry, sleep and factory warning visibility. Follow the staged [vehicle validation plan](docs/VEHICLE_VALIDATION_PLAN.md) before exercising any supported live control.
5. Qualify ID7 on appropriate hardware, private Store discovery and coexistence, then decide whether to promote the candidate.

All vehicle-dependent functionality remains unqualified. The offline source, previews, layout persistence, mock logger behavior and safety contract checks are the verified deliverables.
