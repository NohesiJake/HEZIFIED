Before any promotion, verify frozen DEV02, DEV03, DEV04 and DEV05 against release/store_check.py. Include all four in restoration and upgrade tests. DEV04 (698d4ca) distributed 0.5.2. Freeze DEV05 at 0e13270 on release/0.5.3-candidate. DEV06 is local only. See [preflight maintenance](PREFLIGHT.md).

# HEZIFIED release checklist

DEV02 at `87b23c0a347e9803afa8a7784b189601b53bea6d` was published for supervised testing on `release/0.5.0-candidate`. Treat 0.5.0 as distributed. Require a higher numeric version, preserve the DEV02 settings schema, verify its frozen ref and include it in recovery. This testing branch stays outside the five customer destinations. Never reuse the earlier 0.5.0 rehearsal for promotion.

DEV03 at `a76882440c72082ba52bc139194f662a235a40f5` is also distributed on `release/0.5.1-candidate`. Keep all four testing refs frozen, verify and recover them, and exceed 0.5.3 and every other distribution. DEV06 is a local development label. A successful dry run grants no publication rights.

**NohesiJake/HEZIFIED** uses **stable** for new customer subscriptions. Maintain these compatibility channels for existing users.

- overnight/v0.1.0-beta
- development/v0.3.2
- development/v0.3.3
- release/0.3.4-candidate

All five destinations get identical complete source trees. History stays on each branch through a single direct child. This prevents private engineering ancestry reaching customers. Never use the five channels for development or unqualified testing. Keep R02 at b4d0c07e2d68fbc40d9d1d84322e743712f9f1a7 in recovery storage permanently.

## Prepare offline

1. Review the exact clean engineering commit. Verify title and vendor HEZIFIED, id hezified, logging HZ01, data paths, registry key, permissions, dependencies, licenses and retained settings. Never include credentials, real logs, personal data or the SDK. Increment all numeric versions above every distributed build. Resolve every private build of uncertain distribution before selecting a version. Check the runtime label independently.
2. Verify current Store implementation and compare it with the clean audited checkout pinned in channel_history.py. Review new upstream code before updating this pin. Obtain current remote tips and default branch with git ls-remote --symref. Review all sources, including new tags and the catalog release. Never assume redirection. Record pins.json with repository, default branch name in default, and refs mapping exactly five branch names to their full expected commit IDs. Preserve full Git objects locally. Any change requires fresh review.
3. From a clean full checkout matching origin, run the following dry run. Use an empty, new external output path. Add --comparison REV for each additional private historical build. Add --online for read-only remote checks at start and end. Otherwise origin tracking refs are compared locally to the reviewed pins file. No network is required for the default rehearsal.

```
python release/channels.py prepare --sha FULL_COMMIT --pins PINS_FILE --store CLEAN_STORE_ROOT --out NEW_OUTPUT
```

4. Inspect every failure. Keep failed outputs. Review plan.json and its SHA-256, five before and five after IDs, source tree, private-material scan, raw logs, recovered refs, atomic stale-tip test, historical migration matrix, privacy, full regression, gallery, simulator, package and Store results. Review all binary assets and outgoing source manually as well. Preserve a separate write-protected copy of the verified bundle and plan. Local Git snapshot refs are create-only in the tool. Only independently retained checksums or immutable media can prove later tampering.
5. Verify CI on the exact reviewed contents in a stable-targeted review. Do not merge the PR separately. Confirm existing protections permit an atomic five-branch fast-forward. Stop if they do not. No workflow or review branch may automatically distribute changes.

## Qualify and authorize

- Separately authorize supervised parked tests on ID7 and ID8. Confirm first and repeated updates on every historical source, intact registry and data, a single tile, settings and profile retention, armed features off, no simulated readings and no interference. Check physical cluster, warning priority and factory restoration. Check dependency and failure recovery. The synthetic SDK fixture and JS planner cannot establish this.
- Review the exact plan and evidence with the owner. Obtain one explicit release decision covering the exact candidate, version, digest and five targets. Record sha, version, plan_sha256, targets and evidence in an external approval JSON. The evidence object must reference real reviewed records for id7, id8, factory_handback, legacy_in_place, second_update, one_tile, ci, private_material_review and release_approval. Never generate approval on behalf of the owner. The tool checks completeness and confirmation. Humans must authenticate and verify the records.
- Only then may the authorized operator invoke the separate publish action with --out, --digest and --approval and complete the interactive confirmation. Development labels are blocked. No force, deletes, auto-merge, protection changes, sequential retry or automatic rollback. Publication rechecks the five remote refs and uses one atomic transaction. On uncertainty inspect the intent and result receipts and the actual GitHub refs before taking any action.
- Verify every published SHA, tree and Store version. Confirm default and explicit source resolution and check the live Store listing. Issue updated [customer instructions](../INSTALL.md) with the actual version and dependencies.

## Recovery

Verify recovery.bundle against the recorded SHA-256, then verify the bundle in a clean bare repository. Fetch the exact refs under refs/hezified/snapshots listed in the plan into that empty repository and compare every tip. Inspect the before refs and R02. Preserve customers' data. For a confirmed regression prepare a higher, corrected version from reviewed known-good source and repeat all gates. Never rewind a public branch or assume automatic downgrade. HEZIFIED PLAY uses a separate identity and requires individual review.
