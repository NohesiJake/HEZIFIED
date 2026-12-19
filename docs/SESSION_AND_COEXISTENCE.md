# DEV04 session behavior

Production uses available vehicle signals. Pause HEZIFIED to release its requests. Stop All affects cooperating applications. Optional controls require a new grant after launch or pause. Safe mode and unreadable settings leave the application inactive. Retired demo and vehicleSession values are removed on migration. Only the offline desktop simulator uses synthetic fixtures. See [DEV04](DEV04-INTEGRATION.md) and [support](DEBUG.md).

## Historical session design

The earlier isolation and recovery instructions below do not apply to DEV04.

### Session isolation and coexistence

## Session contract

The selected launch mode is immutable for the process. vehicleSession defaults to isolated and the existing demo choice retains all three original values. Vehicle mode requires an explicit saved vehicleSession=vehicle and a valid demo choice (auto or off). Safe boot and corrupt configuration select isolation. Changes to either preference select the next launch. The active mode stays visible in the dashboard and Diagnostics settings group, including a pending restart indication.

The kit selects the session before requiring its real signal module, starting the car clock subscription, creating shared panic state or opening display transports. Isolated mode uses a transport object with no reference to any native service. It forces the app's own RHMI software drawing path. The main app gates the background watches, diagnostic initialization, DME identification, read scheduler, wheel, statistics, cluster, HUD, cabin, ambient and shared cleanup paths. The local stop control cannot publish a shared panic flag. Fault scanning and lamp operations are disabled, and local recordings use isolated-demo/logs. USB export returns a local-only message. The SDK still manages the app's ordinary RHMI and lifecycle channels. The platform-internal donor behavior has no hardware evidence yet.

A vehicle session reads actual available telemetry only. Saved activation preferences are retained, but the effective state of arm, tuner, wheel shortcut, drive link, light-show enable, cluster/HUD/popups, cabin/boost lights, shared OBD stop, auto-recording and statistics is inactive until explicitly changed by the user in that session. Normal diagnostic service allowlists, sleep, mode handback, factory display ownership and parked-light limits remain in the original guarded modules. Live-mode qualification must verify those safeguards on the actual hardware.

The automated isolated path exercises persisted enabled controls, page changes, next-launch settings, feedback export and shutdown. It traps real network sockets, HTTPS and native module loads. It observed zero attempted external calls, zero real/simulated transport requests and zero subscriptions, with all three tracked main timers released. The test drives the application and display runtime through the host stub; it does not run BMW's SDK.

## Source comparison with Queensland Motorsport

Pinned upstream Queensland Motorsport 1.1.8 b294426c20adce0ac29802c72cec14c031d1bcef. [Upstream source](https://github.com/schnimo/qm-apps/commit/b294426c20adce0ac29802c72cec14c031d1bcef).

Resource | Queensland Motorsport | HEZIFIED | Assessment
---|---|---|---
App / logging | qm_motorsport / QM01 | hezified / HZ01 | Distinct
App data and settings | Own app directory/data/settings.json | Own app directory/data/settings.json plus isolated-demo data | Platform separation from IDs, hardware unverified
Local frame cache | App-id and UID names | App-id and UID names | Distinct by app id
USB exports | QM_logs | HEZIFIED_logs | Distinct folders, shared USB service in live mode
Cluster ownership | qm_motorsport client id | Installed app id from ctx.spec.id | Separate clients, same renderer and factory targets
ID8 backgrounds | qm-cluster-bg | hezified-cluster-bg | Distinct tool and target/scene identifiers, shared renderer
Input and rendering | mgu-inputgate >=1.1.0 and compatible renderer | Same required dependency, optional cluster-render | Shared dependencies
Diagnostics | Own gateway requests and OBD sharing | Same guarded transport policy in live sessions | Same physical ECU/gateway, possible contention
Stop all | Kit shared panic flags | Local panic in isolation, shared panic in vehicle mode | Live state intentionally affects peers
HUD | Kit HUD claim mechanism | Same in vehicle mode | Shared priority and restoration, hardware pending
Cabin/exhaust/tuning | Vehicle actuators and engine unit | Same feature families | Competing commands possible with simultaneous active control

Neither application was modified or installed for this comparison. ID separation alone cannot qualify concurrent live operation. Traffic sharing is based on observed busy/late responses and does not establish exclusive ownership of a DME or actuator. Both applications may attempt to use the same renderer target, shared Stop all state, gateway, input gate and USB service. A shared tool removal or renderer restart may affect both. Keep the first qualification on one active vehicle session and separately verify any concurrent configuration before using it. The isolated session avoids HEZIFIED's real traffic and shared control claims, but the native HMI lifecycle and actual installation still require testing.

## Recovery and feedback

The software-capable Support page and Diagnostics settings group show the active session, build label, layout, profile, availability, aggregate freshness, bounded error categories and rendering timing. The generic Save local beta feedback action writes hezified-beta-feedback.json to this session's application data directory. It exports only version/build, allowlisted configuration choices, aggregate status counts, safe error categories and timing; no raw log, signal values, vehicle identifier or account data. It never uploads. The exact Git commit is in the development report and the Store branch revision.

Use the supported Store rollback/removal flow. Preserve settings and local files before any separately authorized update. The previous v0.3.0 branch and artifacts are immutable recovery references. A removed application may still share dependencies with another app; verify the Store's actual removal and restoration before relying on coexistence.
