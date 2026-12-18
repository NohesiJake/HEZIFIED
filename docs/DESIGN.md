> Historical record through 0.2.0. See [current release](../RELEASE_NOTES.md), [validation](../TEST_RESULTS.md) and [capabilities](CLUSTER_CAPABILITIES.md).

# HEZIFIED design

The visual system uses Phantom Black `#080D16`, Deep Navy `#101B29`, Electric Blue `#0088FF`, Ice Blue `#64B5FF` and Platinum `#E8EEF5`. Amber indicates attention, red warning/critical states, and green positive status. Text state labels accompany important temperature and availability indications. All five dashboards use the same data contract.

| Surface | PHANTOM | APEX | VELOCITY | STEALTH | CIRCUIT |
| --- | --- | --- | --- | --- | --- |
| Main dashboard | Premium rounded data cards, centered speed/gear | Dominant central circular tachometer | Full-width continuous RPM band and lower metrics | Near-black open typography and fine dividers | Dense track-style column gauges |
| Engine information | Framed turbo and port view | Rounded engine readout panels | Horizontal accent lines and straight panels | Low-contrast frames | Square instrumentation panels |
| Thermals | Balanced data cards with sparklines | Rounded cards | Horizontal panel accents | Thin edges and subdued field | Square-edged telemetry tiles |
| Fuel/ignition | Full original detail tiles and trends | Rounded containers | Straight, horizontal geometry | Reduced chrome | Dense engineering grid |
| Settings | Quick settings cards and selector | Rounded groups | Linear groups | Subtle dividers | Compact square groups |
| Datalogger | Framed channel grid and graph | Rounded graph/control containers | Horizontal graph accent | Dark flat fields | Compact data grid |
| ID7 panel | Three-part cockpit | Central tach arc | Heavy RPM band | Fine RPM line and minimal borders | Square gauge regions |
| ID8 widget | Framed data display | Compact rev ring around gear | Broad rev bar | Thin rev line | Square instruments/dense cells |
| HUD | Slanted segmented shift/boost strips | Rounded segments | Continuous blue bars | Thin HUD bars | Fine 24-segment strips |

The five distinct main geometries are implemented and rendered from an identical synthetic data set. The 0.2.0 secondary pages have updated cards, typography, data coverage and honest availability presentation. The five ID7, ID8 and HUD compositions have their own data grouping and proportions. Presentation profiles, per-layout gauge selection and shift-light style change appearance only. Existing factory and legacy display choices remain selectable.

## Preview evidence

- [Dashboard comparison](screenshots/compare.png)
- [Engine live information](screenshots/engine-live.png), [thermals](screenshots/thermals.png), [fuel and ignition](screenshots/fuel-ignition.png), [settings layout selector](screenshots/settings-layout-picker.png), [datalogger](screenshots/datalogger.png)
- [ID7 PHANTOM](screenshots/id7-phantom.png), [ID7 APEX](screenshots/id7-apex.png), [ID7 VELOCITY](screenshots/id7-velocity.png), [ID7 STEALTH](screenshots/id7-stealth.png), [ID7 CIRCUIT](screenshots/id7-circuit.png)
- [ID8 PHANTOM](screenshots/id8-phantom.png), [ID8 APEX](screenshots/id8-apex.png), [ID8 VELOCITY](screenshots/id8-velocity.png), [ID8 STEALTH](screenshots/id8-stealth.png), [ID8 CIRCUIT](screenshots/id8-circuit.png)
- [HUD PHANTOM](screenshots/hud-phantom.png), [HUD APEX](screenshots/hud-apex.png), [HUD VELOCITY](screenshots/hud-velocity.png), [HUD STEALTH](screenshots/hud-stealth.png), [HUD CIRCUIT](screenshots/hud-circuit.png)

The cluster drawings use the original renderer target placement rules. The legacy ID7 bitmap composites omit GPU shader needles and arcs, which require the physical renderer. Actual native visibility, warning priority and performance remain hardware verification pending.
