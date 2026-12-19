# Architecture

HEZIFIED derives from Queensland Motorsport 1.1.5 and incorporates applicable changes through 1.1.8. Its independent visuals use native canvas/recorder routines. The optional HTML viewers run separately on the desktop.

| Layer | Source and role |
| --- | --- |
| Discovery/build | `mgu-repo.json`, `apps/hezified/app.json`, `kit/tools/build.py`; the manifest defines app identity, HMI targets, screens, dependencies, 16 signal groups, settings and DME/vehicle scaling. The SDK-backed build links OAP and generates RHMI resources; `--preview-only` stages the PC emulator. |
| Startup/runtime | `kit/runtime/mgu.js:run`/`runInner` initializes the OAP runtime, settings, display, SafeBoot and Panic callbacks, then calls `main.js`'s `mgu.run({start(ctx)})` implementation. |
| Signals and validity | `main.js` subscribes to SOME/IP, polls supported signals and DME values, checks plausibility/range/freshness, applies config scaling, units and availability. `qm_freshness.js` tracks source, monotonic age and validity. `kit/runtime/engine.js`, `dids.js`, `car.js`, `twin_dme.js` implement shared logic. Synthetic fixtures stay in desktop tools. Production has no demo fallback. |
| Diagnostic transport | `kit/runtime/diag.js`, `diaglink.js`, `qm_guard.js`, `qm_share.js` and condition guard. Requests remain restricted to the source allowlists and feature adapters; vehicle capabilities are never established by the PC emulator. |
| Rendering | `main.js:render`, `hezified_layout.js:drawQm`, `qm_dash.js`, `qm_mglass.js` and `qm_mstyle.js` produce native recorder primitives. `kit/runtime/display.js` manages geometry, page chrome, focus, input and software/native renderer. `qm_motion.js` handles instant navigation and `qm_hold.js` steadies numerical displays without holding gauge geometry. |
| User controls | `main.js` registers page buttons, tabs, settings, tap and steering shortcuts. `qm_settings.js` organizes the saved choices, `qm_side.js` exposes page rail and Settings. `kit/runtime/mgu.js:Settings` writes per-app settings/history atomically. The legacy internal preference key `playLayout` persists across the final display-name change. |
| Feature modules | `controller.js`, `auto.js`, `tune.js`, `real_adapters.js` provide exhaust/tune; `qm_faults.js` diagnostics; `qm_ambient.js`, `qm_cabin.js`, `qm_lights.js`, `qm_music.js`, `strobe.js` lighting; `qm_live.js` engine illustration. |
| Recording and analysis | `qm_logger.js` records CSV at up to 10 Hz with selected channels and marks; `qm_pull.js` grades pulls and best-run ghost; `qm_tune.js` analyzes, `tools/analyze_log.py` offers additional offline CSV analysis. |
| Instrument displays | `qm_cluster.js` handles target discovery, ID7 vs ID8, layer creation, differential bitmap upload, popups/watchdog/claims and HUD. `qm_theme7.js` retains three upstream panels; `hezified_layout.js:drawPanel7` and `drawWidget` implement new options. `cluster_render_client.js` is the retained MPL client. |
| Guarded lifecycle | `qm_safe.js`, kit SafeBoot, `qm_save.js`, `onPanic`, `qm_share.js`, sleep guard and renderer target cleanup retain the upstream protections. Full process shutdown and real vehicle sleep behavior remain vehicle-qualification items. |

## Page map

Main tabs, side rail or next/previous buttons: **Dash → Exhaust & Tune (including Lights and Light Music) → Live View (Turbo and Port) → Thermals → Fuel & Ignition → Datalogger → Tune Analyser → Fault Codes → Fuel Mix** when its option is enabled. Settings exposes Quick settings, Appearance, Screen & units, Exhaust/Tune, Steering, Live View, Gauges, Page Tiles, Cluster, HUD, Boost light, Cabin light, Light show, Recording, Fuel mix, Car & safety, System and About. Original advanced settings are still accessible. The actual controller and HMI back/close behavior requires MGU testing.

The PC `hu-stub` runs the real entry point, settings class and drawing code. It intentionally reports missing vehicle proxies. Deterministic renders call the same layout modules with synthetic values rather than spoofing live signals. `tools/feature_inventory.py` and `tools/validate.py` inspect the manifest and the pinned source contract.
