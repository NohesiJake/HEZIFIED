# HEZIFIED 0.4.1 · hardening candidate

This is an offline candidate. The permanent customer source is **NohesiJake/HEZIFIED → Branch → stable**. Wait for a release announcement. The current draft builds on [0.4.0](RELEASE-040.md) at 4cab3cb. Both the earlier draft and a local alpha used numeric 0.4.0. A private distribution cannot be excluded, so the new number sorts above both. Preserve the existing application, its data, permissions policy and HZ01 identity.

## Changes

- Cluster diagnostics distinguish the renderer waiting for a display subscription from layer status. Unknown fields stay unknown. An owner token, a subscription or a layer event cannot prove what the driver sees. The new observation never causes a claim, a layer retry or a change to factory priority.
- The Sensors page withholds inconsistent samples and ignores actions that outlive a page visit. Support reports record time spent on the active page with a bounded error category. They exclude raw messages and unrecognized source paths. The previously reported exception remains unexplained.
- The first Appearance and Quick settings pages link directly to setup help. Help identifies the optional renderer and explains missing readings. Reports remain available without enabling optional controls.
- The software renderer keeps the original doubling copies for clearing the canvas and simplifies blending over opaque pixels. Deterministic reference tests cover fractional geometry, translucent sources, clipped polygons and unaligned pixel storage.

## Release evidence

Run the full gallery, regression suite, privacy checks, Store source audit, simulator and preflight against origin/stable. Preserve both old and new benchmarks with revision IDs and keep failed endurance attempts. Use [project rules](../AGENTS.md), [parked checklists](HARDWARE-033.md) and [migration instructions](../INSTALL.md). Verify factory priority, sleep and wake, one tile, retained preferences, compatible dependencies and subsequent updates separately on ID7 and ID8. Only the owner may approve the exact tested revision. No automatic merge.

Retain the previous source, Git bundle, release manifest and approved setting backups. Validate recovery in a separate checkout. Do not force-push or assume that restoring Git will undo an installation. Publish any later approved correction with a higher numeric version. Recheck the remote stable revision, listing, dependencies and customer instructions after launch.
