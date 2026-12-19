<p align="center">
  <img src="apps/hezified/icon.png" alt="HEZIFIED blue H" width="76">
</p>

<h1 align="center">HEZIFIED</h1>

<p align="center">
  <strong>Dashboards, engine monitoring and data logging for BMW iDrive 7 and iDrive 8</strong><br>
  12 dashboard layouts · 6 driver profiles · BMW MGU
</p>

<p align="center">
  <a href="docs/GALLERY.md">Explore all 12 layouts</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="INSTALL.md">Updates</a> ·
  <a href="#report-a-problem">Get help</a> ·
  <a href="#desktop-simulator">Desktop simulator</a>
</p>

![TWIN PRO on the iDrive 8 center display with paired RPM and MPH dials, gear, boost and engine readings](docs/dev05/lead.png)

*TWIN PRO on iDrive 8. All previews use simulated data. The vehicle app uses real readings only, with oil pressure and knock monitoring still disabled.*

**0.5.3-DEV05 · Local development preview**<br>
Keep your current Store source. The first customer release on `stable` is still pending. [Update guide](INSTALL.md) · [Parked test checklist](BETA_TEST_PLAN.md)

> **DEV02 testers:** Keep vehicle testing of 0.5.0-DEV02 suspended. Its **Clear All** action lacks a motion interlock. [Read the safety notice](docs/DEV03.md).

## Choose your dashboard

TWIN PRO puts engine speed and road speed side by side. For a single large tachometer, try RACE PRO. To see how boost changes over the last few seconds, open TRACE. VECTOR and HALO let you build a four-gauge layout around the numbers you watch most.

| RACE PRO · Central tachometer | CIRCUIT · Boost, power and torque |
| :--- | :--- |
| [![RACE PRO with shift lights above a single dial](docs/dev05/racepro.png)](docs/dev05/racepro.png) | [![CIRCUIT with three vertical bars and peak markers](docs/dev05/circuit.png)](docs/dev05/circuit.png) |
| **VECTOR · Horizontal RPM band** | **HALO · Circular RPM scale** |
| [![VECTOR with four blue gauge bars around digital speed](docs/dev05/vector.png)](docs/dev05/vector.png) | [![HALO with four amber gauge cards and a central arc](docs/dev05/halo.png)](docs/dev05/halo.png) |

[**Compare all 12 dashboards →**](docs/GALLERY.md) · [iDrive 7 vs 8](docs/GALLERY.md#center-screens) · [Cluster and HUD](docs/GALLERY.md#cluster-and-hud)

## Quick start

While parked, open **Settings → Quick settings**. If you previously enabled **Show all settings**, you’ll start in Advanced. Choose **Simple settings** at the bottom of the sidebar for the shorter menu.

![Quick settings on iDrive 8 with layout, widget, measurement and help controls on one page](docs/dev05/quick.png)

1. **Pick a layout.** Open **Dashboard layout**. Your selection returns on the next launch.
2. **Choose units.** Open **Measurements** for USA, Metric or Custom. Fresh installs use mph, °F, psi, lb-ft and mechanical horsepower. Existing unit preferences carry over.
3. **Make it yours.** In **Appearance → Dashboard designer**, preview VECTOR or HALO, choose the four readings, and adjust colors, ranges and warning markers. An 80 psi boost scale changes the dial range only.
4. **Save a profile.** Use **Appearance → Driver profiles** to keep up to six configurations. Save your current choices before trying another setup.

**Advanced** opens the full menu, including detailed gauge controls, recording preferences, System and Developer & Support. Switching views leaves hidden settings intact. Older tips call this option **Show all settings**. [Compare the menus](docs/GALLERY.md#settings-and-support)

## Read the dashboard

Every center dashboard uses available vehicle data for actual and target boost, fuel pressure, air–fuel ratio, throttle, ethanol and temperatures. DEV04 replaced the old G-force selection with transmission temperature. It also steadies fast-changing digits for up to 200 ms. Bars, warnings and missing readings still update immediately.

![TRACE showing actual boost, target, recent history, peak and four temperatures](docs/dev05/trace.png)

On TRACE, **3.0 psi** is current boost, **3.2 psi** is the target and **30.0 psi** is an earlier peak. The graph shows the last eight seconds, so the peak can fall outside the visible trace.

| On screen | What it means |
| --- | --- |
| **AFR 14.70** | Lambda 1.00 on the gasoline-equivalent scale. The display uses lambda × 14.7 even on ethanol blends. Select Lambda for the raw ratio. |
| **0 or a negative reading** | A measured zero stays visible. Negative boost indicates vacuum. |
| **`--`** | A value is missing, stale, outside the supported range or unavailable on this setup. Open **Settings → Car & safety → Signal Health** to check the source and age. |
| **OIL PRESS, KNOCK, KR AVG** | These channels remain disabled for both B58 and S58 in DEV05. Expect dashes. The simulator can illustrate them with synthetic data. |

[Dashboard readings](docs/DASHBOARD-TELEMETRY.md) · [Signal reference](docs/SIGNALS.md) · [Engine compatibility](docs/DME-CHANNELS.md)

## Monitor and record

Use **Live view** to inspect current signals, **Thermals** to follow temperature trends and **Fuel & ignition** to compare supported pressure and timing readings. **Sensors** helps explain which sources the car exposes.

![Datalogger with channel presets, RPM, boost and AFR traces, an event marker and saved logs](docs/dev05/log.png)

In **Datalogger**, choose channels before recording. Mark an event to find it later, then review the saved log or export a CSV. **Tune Analyser** shows run observations and data coverage. Display units and AFR preferences leave the underlying recorded values unchanged.

[Explore the recording screen](docs/GALLERY.md#engine-monitoring) · [Settings reference](docs/SETTINGS.md)

## Cluster and HUD

The main dashboard works independently of the instrument cluster and head-up display. Optional displays require a compatible `cluster-render` service and an available display target. Physical visibility, warning priority and factory display restoration still require supervised verification.

![iDrive 7 full-panel preview of TWIN PRO with paired dials](docs/dev05/id7.png)

*TWIN PRO on the optional iDrive 7 panel. The [iDrive 8 gallery](docs/GALLERY.md#cluster-and-hud) shows how much fits in each widget.*

| iDrive 8 · Compact widget | Experimental head-up display |
| :---: | :---: |
| ![RACE PRO with engine data in the Compact widget](docs/dev05/compact.png) | ![TWIN PRO head-up display with speed, boost and temperatures](docs/dev05/hud.png) |

- **iDrive 7** can request a full panel on a compatible target. It needs fresh speed, RPM and a valid gear.
- **iDrive 8** uses a widget. Compact is the default. In menu mode, the widget also needs to be selected in the BMW cluster menu. Size and availability depend on the current cluster layout.
- **HUD** is experimental. Keep optional outputs off until qualified. Do not use experimental overlays on the road.

**Connected but nothing appears?** Open **Settings → Cluster → Diagnostics**. Check the requested display, ownership, last rejection and layer acknowledgements. A working center display or renderer connection cannot confirm visible output. If another app owns the target, leave its session alone.

To release the display, choose **Cluster → Restore factory display** and verify the BMW instruments visually. To pause only HEZIFIED, switch off **Quick settings → HEZIFIED active**. **Stop All** also affects cooperating apps. Optional outputs and controls require fresh authorization after startup or a pause.

[Display requirements](docs/CLUSTER_CAPABILITIES.md) · [Running alongside other apps](docs/COEXISTENCE-033.md) · [Troubleshooting](TROUBLESHOOTING.md)

## Report a problem

While parked, open **Settings → Advanced → Developer & Support**. If the full sidebar is already visible, go straight to **Developer & Support**.

1. Choose **Mark software issue**. If the app restarted, use **Session → Next** to find the earlier session.
2. Photograph **Quick report** for a single-screen summary. For a missing widget, photograph each numbered page of **Cluster report**. Keep the build and session number in frame.
3. Include iDrive 7 or 8, the layout, what you tapped and what you expected. Crop personal information. Keep raw logs, telemetry CSV files and vehicle identifiers private.

The QR code contains a local text summary. No USB stick is needed for a phone report. [Settings and support](docs/GALLERY.md#settings-and-support) · [Export and deletion instructions](docs/DEBUG.md)

## Desktop simulator

Explore the dashboards without connecting to a car. From the repository root, use Python 3 and Node.js to build a desktop preview.

```sh
python3 kit/tools/build.py --preview-only hezified
node tools/simulator/server.js
```

On Windows, use `py` in place of `python3` if needed. After building, you can also open `tools/simulator/Launch-HEZIFIED-Simulator.cmd`. Open the local address printed by the server, select iDrive 7 or 8 and try changing layout, data availability or widget ownership. The preview uses no BMW SDK and cannot be installed on a vehicle. [Simulator guide](tools/simulator/README.md)

<details>
<summary><strong>MGU Store and dependencies</strong></summary>

The planned customer source is **NohesiJake/HEZIFIED** on **stable** after the first approved release. Existing users should keep their current source and avoid adding a duplicate. The designated DEV04 testing branch is `release/0.5.2-candidate`. Verify a publication announcement and separate testing authorization before use.

| Component | Role |
| --- | --- |
| MGU Store, `mgu-python` ≥ 1.0.2 and `mgu-deploy` ≥ 0.3.2 | On-unit source build with a compatible stock SDK donor |
| `mgu-inputgate` ≥ 1.1.0 | Input dependency declared in the application manifest |
| `mgu-render` | Center display rendering and input services |
| `cluster-render` | Optional cluster and HUD output |
| `hezified-cluster-bg` | Experimental iDrive 8 backgrounds, unverified on hardware |
| `mdev-usb` | Optional CSV and software report export |

Keep SDK-linked packages private. For an authorized removal, save needed reports, stop recording, return enabled controls to factory operation, restore and verify the factory display, then pause HEZIFIED. Leave shared dependencies installed.

[MGU Store](https://github.com/robertnisipeanu/mgu-store) · [Source build manifest](mgu-repo.json) · [Release checks](release/CHECKLIST.md)

</details>

<details>
<summary><strong>Advanced features and safeguards</strong></summary>

Depending on the vehicle, available services and explicit permissions, the full menu also covers exhaust and tune options, cooling, steering-wheel shortcuts, lighting, fuel mix, diagnostic sharing and fault codes. HEZIFIED starts active by default. This does not grant permission to operate controls. Fault clearing requires confirmation and fresh stationary, engine-off readings. A missing signal blocks the operation.

[Feature checklist](docs/PARITY.md) · [Compatibility notes](docs/COMPATIBILITY.md) · [DEV05 engineering notes](docs/DEV05.md) · [DEV04 integration record](docs/DEV04-INTEGRATION.md)

</details>

<details>
<summary><strong>Offline validation and build history</strong></summary>

```sh
python3 tools/check_store_source.py
python3 tools/validate.py --full-gallery
node tools/simulator/smoke.js
python3 tools/privacy_check.py
```

The DEV05 desktop checks cover synthetic telemetry, migration, software rendering and simulated recovery. They cannot establish on-unit performance, physical visibility or hardware compatibility.

[DEV03](docs/DEV03.md) · [R02](docs/RELEASE-042.md) · [Earlier engineering review](docs/REPORT-033.md)

</details>

## Credits and licenses

HEZIFIED is an independent project derived from [Queensland Motorsport](https://github.com/schnimo/qm-apps) and the MGU App Kit. BMW does not endorse this project.

[License](LICENSE) · [Kit license](kit/LICENSE) · [Attribution](ATTRIBUTION.md) · [Third-party notices](THIRD_PARTY_NOTICES.md) · [Upstream review](docs/UPSTREAM-033.md)
