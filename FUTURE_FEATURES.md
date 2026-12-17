# Performance feature feasibility

Existing source configuration supports RPM, speed, gear, torque, calculated power, throttle/pedal, boost and target/actual, load target/actual, lambda, oil/coolant/intake/gearbox temperature, HPFP/LPFP, timing, misfire and port-injection view. `app.json` preserves the reference scaling and DME/EGS source config. Some values are estimates or depend on a compatible ECU; each candidate vehicle must validate its own available readings.

| Candidate | Feasibility / limitation |
| --- | --- |
| Ethanol active/CAN values and flex-fuel integration | Upstream 1.1.8 engine-reported DME/OBD ethanol support and the independent blend calculator are implemented. Perea Performance documents MHD ROM-specific read support. Direct MOTIV, MHD and ReFlex sensor access requires separately verified interfaces. [Reference](https://github.com/alexpereap/pereaperformance-idrive7-apps). |
| Individual timing corrections, oil pressure, battery voltage, fuel rail target, injector duty and lambda target | Not established by this project's verified signal/DID configuration. Need validated source, ECU variant, units, scale, freshness, sampling and hardware evidence before adding. |
| Boost deviation, HPFP/LPFP, EGS temperature and engine load | Original data and views retained from Queensland Motorsport; vehicle qualification and accuracy pending. |
| Performance measurement and comparison | Desktop log analysis, custom intervals, data-quality coverage, aligned overlays and native-render replay implemented. Synthetic tests cover interpolation, unit conversions, gaps and incomplete readings. GPS accuracy and native import remain pending. |
| Further customization | Original units, thresholds, start page and peak settings plus five display profiles, per-layout gauge selection and shift-light presentation. Arbitrary gauge placement and day/night automation remain future work. |

