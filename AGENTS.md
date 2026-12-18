# HEZIFIED project rules

- Application title and vendor: HEZIFIED. App ID: `hezified`. Repository: `NohesiJake/HEZIFIED`, public. Primary accent: `#0088FF`.
- Continue from the existing checkout and maintain recoverable Git checkpoints. The original baseline is Queensland Motorsport 1.1.5 at `2e781ad2e585e949cdf741b1df25ab8998536452`; the v0.2.0 integration reference is 1.1.8 at `b294426c20adce0ac29802c72cec14c031d1bcef`. Preserve both contracts.
- Preserve the upstream feature, settings, diagnostic and safety contracts. Document intentional deviations and distinguish source, emulator and vehicle evidence.
- Keep vehicle communication, installation and vehicle write testing out of offline development. Vehicle qualification requires separate owner authorization.
- Keep HEZIFIED CONNECT and HEZIFIED DRIVE separate. Do not change their files, shortcuts, releases or repositories.
- Keep SDKs, credentials, VINs and real vehicle logs out of the project, archives and history. Preserve upstream MIT, MPL and OFL notices.
- Run targeted checks during implementation and `python3 tools/validate.py` at milestones. Maintain `RESUME.md` and update evidence documents when behavior or test results change.

# HEZIFIED customer releases

The permanent MGU Store source is **NohesiJake/HEZIFIED → Branch → stable**. Retain this exact casing. Keep app ID `hezified`, logging ID `HZ01`, title and vendor `HEZIFIED`. Keep the existing settings namespace, data paths and user preferences. Never add the SDK, credentials, real vehicle logs or private coordination files. Preserve all attribution, licenses, diagnostic safeguards and factory display priority.

## Preparing a release

1. Work on development branches. Freeze a tested commit and record its hash. A beta, alpha or offline preview alone does not qualify for customer distribution. Keep the customer channel free of installable packages until an approved release is ready.
2. Fetch the full history of `origin/stable` and create a separate release-preparation branch from it. The initial stable tree is deliberately documentation and release tooling only. Copy the complete reviewed application source tree from the approved commit into the staging branch, including the Store manifest, build resources and legal notices. Review file removals on upgrades. A merge of the development branch alone can leave files missing. Retain the customer instructions, these rules, the preflight and its workflow. Reconcile development rules without overwriting them in development.
3. Increase the numeric Store version above all previously distributed versions, including test builds. The first customer build must be strictly newer than 0.4.2 (R02 was available to testers). Raise the preflight floor for each subsequent exposed test version. Set version, releaseVersion and buildRevision to the final numeric version. Update all build metadata, tests, checksums and release notes together. Correct a published regression with a higher version, preserving a recovery checkpoint.
4. Run `python3 tools/validate.py`, the complete offline regression suite, package checks, secret scan and saved-settings upgrade tests. Verify no production demo fallback. Verify the ID7 and ID8 Store upgrade paths from earlier installs, including retention of preferences and absence of duplicate tiles. Separate offline evidence from authorized stationary hardware qualification. Never connect to vehicles as part of an automated release.
5. After committing the proposed tree, run `python3 release/store_check.py origin/stable HEAD` in a full checkout. This reads committed Git objects only. Before the first release it checks both beta.3 and the frozen R02 testing commit as settings baselines. Missing settings or option IDs require a reviewed migration and updated tests.
6. Replace the pending notice with the approved version and concise release notes at launch. Open a pull request targeting `stable`. Require a successful Store preflight, review the exact proposed contents and record owner approval for that release before merging. Do not push directly, force push or auto-merge. If CI is unavailable, report it. The workflow checks compatibility only and cannot authorize a release.
7. Confirm the published commit, version and Store listing match the approved build. Verify the first migration from a development source on a test unit before directing customers to switch. Check the next update using the same source. Do not promise automatic switching, installation or rollback.
