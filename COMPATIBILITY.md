# Compatibility

The [platform and dependency matrix](docs/COMPATIBILITY.md) declares ID7 and ID8 MGU and distinguishes emulator from actual vehicle evidence.

| Priority | Vehicle target | Engine | Intended head unit | HEZIFIED evidence |
| --- | --- | --- | --- | --- |
| Primary | 2023 BMW M3 (G80) | S58 | ID8 MGU | Vehicle validation pending |
| Secondary | 2024 BMW M2 (G87) | S58 | ID8 MGU | Vehicle validation pending |
| Secondary | 2024 BMW M340i (G20) | B58 | ID8 MGU | Vehicle validation pending |
| Secondary | 2023 BMW X3 30i (G01) | B48 | ID7 MGU as configured | Vehicle validation pending |

Model year alone does not establish HMI generation, ECU variant, vehicle hardware or SDK support. Verify the actual equipment and firmware before any future authorized test.

The newly included upstream B58/MG1 LPFP and engine-reported ethanol definitions are validated with synthetic responses. B48, S58 and other DME/gearbox variants remain vehicle-specific, and aftermarket tunes may withhold ethanol values. The Sensors page makes unavailable or stale readings visible without additional scanning.
