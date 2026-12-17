# Compatibility and qualification

All claims for this beta are based on offline tests. Vehicle-qualified combinations for HEZIFIED are currently zero.

| System | Main app | Cluster / HUD | Evidence |
| --- | --- | --- | --- |
| MGU iDrive 7 (ID7) | Declared, both standard and shared MGU app UI resources | Optional full panel, map and HUD targets through `cluster-render` | Main layout emulation; ID7 panel drawings replayed offline. Hardware install and warnings pending. |
| MGU iDrive 8 (ID8) | Declared, including full-screen rendering path | Optional normal, wide and big widget; HUD and shift strip | Main layout emulation; cluster/HUD drawings rendered offline. Hardware and target positioning pending. |
| iDrive 8.5/9, MGU variants outside ID7/ID8 | Unqualified | Unqualified | No target declaration for these variants. |
| NBT Evo / iDrive 5/6 | Outside MGU scope | Outside MGU scope | Different head-unit platform. |

Engine, gearbox, ECU software, display geometry, radar/camera warnings and renderer versions can affect available channels and controls. Version 0.2.0 adds explicit per-channel freshness, Sensors availability and the upstream 1.1.8 B58/MG1 fuel definitions. Engine-reported ethanol may remain unavailable when a tune does not populate the supported field. The optional vehicle-control features inherit upstream support and guard logic; their vehicle-specific behavior is unverified.

## Dependency matrix

| Dependency | Required for | Candidate status |
| --- | --- | --- |
| BMW MGU with working MGU Store | Installation | Required; no head unit contacted. |
| `mgu-inputgate` ≥ 1.1.0 | Input integration | Inherited declared dependency. |
| `mgu-python` and the Store's supported source-build path | Store build | Store contract prepared; actual on-unit build pending. |
| BMW-provided `oap-sdk` | Installable package | Absent from the local checkout by design. |
| `mgu-render` / compatible renderer | Full native display and interaction | Desktop software replay available; native HU renderer unqualified. |
| `cluster-render` | Cluster, HUD and guide | Inherited client; bitmap rendering exercised locally. |
| `hezified-cluster-bg` | Optional ID8 background variants | Separate component and target identifiers; target registration and appearance must be verified. |
| `mdev-usb` | USB export | Original export workflow, new destination folder; physical export untested. |
| Supported MHD/BM3/vehicle configurations | Corresponding tuning and controls | Original source retained; vehicle writes and tune compatibility untested. |

The published Store supports repository trees with `mgu-repo.json`, builds from an available SDK donor and explicitly disallows redistribution of BMW SDK files. See the [MGU Store publishing guide](https://github.com/robertnisipeanu/mgu-store/blob/main/docs/PUBLISHING.md) and [MGU App Kit documentation](https://github.com/cauliflowermossgrape/idrive7-apps).
