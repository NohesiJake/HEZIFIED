# HEZIFIED

## Testing 0.4.2

The 0.4.2 candidate is available for offline review. Keep your current source until the first customer release is announced. Look for **0.4.2-R02** in Settings → About HEZIFIED or System Health. [Phone feedback guide](docs/RELEASE-042.md). The dashboard uses vehicle data only. No demo setting or session change is needed.

## Set up the customer source once after launch

With the car parked and MGU Store online, open **Sources → Add source**. Enter `NohesiJake/HEZIFIED`, then choose **Branch → stable**. Check that HEZIFIED and the announced version appear before selecting **Install**.

Already using a beta? Keep the app installed. Back up settings and reports first. An explicit development branch stays selected. After the first migration is confirmed on a test unit and announced, open **Sources**, select the old HEZIFIED repository entry and remove the source only. Add the same repository again with **Branch → stable**. The reviewed Store offers channel selection during setup. Do this once and keep a single HEZIFIED source. Stop if offered a second app, an older version or an uninstall prompt. Keep shared components installed.

## Update

Leave the source on **stable**. Select **Installed → HEZIFIED → Update** when offered. If needed, use **Settings → Check now**. Follow the Store's restart prompt while parked and confirm your saved layout, settings and version afterward. The Store compares numeric versions. Rebuilding the same version may not trigger an update.

## First launch

Open **Settings → Getting started** while parked. Choose **Appearance** for layouts, colors and driver profiles. Dashes indicate missing data. Use **System Health → Signal Health** to check availability. The optional cluster and HUD need a compatible cluster-render service. The middle screen works independently. Verify your settings after every upgrade. Re-enable optional outputs only if needed and separately authorized.

## If an update fails

Leave HEZIFIED installed. Check that the Store is online, that the branch is **stable**, and that the announced version and dependencies are available. If the previous version still opens, keep it and preserve its settings. Save the Store error text and build number without including personal details. Use **Settings → Developer & Support → Quick Report** when the app opens. Stop if a second tile appears, a dependency is missing or saved preferences disappear. Contact support before retrying. A source change does not restore an older version. Do not downgrade, reset settings or uninstall as a shortcut.

## Stationary qualification

Confirm a compatible MGU Store, stock SDK donor, dependencies and recovery route first. Record the previously installed version and treat any missing settings or duplicate tile as a failed upgrade. Verify the original BMW display and warning priority before enabling optional outputs. See the [display checklist](docs/HARDWARE-033.md) for separate ID7 and ID8 tests.

Stop if a warning is obscured, the display freezes or factory content fails to return. Use **Settings → Cluster → Restore factory display** and **Settings → System → HEZIFIED active → Off**. Confirm the physical result. Do not drive with an impaired display.
