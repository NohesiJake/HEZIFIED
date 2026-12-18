# Installation and updates

[Store readiness and prerequisites](docs/STORE.md) · [Stationary qualification](BETA_TEST_PLAN.md)

HEZIFIED uses Store's repository-tree Python build on the target MGU. Its public source is **NohesiJake/HEZIFIED**. During separately authorized qualification choose **Sources → Add source → NohesiJake/HEZIFIED → Branch → development/v0.3.3**. Verify the source commit before installation. Check build **0.3.3-beta.2** in **Settings → Developer & Support** after launch. The numeric Store version is **0.3.3**. Both beta builds share this number. Check the source commit and running build revision before interpreting test results. An automatic update from beta.1 is unverified. Upgrade and rollback from 0.3.2 require independent verification.

Verify the source revision, target MGU environment, dependencies, available stock donor, recovery route and stable stationary conditions. The local SDK is unnecessary for this workflow. The Store's actual source listing, build, installation and launch remain untested on a head unit.

Follow the source upgrade and Undo update conditions in docs/STORE.md. Retain the prior archive and settings backup. For removal see UNINSTALL.md.

First launch is isolated. Use the new session mode and restart only during separately authorized stationary qualification. The fallback branch development/v0.3.2 and its release artifacts are kept for recovery.
