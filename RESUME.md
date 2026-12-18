# HEZIFIED 0.3.3-beta.2

The runtime checkpoint for this build is `43a5223` on `development/v0.3.3`. It corrects dashboard and logger readouts, adds visible sensor refresh, separates engine ethanol from port injection and clarifies cluster status. The numeric Store version remains 0.3.3. See [offline evidence](TEST_RESULTS.md) and [qualification plan](BETA_TEST_PLAN.md). Physical widget and panel visibility, real ethanol source availability and in-car refresh still require observation.

## Previous build 0.3.3-beta.1

Branch `development/v0.3.3` starts at preserved `development/v0.3.2` commit `65a4976`. Validated runtime checkpoint `7c37f12` adds the ID7 holder fix, target and layer acknowledgements, panel handback, dashboard inset, Cluster Diagnostics and bounded timing reports. See [offline results](TEST_RESULTS.md).

Use the branch head and its GitHub Actions run to verify the documentation checkpoint. No live operation was performed. The original Sensors exception and 1,049 ms frame remain unattributed. The ID7 root cause reproduces offline, with actual cluster output unverified.

Next step after separate authorization is the [stationary retest](BETA_TEST_PLAN.md). Compare target availability, ownership and individual layer acknowledgements with visible instruments and factory restoration.
