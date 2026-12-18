# Resume · HEZIFIED v0.3.0-beta

Branch development/v0.3.0 from e1f4363c7c8ee7218d41c31f2ab59d84b8f867ae. Checkpoints 4cbb55a for data integrity, 05e86bb for the eight displays, ac9327a for the clean verified implementation. Use git rev-parse HEAD for the documentation and preview checkpoint. The release report records the final SHA, bundle and remote results.

Offline application, test, tooling and presentation work completed in apps/hezified, tests, tools and docs. See TEST_RESULTS.md for clean regression and PERFORMANCE.md for host measurements. Prior release archives and upstream contracts preserved. Use tools/review.py after full validation for a fresh gallery.

Next action is offline review of the reference and warning scenarios, first on Compact for ID8. Record layout selections and any frame defects. Blockers include the legitimate BMW SDK, hardware confirmation of renderer visibility, factory priority, telemetry calibration, recovery and power behavior. Follow BETA_TEST_PLAN.md only after separate authorization for hardware. Do not promote to main or publish.

Release checkpoint eab3c8f passed a second clean full-gallery run. Every dashboard, cluster layer and HUD output matched. The caption fix changed 32 contact sheets. Two time-dependent emulator captures differed. The offline harness now controls acquisition time and primes the live animation. All 29 affected-suite screenshots reproduced byte-for-byte on repeat. Matrix generation enforces the expected file count. The application and safety code remain identical to ac9327a.

A subsequent bundle restore at ecf27a4 passed standard offline validation but revealed one further engine screenshot difference. The emulator now drives the existing 200 ms digit hold with its synthetic clock. All 13 secondary images then matched across three runs. The production hold logic is unchanged.

## Private Store audit

Store main 9dec538 verified. The local SDK is optional for the repository-tree distribution path; target donor and Store dependencies are still required. Fixed the Node 8 localization syntax error and conservative object-spread compatibility, clarified shared paths, optional helper metadata and package attribution. Full offline regression and temporary source-build contract check passed. Next action is separately authorized stationary qualification using the prerequisites and recovery conditions in docs/STORE.md. Prior releases remain available.

The 0.3.0 release is preserved at 5664d4b. New development occurs separately; see RESUME.md for 0.3.1.
