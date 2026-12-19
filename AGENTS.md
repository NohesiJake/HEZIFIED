DEV04 at 698d4caf1fe7fd48ebf6dea683b4c78f1dae6f72 on release/0.5.2-candidate and DEV03 at a76882440c72082ba52bc139194f662a235a40f5 on release/0.5.1-candidate are distributed. Freeze both, verify direct migration, retain them in recovery and exceed 0.5.2. Neither is a customer destination.

# HEZIFIED project rules

DEV02 at `87b23c0a347e9803afa8a7784b189601b53bea6d` was published for supervised testing on `release/0.5.0-candidate`. Treat 0.5.0 as distributed. Require a higher numeric version, preserve the DEV02 settings schema, verify its frozen ref and include it in recovery. This testing branch stays outside the five customer destinations. Never reuse the earlier 0.5.0 rehearsal for promotion.

- Application title and vendor: HEZIFIED. App ID: `hezified`. Repository: `NohesiJake/HEZIFIED`, public. Primary accent: `#0088FF`.
- Continue from the existing checkout and maintain recoverable Git checkpoints. The original baseline is Queensland Motorsport 1.1.5 at `2e781ad2e585e949cdf741b1df25ab8998536452`; the v0.2.0 integration reference is 1.1.8 at `b294426c20adce0ac29802c72cec14c031d1bcef`. Preserve both contracts.
- Preserve the upstream feature, settings, diagnostic and safety contracts. Document intentional deviations and distinguish source, emulator and vehicle evidence.
- Keep vehicle communication, installation and vehicle write testing out of offline development. Vehicle qualification requires separate owner authorization.
- Keep HEZIFIED CONNECT and HEZIFIED DRIVE separate. Do not change their files, shortcuts, releases or repositories.
- Keep SDKs, credentials, VINs and real vehicle logs out of the project, archives and history. Preserve upstream MIT, MPL and OFL notices.
- Run targeted checks during implementation and `python3 tools/validate.py` at milestones. Maintain `RESUME.md` and update evidence documents when behavior or test results change.

# HEZIFIED customer releases

The permanent MGU Store source is **NohesiJake/HEZIFIED → Branch → stable**. Retain this exact casing. Keep app ID `hezified`, logging ID `HZ01`, title and vendor `HEZIFIED`. Keep the existing settings namespace, data paths and user preferences. Never add the SDK, credentials, real vehicle logs or private coordination files. Preserve all attribution, licenses, diagnostic safeguards and factory display priority.

## Permanent five-channel release policy

- Use stable for new customers. Maintain overnight/v0.1.0-beta, development/v0.3.2, development/v0.3.3 and release/0.3.4-candidate as compatibility mirrors of every future approved stable release. These are all customer destinations. Use separate engineering branches. Never distribute ordinary development commits or create redirect manifests.
- Follow [the release checklist](release/CHECKLIST.md). Keep a full audit of previous public and testing builds. Preserve b4d0c07e2d68fbc40d9d1d84322e743712f9f1a7 and every pre-promotion tip in verified recovery bundles. Retain release tooling, required dependencies, privacy, guarded controls and diagnostic protections.
- Raise the numeric Store version above every distributed version, including testing builds. Keep all metadata consistent. Review every outgoing commit and complete tree for private material. Run all tests, historical settings migrations, packaging, Store and GitHub Actions checks. Verify the real ID7 and ID8 upgrade and second update, one tile, settings retention, dependency behavior, factory warning priority and restoration in a separately authorized supervised qualification.
- Require reviewed changes, a successful stable-targeted PR preflight and one explicit owner approval for the exact qualified commit and all five destinations. Never auto-merge. The only coordinated publication path is an approved, human-operated atomic fast-forward under existing repository protections. Stop if protections preclude that transaction. Never override protections, force, delete a branch, publish one channel alone or automatically retry.
- Confirm all five remote SHAs and their identical full trees, published version, Store configuration and customer instructions after publication. Keep every old checkpoint. Use a separately approved higher version for recovery. Do not direct existing users to switch a working subscribed branch. No automatic channel switching, downgrade or HEZIFIED PLAY identity migration is assumed.
