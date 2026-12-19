<p align="center">
  <img src="apps/hezified/icon.png" alt="HEZIFIED icon" width="96">
</p>

# HEZIFIED

A configurable dashboard, engine monitor and logger for BMW MGU head units with iDrive 7 or iDrive 8.

**0.5.2-DEV04 is a supervised testing candidate.** It is pending physical qualification. Keep existing customer sources unchanged. Testing requires separate approval. See the [integration record and qualification limits](docs/DEV04-INTEGRATION.md) and [dashboard changes](docs/DASHBOARD-TELEMETRY.md). Keep the distributed DEV03 testing build separate and keep DEV02 vehicle testing suspended.

[Customer setup and updates](INSTALL.md) · [Test checklist](BETA_TEST_PLAN.md)

[Historical R02 gates](docs/RELEASE-042.md) · [Presentation controls](docs/ALPHA-040.md)

Open **Settings → Quick settings → Getting started** for guidance. New users see a short menu. Select **Advanced** below the sidebar for more options, including recording, gauges and Developer & Support. Choose **Simple settings** to return. Your saved choices remain in place when hidden. Users who previously enabled Show all settings start in Advanced.

All twelve dashboards share the essential readings and keep their own instruments, colors and gauge assignments. Use **Appearance → Driver profiles** for six saved configurations. Settings and profile changes remain local.

**Oil pressure, KNOCK and KR AVG show `--` on unqualified systems.** No B58 or S58 software is currently approved for these requests. Signal Health and Help explain the limits. The [desktop simulator](tools/simulator/README.md) can show synthetic examples. Keep existing installations on their current source.

This build opens the selected dashboard using vehicle data only. It separates center-screen operation from cluster and HUD delivery, adds live diagnostics and lets you pause HEZIFIED without issuing a shared Stop All command. Physical display visibility, warning priority and restoration still require stationary qualification.

[Historical 0.3.3 review and test results](docs/REPORT-033.md) · [Changes from beta.2](docs/CHANGELOG-033.md) · [Known issues](docs/KNOWN-033.md) · [Stationary test plan](docs/HARDWARE-033.md)

![RACE PRO dashboard with simulated data](docs/screenshots/racepro.png)

## First launch

HEZIFIED is active by default. Saved dashboard choices carry over. Synthetic inputs are available only in the desktop tools. Any startup sweep is decorative. The readings stay tied to available data. Missing readings show dashes. Vehicle controls and optional display requests need fresh grants after startup.

- Open **Settings → System Health** to check startup, subscriptions, display state and recent software issues. **Signal Health** shows data age, provider availability and expected update intervals. **Help** explains common problems.
- Open **Settings → Cluster → Diagnostics** for offered surfaces, reasons for waiting and layer acknowledgements. The center-screen GPU indicator cannot confirm cluster output.
- On **iDrive 7**, the optional full panel requires a compatible target, fresh speed and RPM, and a valid gear. On **iDrive 8**, select the offered widget in the BMW cluster menu when using menu mode. Start with Compact. A full-panel design is exclusive to iDrive 7.
- To release HEZIFIED display requests, choose **Settings → Cluster → Restore factory display** and verify the BMW display. To pause the app, choose **Settings → Quick settings → HEZIFIED active → Off**. This preserves presentation preferences. **Stop All** affects cooperating apps globally. See [coexistence limits](docs/COEXISTENCE-033.md).

Keep optional outputs off until separately qualified. The [hardware plan](docs/HARDWARE-033.md) covers the X3 and G80 M3 individually. Do not use experimental overlays on the road.

## Report a problem from the car

While parked, open **Settings → Advanced → Developer & Support → Mark software issue**. Use **Quick report** for one photo or a local text QR, **Cluster report** for display issues, or **Full software report** for the numbered software record. After a restart, **Session · Next** retrieves earlier sessions. Check the build and session number before sharing.

Logging is local by default. Software reports exclude vehicle readings and raw diagnostic data. They are separate from telemetry CSV files. **Export debug report** saves four files locally. Optional USB export requires an active app, a writable stick and the USB service. [Capture, privacy and deletion instructions](docs/DEBUG.md)

## Desktop simulator

Build a preview first or use the staged simulator from the local release artifacts. On Windows run `tools/simulator/Launch-HEZIFIED-Simulator.cmd`. Node.js serves the interface on loopback. Synthetic readings and peer scenarios stay on the desktop.

Choose **G80 M3** or **X3** to model the reported display symptoms. Vary target ownership, menu selection, layer delivery, HUD availability and reconnects independently. Change units, layout and readings, then save a PNG or switch to fullscreen. [Simulator instructions](tools/simulator/README.md)

## Choose your cockpit

The dashboard logo opens Appearance when the side rail is hidden. Preview a layout and apply it or go back. Select day or night contrast, per-layout accents and gauge slots, shift style and thermal alerts. TRACE can plot RPM, boost, intake temperature, lambda, throttle or ethanol over 4, 8 or 12 seconds.

Open **Settings → Quick settings → Dashboard layout**. The layout is saved with the app's other settings and restored on restart.

While parked, use **Appearance → Display profile** to choose Custom, Daily, Performance, Track or Diagnostics. Gauge choices are saved per layout.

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
| [VECTOR](docs/screenshots/vector.png) | Four configurable positions with independent scales, colors and markers. |
| [HALO](docs/screenshots/halo.png) | A separate four-position design with its own saved presets and ranges. |

New installations use USA units. For example, coolant at 110 °C appears as 230 °F and gearbox at 115 °C appears as 239 °F. The selector stores the same physical threshold. An 80 psi boost scale changes the gauge range only. Gasoline-equivalent AFR is raw Lambda × 14.7 with two decimals. Select raw Lambda or adjust display units in Quick settings while parked. Your choice leaves recorded data and thresholds unchanged.

With a Pro layout active, use **Appearance** to choose one of eight themes, assign eight side slots and adjust scales, face, needle, value, bar, accent, shift, brightness and contrast settings. Use the desktop simulator for custom RGB input. The independent red sector only paints the dial. Warning thresholds, engine behavior and diagnostic permissions remain unchanged. Compact widgets show fewer secondary readings. A missing signal shows a dash. The labeled startup cursor travels around the bezel while the actual needles stay tied to data.

[Compare all twelve designs with synthetic readings](docs/screenshots/compare.png).

[Cluster limits](docs/CLUSTER_CAPABILITIES.md) · [Settings](docs/SETTINGS.md) · [Gauge and signal reference](docs/SIGNALS.md)

## Features

- Twelve center dashboards share boost and target, mixture, fuel pressure, engine ethanol, oil pressure, throttle, four temperatures, knock and misfire fields alongside RPM, speed, gear, power and torque. Tap the right panel for xDrive. Unavailable readings show dashes.
- Turbo and port-injection information, thermal trends, fuel pressure, ignition timing, target/actual comparisons and misfire counts. Compatible B58 fuel channels use read-only definitions. Actual availability varies by vehicle. The Sensors page shows reported availability, provenance and age.
- Exhaust and supported tuning functions, including MHD map selection, Max Cooling and an optional cruise-cancel shortcut. Control grants must be renewed after launch or a pause.
- Twenty original logger channels, optional source-qualified engine ethanol, CSV export, pull reports with data coverage, best-run ghost and manual upshift assessment. Stale or invalid values are excluded.
- Fault-code reading and the original explicitly confirmed clearing workflow.
- Optional iDrive 7 full instrument-cluster face, iDrive 8 cluster widget, HUD, shift indicators and popups.
- Ambient and boost-reactive lighting, zone colors, parked light shows and Light Music.
- OBD sharing, Stop all, running-apps view, fuel-mix calculator and advanced settings.

The [feature parity checklist](docs/PARITY.md) and [compatibility matrix](docs/COMPATIBILITY.md) describe the inherited feature set. See the [current review](docs/REPORT-033.md) for this build’s evidence.

## Build and test offline

Use Python 3 and Node.js from the repository root. On Windows the Python command may be `python` or `py` instead of `python3`. The preview uses no BMW SDK and cannot be installed on a vehicle.

```sh
python3 kit/tools/build.py --preview-only hezified
node tests/test_displays.js dist/hezified
node tests/test_coexistence.js dist/hezified
node tests/test_debug_replay.js dist/hezified
```

To check the source contract, run the offline regression suite and render the full gallery, use the following commands.

```sh
python3 tools/check_store_source.py
python3 tools/validate.py --full-gallery
python3 tools/review.py preview/review --linked
```

The preview lives under `dist/hezified`. Open `preview/review/index.html` and keep the adjacent `assets` folder. Compare either platform, both together, the status sequence, cluster, HUD and support screens with synthetic readings. [Offline log tools](docs/OFFLINE_LOGS.md) cover prerecorded log analysis and overlay comparison.

## Store and dependencies

The permanent customer source is `NohesiJake/HEZIFIED` on `stable`. Select it once after launch. Future approved releases use increasing numeric versions. See [installation and migration](INSTALL.md).

HEZIFIED uses the repository-tree source build in `mgu-repo.json`. Installation on an already prepared head unit requires separate authorization, a compatible stock SDK donor and a working [MGU Store](https://github.com/robertnisipeanu/mgu-store). Keep any SDK-linked builds private.

| Component | Purpose |
| --- | --- |
| MGU Store, mgu-python ≥ 1.0.2 and mgu-deploy ≥ 0.3.2 | On-unit source build with a compatible donor |
| `mgu-inputgate` ≥ 1.1.0 | Input dependency declared in the app manifest |
| `mgu-render` | Compatible center-screen rendering and input services |
| `cluster-render` | Optional ID7 panel or map, ID8 widget, HUD and other supported surfaces |
| `hezified-cluster-bg` | Experimental ID8 background targets, unverified on hardware |
| `mdev-usb` | Optional CSV and software report export |

For a separately authorized removal, save any needed reports and logs, stop recording and return enabled controls to factory operation. Restore the factory display, verify it visually and pause HEZIFIED before removing its listing through Store. Leave shared dependencies in place for other applications.

## Licensing and scope

Independent software derived from [Queensland Motorsport](https://github.com/schnimo/qm-apps) and the MGU App Kit. BMW does not endorse this project. See [LICENSE](LICENSE), the [kit license](kit/LICENSE), [third-party notices](THIRD_PARTY_NOTICES.md) and the [upstream comparison](docs/UPSTREAM-033.md).

See the [DEV04 integration review](docs/DEV04-INTEGRATION.md) and [stationary test plan](BETA_TEST_PLAN.md). The [DEV03 review](docs/DEV03.md) is retained as historical evidence.

[Permanent customer channels and release checks](release/CHECKLIST.md)
