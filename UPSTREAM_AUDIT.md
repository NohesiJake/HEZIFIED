# Upstream comparison · 0.3.0-beta

The latest public Queensland Motorsport head checked was [1.1.8 at b294426c20adce0ac29802c72cec14c031d1bcef](https://github.com/schnimo/qm-apps/commit/b294426c20adce0ac29802c72cec14c031d1bcef). Baseline [1.1.5 at 2e781ad2e585e949cdf741b1df25ab8998536452](https://github.com/schnimo/qm-apps/commit/2e781ad2e585e949cdf741b1df25ab8998536452) remains pinned.

Contract | QM 1.1.5 / 1.1.8 | HEZIFIED 0.2 | HEZIFIED 0.3
---|---|---|---
Setting keys | 110 | 119 | 146
Choice IDs | 305 | 379 | 582
Numeric steps | 111 | 111 | 111
Signal groups | 16 | 16 | 16
Logger channels | 20 | 21 | 21

All original keys and choices remain, with additive options. Three screen buttons, both HMI declarations, input dependency, original channel definitions, signal groups and scaling configuration are compared in tools/validate.py. Pinned checks protect the diagnostic guard, fault behavior, associated modules and kit. The 27 new keys are in-app presentation and recording controls. The optional ethanol channel was already present in 0.2. The HEZIFIED identity, HZ01 log ID, USB directory HEZIFIED_logs, optional background IDs, logo and disabled external statistics endpoint are intentional distinctions. Static separation from qm_motorsport does not establish safe concurrent operation. Keep only one active display owner.

The path inventory in docs/upstream-file-audit.json compares the two upstream ZIPs, 0.1.0 and the clean implementation archive ac9327a before release-only tooling, documentation and screenshot refresh. FEATURE_MATRIX.json maps 25 groups. FEATURE_PARITY.md tracks 40 functional areas. Contract preservation is verified. Exhaustive behavioral parity, all controller paths, tune-specific data, real USB and hardware interaction remain unproven. Prior attribution and the MIT, MPL and OFL material remain in the tree.
