# HEZIFIED 0.1.0-beta

**Target date:** December 18, 2026. **State:** private local release candidate; public release awaits owner approval.

The first HEZIFIED beta introduces five alternative cockpit layouts on a separate app identity derived from the open-source Queensland Motorsport 1.1.5 project. The original telemetry, navigation, data logging, analysis, settings and guarded control feature set is carried forward.

## What's included

- Five dashboard layouts with persistent selection, HEZIFIED icon and matching screen and cluster concepts.
- Source-tree Store catalog for ID7/ID8, optional cluster backgrounds tool, build and validation scripts, screenshots, compatibility matrix and parity checklist.
- Offline PC preview and navigation checks, 20-channel data contract, 110-setting contract, 16-interface contract, guard source checks and 23 diagnostic sleep checks.

## Release gates

| Gate | Status |
| --- | --- |
| Offline build, layout rendering, settings persistence, guard checks | Implemented and locally exercised |
| Clean Git checkout and offline validation | See `docs/VALIDATION.md` |
| SDK-linked `hezified@0.1.0.tgz` | Pending locally supplied BMW OAP SDK |
| Actual Store source discovery/installation | Pending vehicle qualification; source validation requires numeric `0.1.0` |
| ID7/ID8 native renderer, cluster/HUD warning behavior, control features, USB export, coexistence | Pending vehicle qualification |
| GitHub publication | Private repository created; local Git authentication unavailable |

After authenticated private publication, use the Store's `main` branch channel. A private GitHub draft/prerelease may hold these release notes and screenshots. A release asset containing BMW's copyrighted SDK must remain private. No real vehicle data or credentials are included.
