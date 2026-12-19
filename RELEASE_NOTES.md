# HEZIFIED release notes

## 0.5.4-DEV06 local engineering preview

- Added 23 source-qualified powertrain measurements with category filters, six-gauge pages, shared logger choices, held preferences and frozen CSV columns. Air mass, bank 1 trims and commanded mixture can refresh outside Sensors.
- Kept requested and measured boost separate. Marked calculated MAP, separated pressure and temperature sources and clarified unavailable engine ethanol. Unqualified oil pressure, knock and external controller bindings remain disabled.
- Refreshed displayed cluster mixture after center-page changes and preserved the popup retry budget during menu ownership. Separated renderer status and current versus historical settings corrections.
- Added parked GitHub drafts, filtered diagnostic and recording previews, local copies, optional relay receipts and cancellation handling. Uploads remain disabled.
- Raised the numeric version above the four prior testing builds. Included DEV05 in the frozen reference, migration and recovery checks.

See [engineering evidence](docs/DEV06.md), [coverage](docs/DEV06-POWERTRAIN.md), [support privacy](docs/DEV06-SUPPORT.md) and [qualification](BETA_TEST_PLAN.md).

## 0.5.3-DEV05 · local preview

- Improved Quick settings, Advanced navigation, history, storage recovery and parked editing guidance.
- Fixed stale paused traces, missing status on two faces, contrast and deterministic Cluster sorting.
- Report delayed renderer writes, cancel late cabin discovery, filter identifying startup text and optimize desktop canvas drawing.
- Freeze distributed 0.5.2-DEV04, test direct migration and update the offline simulator and gallery.

See [engineering notes](docs/DEV05.md) and the [stationary checklist](BETA_TEST_PLAN.md). No general release or installation is authorized.

## 0.5.2-DEV04 · historical development notes

All twelve full dashboards now carry the essential engine readings. The Pro dials have larger numbers. Six layouts recover numerical peak power and torque. Bars and warning states follow the current reading while continuous digits settle for up to 200 ms. USA units and gasoline-equivalent AFR remain the defaults. Saved metric settings, profiles, custom ranges and warning thresholds remain in force.

The dashboard acceleration meter is retired. Former axis assignments open as transmission temperature. Existing logs and passive measurements remain usable. Oil pressure, knock status and mean knock retard are unavailable until independently qualified. See [the integration record](docs/DEV04-INTEGRATION.md) for limitations and the [updated dashboard gallery](docs/screenshots/compare.png) for synthetic examples.

Keep existing sources and installations unchanged. The entries below document earlier builds.

# 0.5.1-DEV03 review candidate

Clear All requires fresh zero speed and RPM. Unreadable settings leave the app inactive and preserve the original file. ID7 image updates respect shared bandwidth independently of video limits. Recurring renderer faults now stop automatic retries. A failed rescan labels older results, and a partial backup can be retried after space is available. See [scope and qualification](docs/DEV03.md).

# 0.5.0-DEV02 distributed for supervised testing, now on hold

Adds conditional engine observations on Sensors, tighter pressure handling, configurable Vector and Halo scales, per-layout lighting and theme settings, saved profile migration and simulator controls. USA defaults include gasoline-equivalent AFR. Data availability depends on the ECU. No production demo or new vehicle permissions. See INSTALL.md for the customer update path after qualification. Earlier instructions are historical.

# HEZIFIED 0.3.3-beta

## Build 0.3.3-beta.2

- Turbo and Fuel use the same temperature interval conversion. Air charge differences use percentage points. RPM and sample validity gate the comparison.
- Datalogger follows the dashboard units. Saved data keeps its original precision and units. Sensors also follows the selected torque and power units.
- Visible Sensors rows share the existing read loop. The dashboard rotates pressure, ethanol, boost control, throttle, lambda and intake reads. Timeouts, rejection handling and stale limits remain in force.
- A selected engine ethanol channel uses existing qualified engine sources independently of port injection. Port injector duty still requires a separate source.
- Support distinguishes center display GPU availability from cluster output and reports off, waiting, blocked and acknowledged states. The ID7 dashboard inset and ID8 side rail now have direct title-position regression checks.

Both builds use Store version 0.3.3. Check the build revision in Developer & Support. Hardware verification remains pending.

## Earlier build

Build **0.3.3-beta.1** on `development/v0.3.3` corrects a reproducible ID7 renderer ownership mismatch. It adds [Cluster Diagnostics](docs/DEBUG.md), stale-signal handback and phase timing. The prior Sensors exception and long frame remain unattributed. The previous branch `development/v0.3.2` remains at `65a4976`.

This is an offline-tested development candidate. [Store upgrade](INSTALL.md), actual visibility, warnings and restoration require a separately authorized stationary retest.

# HEZIFIED 0.3.2-beta

Qualification candidate on `development/v0.3.2`. The Store version is `0.3.2`. The fallback is `development/v0.3.1` at `6afaf4a127d032d5148395b744d90d927bea25a1`.

- RACE PRO and TWIN PRO bring the total to ten. Each supports Phantom Blue, Motorsport Yellow, Crimson Red, Midnight Purple, Acid Green, Arctic White, Racing Orange and Neon Pink. Adjust visual scales, foreground and background colors and eight side readings separately for each layout.
- Build 0.3.2-beta.2 adds **Settings → Developer & Support**. See the [software report guide](docs/DEBUG.md). Crash detection is best effort. An interrupted session can also result from lost power. No automatic uploads.
- The numeric Store version is unchanged from the first 0.3.2-beta checkpoint. Verify the selected commit and build revision. A same-version Store upgrade remains unverified.
- Use Settings → Quick settings → Dashboard layout, then Appearance. Compact widgets reduce secondary readings. Numeric speed and RPM remain visible beyond the dial range. An unavailable signal shows dashes. The startup sweep runs on the bezel so that actual needle angles stay valid.
- All 149 earlier settings and 586 choices remain. There are 191 settings, 1,116 choices, 111 numeric steps, 16 signal groups and 21 logger channels. No new diagnostic identifiers or vehicle control commands were added.
- Desktop presets include the supplied visual reference, a synthetic 42.5 PSI pull and shift lights. The existing high-boost warning remains visible.
- New installations default to isolated demo. Check the saved session before an upgrade. No installation or vehicle qualification has occurred. Use the [stationary plan](BETA_TEST_PLAN.md) only under separate owner authorization.

## Previous 0.3.1-beta

Development release for pre-hardware review. Based on verified 5664d4b676ec6678a80839528f59f8b0e22c6a97. Eight original designs, all 146 original settings and 582 choices are preserved. The three added settings (session mode, reduced motion, feedback export) bring totals to 149 settings and 586 choices. Sixteen signal groups and 21 logger channels are unchanged.

- Dedicated isolated first launch and per-session explicit vehicle activation.
- Desktop interactive simulator with native dashboard, ID7, four ID8 widget previews and HUD.
- Decorative startup illumination and reduced motion.
- Local diagnostics and allowlisted feedback export; bounded main timers.
- Accelerated offline endurance and visual comparison with v0.3.0.

Offline qualification only. Actual head-unit Store discovery/build, installed runtime, telemetry calibration, actuator behavior, factory warning visibility, restoration and sleep remain unverified. Read docs/SESSION_AND_COEXISTENCE.md and docs/STORE.md before separately authorized stationary qualification.
