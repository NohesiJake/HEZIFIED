# Gaps and unfinished work

- The SDK-linked native package, Store discovery/install/remove, hardware controller/touch and long-duration vehicle operation remain unqualified.
- All guarded vehicle-write features, physical USB export, renderer restart/ownership and factory warning behavior remain hardware-pending. Offline mock and source checks are documented in `TEST_RESULTS.md`.
- Secondary-page design changes preserve established controls. VECTOR and HALO provide four configurable positions. Profiles and presentation backups preserve display preferences. Freeform drag and drop and exporting control permissions are outside this design.
- The original holiday artwork is replaced by HEZIFIED procedural art while preserving the sequence. Its full HUD/cluster/cabin interaction is unqualified.
- Engine-reported ethanol and B58 LPFP definitions are SOURCE VERIFIED and mock tested. Direct sensor/port-controller integration, additional cylinder corrections, oil pressure, battery data and external-flex integration remain hardware-dependent and unsupported until verified. No new write services were added.
- Desktop log replay renders prerecorded samples; native on-head-unit log importing/replay remains outside this candidate. Legacy CSV freshness and manual-shift eligibility cannot be inferred reliably without source metadata.
