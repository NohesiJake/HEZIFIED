# HEZIFIED v0.3.3-beta and Queensland Motorsport

## What the driver can rely on

HEZIFIED and Queensland have different app identities. They still use the same display services, diagnostic gateway and global Stop All mechanism. A second app can be running after its screen closes. Concurrent display ownership, diagnostic work and actuator control have **no hardware qualification** in this build.

To give up HEZIFIED output, use **Cluster → Restore factory display**, then **Quick settings → HEZIFIED active → Off**. Check the physical displays. This releases HEZIFIED requests only. A peer may still be drawing or a BMW function may have priority. Leave any shared hold intact. **Stop All** and its resume control affect participating apps globally.

With an occupied display or **OBD shared**, leave the competing feature off and check **System Health** or **Cluster → Diagnostics**. Allow the current operation to finish. Avoid repeated ownership requests. A screenshot alone cannot identify the responsible process. See [the parked hardware checklist](HARDWARE-033.md) for separate tests.

## Evidence and identity

This review compares the HEZIFIED staged sources with the Queensland [1.1.8 manifest](https://github.com/schnimo/qm-apps/blob/b294426c20adce0ac29802c72cec14c031d1bcef/apps/qm_motorsport/app.json), its [application code](https://github.com/schnimo/qm-apps/blob/b294426c20adce0ac29802c72cec14c031d1bcef/apps/qm_motorsport/main.js) and the [1.1.11 changes](https://github.com/schnimo/qm-apps/compare/b294426c20adce0ac29802c72cec14c031d1bcef...744941f926235fcbfe47e16be1e668b95e77bd47). The latter include changes to cluster handback, themes and ambient diagnostics. They preserve the distinct app ID and shared guard model. See [the upstream review](UPSTREAM-033.md) for versions and renderer contracts. The installed Queensland version and vehicle service versions were not determined by this offline test.

| Scope | HEZIFIED | Queensland or common resource |
| --- | --- | --- |
| App and log identity | `hezified`, `HZ01`, HEZIFIED title and vendor | `qm_motorsport`, `QM01`, Queensland Motorsport. These four-character IDs identify logging, not display ownership. |
| Registration | `kit/tools/build.py` derives UUIDs from app ID plus purpose. HEZIFIED passes its ID to `ClusterRender` and `HudClaim`. | Queensland passes its own ID. The kit's optional home widget has an app-derived UUID. The cluster widget is a separate renderer target. Matching RHMI component IDs are local to the app. |
| Preferences and caches | `kit/runtime/mgu.js` uses the application's `data` directory. `settings.json`, `settings-history.json`, `safeboot.json`, `engine.json`, `twin_dme.json`, `car-tz.json` and `logs/` are app-relative. | The names may recur in a different app root. If the data directory is absent the kit falls back to the process working directory. Separate roots and working directories are required for isolation. No cross-app migration or peer file cleanup. |
| Temporary files | Frame directory `/tmp/mgu-frames-<id>-<uid>`, local RHMI resources and app-relative temporary writes. | `/tmp/mgu-car-tz.json` is a shared kit clock hint. The kit also uses shared temporary locations for coordinated holds and claims. |
| Logs and exports | `hezified.log`, local `software-debug/` history and reports, `hezified-beta-feedback.json`, USB `HEZIFIED_logs/` and `HEZIFIED_DEBUG/`. | Queensland [exports to `QM_logs/`](https://github.com/schnimo/qm-apps/blob/b294426c20adce0ac29802c72cec14c031d1bcef/apps/qm_motorsport/qm_logger.js). The USB mount and writable request service are shared. Use one export at a time. The ordinary log and telemetry CSV are separate from software reports. |
| Old climate overlay | `qm_strip.cleanup(log, ctx.spec.id)` limits live PNG removal to the supplied ID and slot cleanup to exact app matches. | Queensland's [historical cleanup](https://github.com/schnimo/qm-apps/blob/b294426c20adce0ac29802c72cec14c031d1bcef/apps/qm_motorsport/qm_strip.js) can also match names. HEZIFIED ignores lookalike titles and leaves unidentified slots untouched. The retained cleanup runs only on scheduled active checks. |
| Process and service state | Timers, events, command counters, image caches, `qm_share` module state and settings grants are local to the app instance. The settings wrapper is associated with the settings object. | Separate app processes still share system services, input routing, display capacity, engine units and actuators. Reusing one Node module cache or one diagnostic prototype for two apps inside a test would conflate state. |

## Inherited identifiers

| Class | Treatment |
| --- | --- |
| A · Shared protocol | Preserve kit panic flags, common HUD directory, service sockets, renderer target and event names, USB mount protocol, input and vehicle interfaces, clock hint and sleep guards. Renaming these could defeat coordination. |
| B · Compatibility | Keep `qm_*.js` module paths, internal `QM` symbols, the local `_qmShare` prototype guard, `qm_gold` and `qm_msport` theme keys, saved setting names, scanner environment overrides, historic comments and diagnostic text. A text label alone does not register a service or grant ownership. |
| C · Attribution | Preserve the Queensland, kit and other upstream credits in `apps/hezified/NOTICE`, licenses and `THIRD_PARTY_NOTICES.md`. |
| D · Private app data | Use the HEZIFIED manifest, log ID, UUID seed, renderer client, claims, app-specific frame path, output directories, feature grants and debug history listed above. |
| E · Accidental collisions | Reusing a peer ID for registration, deleting a peer's climate slot by title or exporting into the peer's log directory would collide. This checkout already scopes those paths. The tests guard them. No additional private file or registration collision was verified. Shared service contention remains possible. |

## Display handback and recovery

`qm_cluster.js` tracks layers within its own renderer connection. A layer number is meaningful in that connection. HEZIFIED drops its own layers and HUD claim on suspension. Recovery waits for current target state and respects blocked targets, factory priority, held states, failure limits and competing claims. Reconnection needs current renderer information. A menu offer, a submitted frame, an acknowledgement and a visible result are different observations.

The renderer's `none` means no holder reported. `stock` denotes factory priority, `foreign` an external holder and `us` the renderer service. The service token cannot prove which client is drawing. An unrecognized holder is unsafe to interpret as free. The shared `/dev/shm/mgu-hud/` claim files are advisory. A holder refreshes its own record every two seconds. Other fresh records count for less than six seconds. Simultaneous starts, missing files or inaccessible storage can defeat detection. A released claim cannot force the car or another client to change its display.

## OBD sharing and Stop All

The [Queensland share wrapper](https://github.com/schnimo/qm-apps/blob/b294426c20adce0ac29802c72cec14c031d1bcef/apps/qm_motorsport/qm_share.js) and HEZIFIED's `qm_share.js` observe local diagnostic outcomes. Two independent clients polling the same gateway can cause busy, missing or slow replies. Those symptoms also have other causes. A manually forced sharing mode can show the indicator without a collision.

- Auto mode counts three events in a 20-second window. Gateway busy events, missing or busy engine responses and engine waits over 1,500 ms can contribute. The wrapper excludes engine response misses during a sleep hold. Auto sharing ends after more than 60 seconds without another event.
- Shared reads use a 300 ms gap, yield to commands, set retries to zero and limit the call timeout to 1,500 ms. The physical read timeout is capped at 1,000 ms. This reduces pressure without establishing a cross-app lock or permission to run parallel diagnostics.
- Queensland's manifest defaults `obdStopOthers` on. HEZIFIED retains the setting but masks it off until an explicit user selection while active. A pause revokes that grant. With permission, an active app can request a global hold while sharing and continue its own reduced work. HEZIFIED only automatically releases an OBD hold it recorded as its own when the current winning flag still names HEZIFIED and the condition ends.
- `kit/runtime/panic.js` reads the newest `/tmp/mgu-panic-<id>.json` across participating apps. A newer global resume can override an older hold. This is a last-writer protocol, without per-owner reference counting. The watch callback observes changes of the on/off bit. A change in the winning ID alone may not deliver a new callback.
- HEZIFIED's ordinary pause and shutdown do not issue global resume. A pre-existing hold, including one HEZIFIED already placed, can therefore outlast a pause or exit. The inactive periodic check does nothing. An explicit global button still has global scope. Do not use it to isolate the apps.

## Activity, privacy and test limits

`kit/runtime/hezified_session.js` masks optional grants at launch and after a pause. The active preference and presentation choices are distinct from those grants. `main.js` stops optional polling and recording, suspends its display client, drops live subscriptions, invalidates old callbacks and clears live data when paused. Settings, safety and sleep observers, the local UI and dormant checks can remain. Shutdown closes owned work. Reactivation needs fresh readings and explicit grants for optional outputs. It cannot reverse an already accepted vehicle command or certify physical restoration.

The live software checkpoint uses current renderer state even if an older debug session is selected for review. History still describes that earlier session. Debug reports use a restricted field set. The ordinary kit log, running-apps screen and data logger have different content. USB software export requires an active production session and explicit action. No real drive or vehicle was used.

Run these Node tests from the repository against a staged offline preview. Replace `dist/hezified` with the stage path if needed.

- `node tests/test_coexistence.js dist/hezified` uses a production-shaped HEZIFIED context, independent temporary peer files, the real kit claim and panic code, two isolated diagnostic wrappers, fake busy replies and a mocked overlay socket. It checks peer preservation across pause, resume and shutdown, report privacy, inactive display state and USB eligibility. It attempts no network connection.
- `node tests/test_activity_cycles.js dist/hezified` exercises repeated service activation, subscription generations and shutdown. `node tests/test_displays.js dist/hezified` covers renderer state transitions and blocked targets.
- `node tests/test_debug.js dist/hezified` and `node tests/test_debug_menu.js dist/hezified` cover report storage, redaction, mock USB and menu behavior.

The peer fixture does not run a second installed app. It cannot establish actual gateway load, clock alignment, scheduling fairness, display priority on a particular vehicle, or safe concurrent control.
