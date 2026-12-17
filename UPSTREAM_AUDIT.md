# Queensland Motorsport upstream audit

Starting HEZIFIED release: `e442ba11cf197da7e29f320793ec1e539845dd9f`, verified on private branch `overnight/v0.1.0-beta`. Work proceeds on `development/v0.2.0`.

The upstream checkout was fetched read-only. On December 17, 2026 its `origin/main` matched Queensland Motorsport 1.1.8 at [b294426](https://github.com/schnimo/qm-apps/commit/b294426c20adce0ac29802c72cec14c031d1bcef). No newer commit was found. The original upstream snapshot is [2e781ad](https://github.com/schnimo/qm-apps/commit/2e781ad2e585e949cdf741b1df25ab8998536452).

## Reproducible baseline

| Scope | QM 1.1.5 | QM 1.1.8 | HEZIFIED 0.1.0-beta |
|---|---:|---:|---:|
| Repository files | 186 | 187 | 279 |
| Settings | 110 | 110 | 112 |
| Choice option IDs | 305 | 305 | 325 |
| Numeric setting steps | 111 | 111 | 111 |
| Signal groups | 16 | 16 | 16 |
| Screen buttons | 3 | 3 | 3 |
| HMI targets | 2 | 2 | 2 |
| App JavaScript modules (all) | 53 | 54 | 52 |

All three declare `mgu-inputgate` 1.1.0. The previous source inventory covers 25 principal feature groups, 20 logger channels, and the 23 diagnostic sleep-guard checks passed before changes. The independent audit's 48 selected modules and 81 selected markers are selection-dependent counts; the full file inventory here covers the entire source tree.

The 0.2.0 candidate has 119 settings, 379 choice option IDs, 111 numeric steps, 16 signal groups, 3 original RHMI screen buttons, 2 target HMI generations and 21 logger channels (20 pinned original, one opt-in engine-reported ethanol). All 110 original setting keys and 305 option IDs remain within the candidate. The refreshed file comparison covers 343 normalized paths across the snapshots, including the retained source and updated documentation.

The machine-readable [three-way file comparison](docs/upstream-file-audit.json) covers every path after mapping the upstream app directory to the HEZIFIED app directory and normalizing CRLF. The frozen [1.1.5 contract](tests/upstream-contract.json) is retained. The separate [1.1.8 contract](tests/upstream-1.1.8-contract.json) was generated directly from the pinned upstream archive.

## Applicable upstream differences

| Commit | Scope |
|---|---|
| [f3e834e](https://github.com/schnimo/qm-apps/commit/f3e834e7b2a1f8f8caee1e1fa16fef7c390ff2ab) | Steady-number cache; full-throttle manual upshift classification, display and saved report; dashboard, cluster, HUD, live view, main wiring |
| [a49efd1](https://github.com/schnimo/qm-apps/commit/a49efd15e8c3638a60d5cdc82aca90b7b4401cb7) | Instant navigation, adaptive cam title, honest port limitations and LPFP status |
| [b294426](https://github.com/schnimo/qm-apps/commit/b294426c20adce0ac29802c72cec14c031d1bcef) | Read-only B58 LPFP DID 58F3 and signed 5463 ahead of old fallbacks; engine-reported ethanol DID 550D and OBD PID 52; live page messaging |

Eight upstream paths changed, one of them new (`qm_hold.js`). Identity, licensing, safety and all original configuration options remain independent HEZIFIED integration requirements. Every change needs source or offline evidence and hardware-dependent behavior remains pending.

## Recovery and baseline checks

The timestamped baseline archive and complete Git bundle were created and verified before implementation. Baseline source validation, build, five dashboard settings, 23 sleep checks, mocked guards and USB, previews and three log-analysis tests passed with exit zero. Python 3.14.11 and Node v26.15.0 were used on Windows.

The GitHub connector independently returned successful [baseline offline CI run #1](https://github.com/NohesiJake/HEZIFIED/actions/runs/50060522373) for the verified beta commit. Repository metadata confirmed owner `NohesiJake`, private visibility and default branch `overnight/v0.1.0-beta`.
