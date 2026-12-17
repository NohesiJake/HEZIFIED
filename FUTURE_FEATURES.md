# Performance feature feasibility

Existing source configuration supports RPM, speed, gear, torque, calculated power, throttle/pedal, boost and target/actual, load target/actual, lambda, oil/coolant/intake/gearbox temperature, HPFP/LPFP, timing, misfire and port-injection view. `app.json` preserves the reference scaling and DME/EGS source config. Some values are estimates or depend on a compatible ECU; each candidate vehicle must validate its own available readings.

| Candidate | Feasibility / limitation |
| --- | --- |
| Ethanol active/CAN values and flex-fuel integration | Perea Performance documents MHD ROM-specific read support and rejects other ROMs. A compatible ROM and sensor source must be established before using this data. HEZIFIED retains the blend calculator; live ethanol and MOTIV compatibility are unverified. [Reference](https://github.com/alexpereap/pereaperformance-idrive7-apps). |
| Individual timing corrections, oil pressure, battery voltage, fuel rail target, injector duty and lambda target | Not established by this project's verified signal/DID configuration. Need validated source, ECU variant, units, scale, freshness, sampling and hardware evidence before adding. |
| Boost deviation, HPFP/LPFP, EGS temperature and engine load | Original data and views retained from Queensland Motorsport; vehicle qualification and accuracy pending. |
| Performance measurement and comparison | `tools/analyze_log.py` now reads native CSVs, supports explicitly mapped external log columns, interpolates 0–30/60/100, 60–130 mph and 100–200 km/h, estimates distance-based times and summarizes original-unit channels. Synthetic tests pass; no GPS-grade claims. Launch uses an explicit 0.5 mph threshold. Sample gaps invalidate cross-gap timings. |
| Further customization | Original units, thresholds, start page and peak settings plus new layout and blue accent presets. Arbitrary gauge placement, day/night automation and extra widget channels require validation of display safety and resource cost. |

