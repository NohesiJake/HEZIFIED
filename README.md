<p align="center">
  <img src="apps/hezified/icon.png" alt="HEZIFIED icon" width="96">
</p>

# HEZIFIED

Performance cockpit for BMW MGU head units running iDrive 7 or iDrive 8. HEZIFIED combines a configurable instrument display, engine monitoring, recording and the optional vehicle features inherited from Queensland Motorsport.

**0.3.3-beta · build 0.3.3-beta.2 · isolated first launch**

This build corrects the Turbo temperature difference, engine-off comparisons and logger display units on iDrive 7 and 8. The Sensors page refreshes visible engine readings. Engine-reported ethanol works independently of the port injection setting when a supported source supplies a qualified reading. See [signals and units](docs/SIGNALS.md).

The Support page shows the center display GPU and cluster output separately. It retains the previous iDrive 7 ownership fix and dashboard inset. **Hardware retest pending.** Open **Settings → Developer & Support → Cluster Diagnostics** while stationary to review reported targets, ownership, instrument availability and acknowledgements. See [cluster findings](docs/CLUSTER_CAPABILITIES.md) and [report instructions](docs/DEBUG.md).

![RACE PRO dashboard with simulated data](docs/screenshots/racepro.png)

## Interactive desktop simulator

Run `tools/simulator/Launch-HEZIFIED-Simulator.cmd` after the offline preview build, or use the standalone simulator package from the development artifacts. It uses the production drawing modules with live synthetic inputs on the dashboard, ID7 full panel, four ID8 widget sizes and HUD. [Simulator screenshot](docs/screenshots/simulator-ui.png) · [Support page](docs/screenshots/support-page.png). The local Node server binds to loopback. See [simulator instructions](tools/simulator/README.md).

## First launch and vehicle sessions

A fresh installation starts in **Isolated demo**. Updates preserve saved preferences. Before a stationary check, confirm **Isolated demo** and restart if switching from a previously selected vehicle session. No application vehicle signal transport, diagnostics, cluster/HUD, external check-in, USB export or shared Stop all is initialized in this session. Demo recordings are stored separately. The ordinary SDK HMI lifecycle remains active.

The Settings session selection applies at the next app launch. The Support page is available through normal page navigation, including in software-only demo mode. To qualify a vehicle session, use the separately authorized stationary plan and select Vehicle session with Demo data set to Auto or Never, then restart the application. Auto in a vehicle session displays unavailable readings when live sources are missing. Every activation setting is held inactive at the start of a vehicle session until the corresponding user control is explicitly enabled during that session. Prior preferences remain stored. See [session and coexistence evidence](docs/SESSION_AND_COEXISTENCE.md).

## Report a software problem

Open **Settings → Developer & Support**. Use **Mark software issue** when the problem occurs. After a restart, select the affected session. Choose **Generate Codex report** to read it or **Export debug report** for a local copy. The beta keeps ten software sessions by default. It excludes vehicle telemetry and never uploads these reports. USB export is disabled in isolated demo.

See the [retrieval guide](docs/DEBUG.md) and [support menu](docs/screenshots/developer-support.png). The screenshot uses intentionally corrupt test settings.

## Choose your cockpit

The dashboard logo opens Appearance when the side rail is hidden. Preview a layout and apply it or go back. Select day or night contrast, per-layout accents and gauge slots, shift style and thermal alerts. TRACE can plot RPM, boost, intake temperature, lambda, throttle or ethanol over 4, 8 or 12 seconds.

Open **Settings → Quick settings → Dashboard layout**. The layout is saved with the app's other settings and restored on restart.

Appearance also supports five display profiles, separate layout gauge choices and configurable shift indicators. Edit these presentation settings while stationary or in demo mode.

| Layout | Design |
| --- | --- |
| [PHANTOM](docs/screenshots/phantom.png) | Balanced Phantom Blue cards and large speed and gear readouts. |
| [APEX](docs/screenshots/apex.png) | Central sweeping tachometer and side-mounted engine information. |
| [VELOCITY](docs/screenshots/velocity.png) | Full-width RPM band above an organized telemetry grid. |
| [STEALTH](docs/screenshots/stealth.png) | Restrained dark surfaces, slim rev indicator and open typography. |
| [CIRCUIT](docs/screenshots/circuit.png) | Vertical performance gauges and compact race telemetry. |
| [DRAG](docs/screenshots/drag.png) | Tall mirrored RPM ladders around the gear, with fuel and boost at left. |
| [TWIN](docs/screenshots/twin.png) | Paired analog speed and RPM arcs flank the gear. |
| [TRACE](docs/screenshots/trace.png) | A scrolling telemetry graph beside speed, gear and live boost. |
| [TWIN PRO](docs/screenshots/twinpro.png) | Analog RPM and speed, separate digital insets and central gear. |
| [RACE PRO](docs/screenshots/racepro.png) | Central tachometer, gear and speed inset and progressive shift lights. |

Use **Appearance** with a Pro layout active to choose one of eight themes, eight side slots, instrument scales and independent face, needle, value, bar, accent, shift, brightness and contrast settings. Use the desktop simulator for custom RGB input. The independent red sector only paints the dial. Warning thresholds, engine behavior and diagnostic permissions remain unchanged. Compact widgets show fewer secondary readings. A missing signal shows a dash. The labeled startup cursor travels around the bezel while the actual needles stay tied to data.

[Compare all ten with the same simulated vehicle readings](docs/screenshots/compare.png).

[Cluster limits](docs/CLUSTER_CAPABILITIES.md) · [Settings](docs/SETTINGS.md) · [Gauge and signal reference](docs/SIGNALS.md) · [Beta plan](BETA_TEST_PLAN.md) · [Results](TEST_RESULTS.md)

## Features

- Race dashboard with speed, RPM, gear, shift lights, boost, power, torque, lambda, temperatures, throttle, braking and a switchable G-force/xDrive card.
- Turbo and port-injection information, thermal trends, fuel pressure, ignition timing, target/actual comparisons and misfire counts. Compatible B58 engine-reported fuel data has verified read-only definitions. The Sensors page shows reported availability, provenance and age.
- Exhaust and supported tuning functions, including MHD map selection, Max Cooling and an optional cruise-cancel shortcut. Vehicle controls start disarmed or off on a fresh installation.
- Twenty original logger channels, optional source-qualified engine ethanol, CSV export, pull reports with data coverage, best-run ghost and manual upshift assessment. Stale or invalid values are excluded.
- Fault-code reading and the original explicitly confirmed clearing workflow.
- Optional iDrive 7 full instrument-cluster face, iDrive 8 cluster widget, HUD, shift indicators and popups.
- Ambient and boost-reactive lighting, zone colors, parked light shows and Light Music.
- OBD sharing, Stop all, running-apps view, fuel-mix calculator and advanced settings.

The [feature parity checklist](docs/PARITY.md) documents retained upstream capabilities and the verification status. The [compatibility matrix](docs/COMPATIBILITY.md) lists target systems and dependencies.

## Installation through MGU Store

For a separately authorized stationary Store qualification, follow [the source-build audit and prerequisites](docs/STORE.md):

1. Use an MGU-compatible iDrive 7 or iDrive 8 head unit that already has root access and [MGU Store](https://github.com/robertnisipeanu/mgu-store) working.
2. In Store, open **Sources → Add source**. Enter `NohesiJake/HEZIFIED` and select the owner-approved version branch. `overnight/v0.1.0-beta` is the historical beta. Select `development/v0.3.3` for this candidate. The previous build remains on `development/v0.3.2` at `65a4976`.
3. Open the HEZIFIED listing, review the dependencies and select **Install**. Store builds the application on the head unit from `mgu-repo.json` using a compatible stock SDK donor on that unit. A local SDK is unnecessary for Store source builds.
4. Follow Store's restart prompt, then open HEZIFIED under Apps. Begin with demo mode and the control settings disarmed.

This candidate uses Store's repository-tree source build. Its source validator requires a numeric `x.y.z` version, so the manifest version is `0.3.3` and the development release is `0.3.3-beta`. Actual Store discovery and installation await authorized hardware qualification.

### Dependencies and optional components

| Component | Purpose |
| --- | --- |
| MGU Store, mgu-python ≥ 1.0.2 and mgu-deploy ≥ 0.3.2 | Store adds the Python and SDK-assisted build dependencies automatically. The target needs a compatible donor. |
| `mgu-inputgate` ≥ 1.1.0 | The inherited input dependency declared in `app.json`. |
| `mgu-render` / compatible Store renderer | Full-width rendering and touch/controller experience. |
| `cluster-render` | Optional cluster widget, full ID7 panel, shift overlay and HUD. |
| `hezified-cluster-bg` | Optional ID8-only black-background targets; experimental and vehicle-unverified. |
| `mdev-usb` | Optional CSV export to a mounted USB stick. |

The cluster renderer is available from [robertnisipeanu/idrive-apps](https://github.com/robertnisipeanu/idrive-apps). Select the appropriate renderer widget in the cluster menu when using the menu-based ID8 widget. The existing BMW warning display must be verified with the experimental overlays enabled.

### Uninstall

While parked, stop recording, return the exhaust to the car's control, use **Stop all**, and turn off the cluster widget and HUD. Open HEZIFIED's listing in Store and choose **Remove**. Follow any head-unit restart prompt. Export any desired logs first. Remove the optional HEZIFIED cluster background tool only if it was installed for this app. Shared Store, rendering and USB dependencies may be needed by other apps.

## Build and preview offline

Requires Python 3 and Node.js. No car, network connection or BMW SDK is needed for the preview build.

```sh
python3 tools/validate.py --full-gallery
python3 tools/review.py preview/review
```

Or render the dashboards and cluster separately:

```sh
python3 kit/tools/build.py --preview-only hezified
node tools/preview_layouts.js dist/hezified preview/layouts
node tools/preview_cluster.js dist/hezified preview/clusters
node kit/tools/preview.js dist/hezified preview/live wait=6 render --set demo=on --set playLayout=apex
```

Use `python` instead of `python3` on Windows if appropriate. A preview build stages code, RHMI resources and an app specification under `dist/hezified`. It is a PC test artifact. Optional desktop SDK-linked package generation requires a compatible authorized SDK in `oap-sdk/`. The separate repository-tree Store route supplies its own SDK. The offline contract checker is `python3 tools/check_store_source.py`.

```sh
python3 tools/validate.py --package
```

The optional package check writes `dist/hezified@0.3.3.tgz` with a locally supplied SDK. Keep that SDK and any SDK-containing package private. Store obtains its own SDK from the head unit when using the repository-tree installation.

Desktop-only log analysis, overlay comparison and native-render replay are documented in [Offline log tools](docs/OFFLINE_LOGS.md). All operate on prerecorded or synthetic data.

## Testing, data and licensing

- [Compatibility](docs/COMPATIBILITY.md), [design coverage](docs/DESIGN.md), [parity](docs/PARITY.md), [test results](TEST_RESULTS.md), [performance](PERFORMANCE.md) and [release notes](RELEASE_NOTES.md) document current evidence and open checks.
- Anonymous install-count support is inherited, disabled by default and has no configured endpoint. Its optional worker source is included for future configuration. No vehicle or personal data is included in this repository.
- Independent identifier `hezified`, optional tool ID `hezified-cluster-bg`, separate app data and USB export folder `HEZIFIED_logs`.
- MIT-licensed derivative of [Queensland Motorsport](https://github.com/schnimo/qm-apps) and the MGU App Kit. See [LICENSE](LICENSE), [upstream kit license](kit/LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md) for attribution and additional licenses.

Independent software developed for compatible BMW head units. BMW does not endorse this project.
