# HEZIFIED 0.4.0 testing candidate

This release is under review. Keep **NohesiJake/HEZIFIED → Branch → stable** as the permanent customer channel. Never publish an experimental build there. Keep testing branches separate. Follow [the project gates](../AGENTS.md) and [customer guide](../INSTALL.md).

## Changes since the 0.3.3 testing series

- TWIN PRO and the other nine layouts retain their saved choices. Six local driver profiles, layout restore, custom palette choices, startup styles, reduced motion and configurable shift lights extend presentation settings. Profiles cannot grant vehicle permissions. See the [controls guide](ALPHA-040.md).
- Cluster diagnostics separate the requested output, active layers, conflicting owners and prior acknowledgements. An interrupted popup transition can leave opacity uncertain. HEZIFIED drops those layers and retries within the existing limits. A renderer reporting shown still requires a parked visual check. No protocol event proves an individual frame reached the glass.
- History plots break across missing samples. Temperature and status labels have separate space. Measurements respect exact comparisons, zero tolerance and invalid RPM. Safe mode revokes optional grants when observed.
- Solid software panels use row copies for their fully covered centers. Edges and translucent fills retain the original blending. Support reports recognize numeric releases and additional allowlisted source locations. Unknown exception text stays private.
- Production uses real readings or unavailable states. Disarmed exhaust control uses the unavailable adapter, clears the selection highlight and cannot obtain a simulated confirmation. The shared controller and real adapters remain pinned. Synthetic telemetry remains confined to desktop fixtures.

## Version and migration

0.4.0 reflects new presentation features and sorts above 0.3.2, 0.3.3 and the cloud 0.3.4 candidate. The private alpha used the same numeric version. Do not assume a cross-source reinstall or equal-version update will be offered. If that version has already been distributed, stop and assign a higher version before release.

[Store publishing rules](https://github.com/robertnisipeanu/mgu-store/blob/9dec538f529984af26528ca26baef6ccb17a4952/docs/PUBLISHING.md) distinguish named branches from default-branch sources. The [source picker](https://github.com/robertnisipeanu/mgu-store/blob/9dec538f529984af26528ca26baef6ccb17a4952/apps/robertn_store/src/store.js) selects the branch on add. The [updater](https://github.com/robertnisipeanu/mgu-store/blob/9dec538f529984af26528ca26baef6ccb17a4952/native/mgu-updater/go/updater.go) can offer changed content on the same branch even at equal version. Always increment the numeric version. Keep one source to avoid conflicts and aliases. Preserve hezified, HZ01, settings and data paths. Never change repository defaults as part of a release.

## Approval and recovery

Require a clean build, gallery, regression, licensing, privacy, dependency and migration checks, verified recovery bundle, successful pull request preflight and explicit owner approval of the exact revision. Keep stable unchanged until both stationary [hardware checklists](HARDWARE-033.md) and first migration checks pass. Include factory priority, independent display restoration, sleep and wake, retained settings and a single tile. See [coexistence](COEXISTENCE-033.md).

After approval and publication verify the stable SHA, version and source selection, then provide the customer instructions. Retain the prior release and verified bundle. Recover software through a reviewed higher-version correction. Never assume an older source restores a unit, and never rewrite stable history.
