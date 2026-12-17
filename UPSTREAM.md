# Upstream foundation

The retained public reference is Queensland Motorsport 1.1.5, commit `2e781ad2e585e949cdf741b1df25ab8998536452`. On 2026-12-17 its `main` pointer was checked by `git ls-remote` and matched this revision. No newer baseline was merged. The unmodified reference checkout is separate from HEZIFIED.

- [Queensland Motorsport](https://github.com/schnimo/qm-apps) — functional source and MIT license.
- [MGU App Kit](https://github.com/cauliflowermossgrape/idrive7-apps) — vendored kit; revision in `kit/UPSTREAM.md`.
- [MGU Store](https://github.com/robertnisipeanu/mgu-store) — source discovery, SDK donor, installation and private account handling. The exact Store validator was checked at `83185d5a3143f6ea28a81d9814ce6660f49b25db`.
- [idrive-apps](https://github.com/robertnisipeanu/idrive-apps) — cluster renderer and shared overlay architecture; retained MPL client credited separately.
- [bimmer-lab/apps](https://github.com/bimmer-lab/apps) — ID7 themes, HUD themes and user customization reference.
- [idrive7-cluster-info](https://github.com/eroobeeroo/idrive7-cluster-info) — ID7 full panel/centre/map and HUD integration reference.
- [Perea Performance](https://github.com/alexpereap/pereaperformance-idrive7-apps) — read-only flex-fuel feasibility and ROM-specific support reference. No unreviewed code was imported.

The immutable manifest contract and normalized hashes are in `tests/upstream-contract.json`; run `tools/feature_inventory.py` for the current source-level comparison.
