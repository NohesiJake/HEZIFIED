<p align="center">
  <img src="apps/hezified_play/icon.png" alt="HEZIFIED PLAY icon" width="96">
</p>

# HEZIFIED PLAY

Performance cockpit for BMW MGU head units running iDrive 7 or iDrive 8. HEZIFIED PLAY combines a configurable instrument display, engine monitoring, recording and the optional vehicle features inherited from Queensland Motorsport.

**0.1.0-beta · release candidate · December 18, 2026 target**

The current evidence comes from offline builds and simulated vehicle data. Live MGU installation, vehicle communications, instrument-cluster overlays and diagnostic control commands still require vehicle qualification.

![PHANTOM dashboard, simulated data](docs/screenshots/phantom.png)

## Choose your cockpit

Open **Settings → Quick settings → PLAY dashboard layout**. The layout is saved with the app's other settings and restored on restart.

| Layout | Design |
| --- | --- |
| [PHANTOM](docs/screenshots/phantom.png) | Balanced Phantom Blue cards and large speed and gear readouts. |
| [APEX](docs/screenshots/apex.png) | Central sweeping tachometer and side-mounted engine information. |
| [VELOCITY](docs/screenshots/velocity.png) | Full-width RPM band above an organized telemetry grid. |
| [STEALTH](docs/screenshots/stealth.png) | Restrained dark surfaces, slim rev indicator and open typography. |
| [CIRCUIT](docs/screenshots/circuit.png) | Vertical performance gauges and compact race telemetry. |

[Compare all five with the same simulated vehicle readings](docs/screenshots/compare.png).

## Features

- Race dashboard with speed, RPM, gear, shift lights, boost, power, torque, lambda, temperatures, throttle, braking and a switchable G-force/xDrive card.
- Turbo and port-injection live views, thermal trends, fuel pressure, ignition timing, target/actual comparisons and misfire counts.
- Exhaust and supported tuning functions, including MHD map selection, Max Cooling and an optional cruise-cancel shortcut. Vehicle controls start disarmed or off on a fresh installation.
- Twenty-channel datalogger, CSV export, pull reports, best-run ghost and tune analysis.
- Fault-code reading and the original explicitly confirmed clearing workflow.
- Optional iDrive 7 full instrument-cluster face, iDrive 8 cluster widget, HUD, shift indicators and popups.
- Ambient and boost-reactive lighting, zone colors, parked light shows and Light Music.
- OBD sharing, Stop all, running-apps view, fuel-mix calculator and advanced settings.

The [feature parity checklist](docs/PARITY.md) documents retained upstream capabilities and the verification status. The [compatibility matrix](docs/COMPATIBILITY.md) lists target systems and dependencies.

## Installation through MGU Store

Once this candidate has been approved, published and qualified for your vehicle:

1. Use an MGU-compatible iDrive 7 or iDrive 8 head unit that already has root access and [MGU Store](https://github.com/robertnisipeanu/mgu-store) working.
2. In Store, open **Settings → Add source**. Enter the published HEZIFIED PLAY repository (`<owner>/hezified-play`) and select its `main` branch. The repository is currently prepared locally and its public address is pending approval.
3. Open the HEZIFIED PLAY listing, review the dependencies and select **Install**. Store builds the application on the head unit from `mgu-repo.json` and the SDK available on that unit.
4. Follow Store's restart prompt, then open HEZIFIED PLAY under Apps. Begin with demo mode and the control settings disarmed.

This release is intentionally distributed as source for Store's repository-tree build. The versioned beta tag and GitHub release can be used for release notes; use the branch source for installation. Store's acceptance of the prerelease version has yet to be checked on a head unit.

### Dependencies and optional components

| Component | Purpose |
| --- | --- |
| MGU Store and its Python/runtime build tools | Required to discover and build this source. |
| `mgu-inputgate` ≥ 1.1.0 | The inherited input dependency declared in `app.json`. |
| `mgu-render` / compatible Store renderer | Full-width rendering and touch/controller experience. |
| `cluster-render` | Optional cluster widget, full ID7 panel, shift overlay and HUD. |
| `hezified-play-cluster-bg` | Optional ID8-only black-background targets; experimental and vehicle-unverified. |
| `mdev-usb` | Optional CSV export to a mounted USB stick. |

The cluster renderer is available from [robertnisipeanu/idrive-apps](https://github.com/robertnisipeanu/idrive-apps). Select the appropriate renderer widget in the cluster menu when using the menu-based ID8 widget. The existing BMW warning display must be verified with the experimental overlays enabled.

### Uninstall

While parked, stop recording, return the exhaust to the car's control, use **Stop all**, and turn off the cluster widget and HUD. Open HEZIFIED PLAY's listing in Store and choose **Remove**. Follow any head-unit restart prompt. Export any desired logs first. Remove the optional HEZIFIED PLAY cluster background tool only if it was installed for this app. Shared Store, rendering and USB dependencies may be needed by other apps.

## Build and preview offline

Requires Python 3 and Node.js. No car, network connection or BMW SDK is needed for the preview build.

```sh
python3 tools/validate.py
```

Or render the dashboards and cluster separately:

```sh
python3 kit/tools/build.py --preview-only hezified_play
node tools/preview_layouts.js dist/hezified_play preview/layouts
node tools/preview_cluster.js dist/hezified_play preview/clusters
node kit/tools/preview.js dist/hezified_play preview/live wait=6 render --set demo=on --set playLayout=apex
```

Use `python` instead of `python3` on Windows if appropriate. A preview build stages code, RHMI resources and an app specification under `dist/hezified_play`. It is a PC test artifact. Installable package generation requires an authorized BMW SDK in `oap-sdk/`.

```sh
python3 tools/validate.py --package
```

The optional package check writes `dist/hezified_play@0.1.0-beta.tgz` with a locally supplied SDK. Keep that SDK and any SDK-containing package private. Store obtains its own SDK from the head unit when using the repository-tree installation.

## Testing, data and licensing

- [Compatibility](docs/COMPATIBILITY.md), [design coverage](docs/DESIGN.md), [parity](docs/PARITY.md) and [release notes](RELEASE_NOTES.md) document current evidence and open checks.
- Anonymous install-count support is inherited, disabled by default and has no configured endpoint. Its optional worker source is included for future configuration. No vehicle or personal data is included in this repository.
- Independent identifier `hezified_play`, optional tool ID `hezified-play-cluster-bg`, separate app data and USB export folder `HEZIFIED_PLAY_logs`.
- MIT-licensed derivative of [Queensland Motorsport](https://github.com/schnimo/qm-apps) and the MGU App Kit. See [LICENSE](LICENSE), [upstream kit license](kit/LICENSE) and [third-party notices](THIRD_PARTY_NOTICES.md) for attribution and additional licenses.

Independent software developed for compatible BMW head units. BMW does not endorse this project.
