# Customer release checklist

The permanent MGU Store source is **NohesiJake/HEZIFIED → Branch → stable**. Use this checklist for each customer release. Keep development builds on separate branches. A passing workflow cannot grant release approval.

## Before publication

- [ ] Record the tested development commit and the current remote `stable` commit. Preserve the previous release, version, checksums and verified recovery bundle. Document settings backup and restore limitations.
- [ ] In a full-history checkout, prepare a separate release branch based on the current `origin/stable`. Stage the complete reviewed source, Store catalog, resources and notices. Retain stable's owner rules, customer instructions, `release/store_check.py` and workflow. Review removed files and the final diff.
- [ ] Increment the numeric application version above every previously distributed version, including test builds. The first release must exceed `0.3.3`. Match `version`, `releaseVersion` and `buildRevision` to the final numeric version. Refresh release notes, tests and checksums.
- [ ] Preserve all application IDs, including `hezified`, logging ID `HZ01`, title and vendor `HEZIFIED`. Preserve the settings namespace, data paths, keys and option IDs. Require tested migrations for any schema changes.
- [ ] Verify all regression tests, including `python3 tools/validate.py`, ID7 and ID8, absence of production demo fallback, factory display priority and diagnostic safeguards. Preserve all licenses and attribution. Run privacy and package checks. Exclude SDKs, private logs and credentials.
- [ ] Verify MGU Store compatibility using `python3 tools/check_store_source.py` and, on the committed release candidate, `python3 release/store_check.py origin/stable HEAD`. Verify the catalog, donor requirements, manifest, dependencies and package identity.
- [ ] Verify upgrades from prior installs on both platforms, including saved settings retention, one app tile and recovery. Verify first migration from a development source before advising a switch. Distinguish offline checks from separately authorized stationary qualification. Never automate vehicle access.
- [ ] Prepare accurate customer-facing instructions and replace the pending notice for the first launch. Open a reviewed pull request targeting `stable`. Require successful Store preflight. Report unavailable CI or incomplete evidence. Obtain explicit owner release approval for the exact commit and version before merging. Recheck if the candidate changes.

## After approved publication

- [ ] Verify the remote `refs/heads/stable` commit and compare its contents with the approved source. Verify the published numeric version, revision and app identity.
- [ ] Confirm the MGU Store source is `NohesiJake/HEZIFIED` with `stable` selected. Confirm discovery and the listing match the approved version. Check subsequent updates on that same source.
- [ ] Deliver [customer update instructions](INSTALL.md) with the published version, changes, prerequisites, backup steps, verified migration path and recovery guidance. Keep the source unchanged for future updates.
- [ ] Archive the approval, checks, commit and recovery bundle alongside previous checkpoints. Correct published regressions with a higher version. Keep rollback limitations explicit.

---

## Historical development checklist

### v0.3.2-beta release checklist

- [x] Preserve the original eight layouts and add RACE PRO and TWIN PRO, prior settings/choices, original channels and guards.
- [x] Separate isolated session and per-session live activation controls.
- [x] Interactive desktop renderer, static and animated fixtures, browser interaction and native PNG capture.
- [x] Startup sweep, reduced motion, local diagnostics and support export.
- [x] Offline endurance, shared resource comparison and recovery instructions.
- [x] Clean-source full matrix and Store contract check.
- [ ] Confirm final hashes, branch and Actions against the external release report.
- [ ] Separately authorized stationary Store and hardware checks.
