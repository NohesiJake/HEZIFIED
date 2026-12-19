# HEZIFIED updates

**0.5.2-DEV04 is a supervised testing candidate.** The dedicated testing source is NohesiJake/HEZIFIED on `release/0.5.2-candidate`. Wait for confirmation of the published commit and separate testing instructions. This source does not authorize installation or vehicle access. The 0.5.1-DEV03 testing branch remains frozen at a768824.

**Existing customers should keep their current source.** The first stable customer release is pending. Do not switch to stable or add a second source for testing.

**DEV02 testers should suspend vehicle testing.** The distributed 0.5.0 build lacks the motion interlock for Clear All. Do not use that action. See the [testing notice](docs/DEV03.md).

## Already using HEZIFIED

After an approved update is announced, park the car, keep any existing settings backup and connect to Wi-Fi. Open MGU Store and check for updates under **Settings → Check now**. Open **Installed → HEZIFIED**, confirm the announced version and tap **Update**. Follow any Store restart prompt. Check **About HEZIFIED**, your saved layout, units, colors and profiles. Optional outputs may need separate authorization again. A missing reading appears as a dash.

Keep one existing source for **NohesiJake/HEZIFIED**. A supported subscription to stable, overnight/v0.1.0-beta, development/v0.3.2, development/v0.3.3 or release/0.3.4-candidate can stay on that branch when synchronized. You do not need to uninstall the app, reinstall the Store, delete your settings or change branches each time. Upgrades remove retired demo controls. Live readings require valid data.

## New customers after the first stable release

Choose **Sources → Add source**. Enter **NohesiJake/HEZIFIED**, select **Branch → stable** and verify the announced HEZIFIED version. Check the required components before selecting **Install**. Use this same source for later updates.

## When to stop

If the installed app is **HEZIFIED PLAY**, it has a different identity. Installing HEZIFIED may create a second tile. Leave it installed and ask support about migration. The same precaution applies to **Install** instead of **Update** for an existing app, duplicate tiles, a pinned commit or tag, another repository, a missing registry entry or an older proposed version. Share only the app title, version, source branch and cropped error screen. Never include identifying details.

## First launch

Open **Settings → Getting started** while parked. Choose **Appearance** for layouts, colors and driver profiles. Dashes indicate missing data. Use **System Health → Signal Health** to check availability. The optional cluster and HUD need a compatible cluster-render service. The middle screen works independently. Verify your settings after every upgrade. Re-enable optional outputs only if needed and separately authorized.

## If an update fails

Leave HEZIFIED installed. Check that the Store is online, that your selected source is listed above, and that the announced version and dependencies are available. If the previous version still opens, keep it and preserve its settings. Save the Store error text and build number without including personal details. Use **Settings → Advanced → Developer & Support → Quick Report** when the app opens. Stop if a second tile appears, a dependency is missing or saved preferences disappear. Contact support before retrying. A source change does not restore an older version. Do not downgrade, reset settings or uninstall as a shortcut.

## Stationary qualification

Confirm a compatible MGU Store, stock SDK donor, dependencies and recovery route first. Record the previously installed version and treat any missing settings or duplicate tile as a failed upgrade. Verify the original BMW display and warning priority before enabling optional outputs. See the [display checklist](BETA_TEST_PLAN.md) for separate ID7 and ID8 tests.

Stop if a warning is obscured, the display freezes or factory content fails to return. Use **Settings → Cluster → Restore factory display** and **Settings → Quick settings → HEZIFIED active → Off**. Confirm the physical result. Do not drive with an impaired display.
