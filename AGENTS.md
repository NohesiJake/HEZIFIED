# HEZIFIED project rules

- Application title and vendor: HEZIFIED. App ID: `hezified`. Repository: `NohesiJake/HEZIFIED`, private. Primary accent: `#0088FF`.
- Continue from the existing checkout and maintain recoverable Git checkpoints. The original baseline is Queensland Motorsport 1.1.5 at `2e781ad2e585e949cdf741b1df25ab8998536452`; the v0.2.0 integration reference is 1.1.8 at `b294426c20adce0ac29802c72cec14c031d1bcef`. Preserve both contracts.
- Preserve the upstream feature, settings, diagnostic and safety contracts. Document intentional deviations and distinguish source, emulator and vehicle evidence.
- Keep vehicle communication, installation and vehicle write testing out of offline development. Vehicle qualification requires separate owner authorization.
- Keep HEZIFIED CONNECT and HEZIFIED DRIVE separate. Do not change their files, shortcuts, releases or repositories.
- Keep SDKs, credentials, VINs and real vehicle logs out of the project, archives and history. Preserve upstream MIT, MPL and OFL notices.
- Run targeted checks during implementation and `python3 tools/validate.py` at milestones. Maintain `RESUME.md` and update evidence documents when behavior or test results change.
- Private development publication to the specified repository is authorized by the owner only on `development/v0.3.2` in this phase. Preserve `development/v0.3.1`, `development/v0.3.0` and `overnight/v0.1.0-beta`; do not create or update `main` or change the default branch. Public publication, vehicle installation and release promotion require explicit owner approval.
