# HEZIFIED desktop simulator

Windows: run Launch-HEZIFIED-Simulator.cmd. In a repository checkout first run python kit/tools/build.py --preview-only hezified. The standalone simulator package has an already-staged software runtime, so it only needs the existing Node.js installation. The launcher opens a local browser window. If it prints a URL without opening the browser, open that loopback URL.

The simulator opens on RACE PRO. Choose **TWIN PRO** for the dual analog design. **Gauge theme** changes the face. Expand **Instrument scales, needle and remaining side slots** to edit each layout. **Design reference**, **42.5 PSI demo** and **Shift lights** are simulated presets. The red sector setting only paints the scale. The independent shift warning retains its own threshold.

Pick a layout, surface, units, contrast and accent. Choose either gauge slot, display profile and the TRACE channel. Scenarios animate acceleration and gear changes, or set static cold, idle, normal, high-RPM, warning, missing, stale, disconnected or recovered states. Every numeric input is editable and uses the selected display units. Pause motion before changing a value. Save PNG exports the current native bitmap, Fullscreen expands the preview and Reset restores the reference state. Startup sweep is decorative and leaves the data visible.

RACE PRO and TWIN PRO have eight gauge themes. Expand **Instrument scales, colors and side slots** for independent settings. **Custom RGB colors** accepts a color picker or a six-digit hex value on the desktop. Each layout retains its overrides until reset or the page closes. Dark selections may be lightened for readability. Alerts retain their original colors and priority.

The renderer uses HEZIFIED's staged qm_dash, hezified_layout, qm_cluster and kit code. The ID7 composite is three native software layers. ID8 dimensions are native widget bitmaps; actual factory masking and HUD optics remain hardware qualification items. The server binds to 127.0.0.1 and only accepts simulation fields. No vehicle, SDK, external API or additional dependencies are needed.

Use Stop simulator or close its console with Ctrl+C when finished. Keep the simulator package on the desktop. It is a software review artifact.

Automated checks: node tools/simulator/smoke.js. Optional browser smoke: node tools/simulator/browser-smoke.js PATH_TO_EXISTING_CHROME.
