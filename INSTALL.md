# HEZIFIED

## Testing 0.4.0

The 0.4.0 candidate is available for offline review. Keep your current source until the first customer release is announced. Verify the revision in **Settings → Developer & Support**. The dashboard uses vehicle data only. No demo setting or session change is needed.

## Set up the customer source once after launch

With the car parked and MGU Store online, open **Sources → Add source**. Enter `NohesiJake/HEZIFIED`, then choose **Branch → stable**. Check that HEZIFIED and the announced version appear before selecting **Install**.

Already using a beta? Keep the app installed. Back up settings and reports first. An explicit development branch stays selected. After the first migration is confirmed on a test unit and announced, open **Sources**, select the old HEZIFIED repository entry and remove the source only. Add the same repository again with **Branch → stable**. The reviewed Store offers channel selection during setup. Do this once and keep a single HEZIFIED source. Stop if offered a second app, an older version or an uninstall prompt. Keep shared components installed.

## Update

Leave the source on **stable**. Select **Installed → HEZIFIED → Update** when offered. If needed, use **Settings → Check now**. Follow the Store's restart prompt while parked and confirm your saved layout, settings and version afterward. The Store compares numeric versions. Rebuilding the same version may not trigger an update.

## Stationary qualification

Confirm a compatible MGU Store, stock SDK donor, dependencies and recovery route first. Record the previously installed version and treat any missing settings or duplicate tile as a failed upgrade. Verify the original BMW display and warning priority before enabling optional outputs. See the [display checklist](docs/HARDWARE-033.md) for separate ID7 and ID8 tests.

Stop if a warning is obscured, the display freezes or factory content fails to return. Use **Settings → Cluster → Restore factory display** and **Settings → System → HEZIFIED active → Off**. Confirm the physical result. Do not drive with an impaired display.
