# HEZIFIED desktop simulator

Windows: run Launch-HEZIFIED-Simulator.cmd. In a repository checkout first run python kit/tools/build.py --preview-only hezified. The standalone simulator package has an already-staged software runtime, so it only needs the existing Node.js installation. The launcher opens a local browser window. If it prints a URL without opening the browser, open that loopback URL.

## Offline DEV04 readings

Select **Main dashboard** and choose **Synthetic DME**. The default is unqualified with no oil pressure or knock data. Try SET, CLR, positive mean, Stale and Missing on any layout. SET is a sampled condition. The signed mean is shown in degrees. A zero mean cannot rule out retard on one cylinder. These synthetic display examples never authorize a query. Both B58 and S58 profiles are disabled in production.

**High boost** uses 54.9 psi with a target of 55.4 psi. **Boost scale** changes the displayed range up to 80 psi. Pro dials keep their independent scale menu. Switching to metric preserves the physical range. Clear a numeric input to simulate a missing field. Reset returns to USA, AFR, 37 psi and unqualified DME.

Choose **VECTOR** or **HALO** for the four-position designer. Use Street, Track, Engine or Turbo, then choose the readings at A through D. Gauge colors, display units, RPM scale and upper markers are independent per layout. The marker is a visual percentage of the gauge range. The HUD retains its compact presentation. Reset design restores the selected layout. Browser edits last for this session. Use Driver profiles in the application to save a design.

The simulator opens on RACE PRO. Choose **TWIN PRO** for the dual analog design. **Gauge theme** changes the face. Expand **Instrument scales, colors and side slots** to edit each layout. **Design reference**, **42.5 PSI demo** and **Shift lights** are simulated presets. The red sector setting only paints the scale. The independent shift warning retains its own threshold.

Pick a layout, surface, units, contrast and accent. Choose either gauge slot, display profile and the TRACE channel. Scenarios animate acceleration and gear changes, or set static cold, idle, normal, high-RPM, warning, missing, stale, disconnected or recovered states. Every numeric input is editable and uses the selected display units. Pause motion before changing a value. Save PNG exports the current native bitmap, Fullscreen expands the preview and Reset restores the reference state. Startup sweep is decorative and leaves the data visible.

RACE PRO and TWIN PRO have eight gauge themes. Expand **Instrument scales, colors and side slots** for independent settings. **Custom RGB colors** accepts a color picker or a six-digit hex value on the desktop. Each layout retains its overrides until reset or the page closes. Dark selections may be lightened for readability. Alerts retain their original colors and priority.

## Renderer simulation

**G80 M3** loads the iDrive 8 Compact TWIN PRO widget with no reported holder and unknown widget selection. **X3** loads the iDrive 7 TWIN PRO panel with the renderer connected and no target event. These presets reconstruct symptoms using synthetic readings. Neither identifies a hardware cause. The dashboard remains viewable independently. Choose **Main dashboard** to examine the parked readings, then return to the widget or panel.

* Change **Platform** to switch the cluster preview between the ID7 panel and the ID8 widget. **Display** can also choose the platform. HUD artwork uses the same logical bitmap on both profiles.
* On the G80 preset, try **Unselected** to simulate a parked offer. Set **Selected** to test selection without a shown event. Select **All layers shown** to supply simulated acknowledgements. **Missing layer acknowledgement** withholds one of three panel layers or the sole widget or HUD layer.
* Use **Target and layers** to simulate another holder, factory priority, malformed dimensions, an unknown owner, refusal or suspension. **Reconnect renderer** steps through disconnection, discovery and a fresh response from the current settings. It preserves the selected hold, owner, HUD and peer conditions.
* **Simulated apps** distinguishes HEZIFIED alone, an idle Queensland Motorsport peer and a second client using the same target. The last case models suspension under a shared renderer. The simulator never starts the peer or infers an app identity from a holder token.
* Select **Head-up display** to toggle HUD availability. **Missing telemetry**, **Invalid signals**, **Stale telemetry** and **Disconnect** affect readings independently of the renderer connection. Missing valid core data blocks the ID7 full panel. **Recovery** restores synthetic telemetry. **Reset simulator** clears both telemetry and transport overrides.

The status bar reports the modeled target and acknowledged layer count. A blocked surface displays a simulation notice instead of the previous frame. PNGs exported from the interface carry a SIM label. These synthetic reports do not establish visibility on either car.

The renderer uses HEZIFIED's staged qm_dash, hezified_layout, qm_cluster and kit code. Staged hz_cluster_diag classifies ownership and panel core data. The desktop models events without opening a renderer socket. The ID7 composite is three native software layers. ID8 dimensions are native widget bitmaps and actual factory masking and HUD optics remain hardware qualification items. The server binds to 127.0.0.1 and only accepts simulation fields. No vehicle, SDK, external API or additional dependencies are needed.

Use Stop simulator or close its console with Ctrl+C when finished. Keep the simulator package on the desktop. It is a software review artifact.

Automated checks: node tools/simulator/smoke.js. Optional browser smoke: node tools/simulator/browser-smoke.js PATH_TO_EXISTING_CHROME.
