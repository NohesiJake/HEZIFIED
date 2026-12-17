# HEZIFIED project rules

- Application title and vendor: HEZIFIED. App ID: `hezified`. Repository: `NohesiJake/HEZIFIED`, private. Primary accent: `#0088FF`.
- Continue from the existing checkout and maintain recoverable Git checkpoints. The baseline is Queensland Motorsport 1.1.5 at `2e781ad2e585e949cdf741b1df25ab8998536452`.
- Preserve the upstream feature, settings, diagnostic and safety contracts. Document intentional deviations and distinguish source, emulator and vehicle evidence.
- Keep vehicle communication, installation and vehicle write testing out of offline development. Vehicle qualification requires separate owner authorization.
- Keep HEZIFIED CONNECT and HEZIFIED DRIVE separate. Do not change their files, shortcuts, releases or repositories.
- Keep SDKs, credentials, VINs and real vehicle logs out of the project, archives and history. Preserve upstream MIT, MPL and OFL notices.
- Run targeted checks during implementation and `python3 tools/validate.py` at milestones. Maintain `RESUME.md` and update evidence documents when behavior or test results change.
- Private development publication to the specified repository is authorized by the owner. Public publication, vehicle installation and later release promotion require explicit owner approval.
