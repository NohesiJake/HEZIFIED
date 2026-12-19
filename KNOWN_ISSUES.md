# Known limits · 0.5.3-DEV05

No B58 or S58 software is approved for the new DME readings. The default schedule has insufficient spare time. All three groups cannot be refreshed together in one second within the existing limits. Unknown response extensions remain rejected. See [compatibility questions](docs/REPLY-FORMATS.md) and the [integration record](docs/DEV04-INTEGRATION.md).

Keep DEV02 vehicle testing on hold. ID8 R02 showed six releases without confirmed display output. A first-pixel race was reproduced offline. The installed renderer version and physical cause remain unverified. The earlier ID7 exception remains unattributed. Availability of RPM with the engine off and busy-link behavior on real units are unknown. An absent RPM reading blocks clearing. If a rescan fails, the display identifies the previous scan. See [DEV03](docs/DEV03.md).

No qualified vehicle, verified installation or SDK-linked package. No ID8 full-panel target. Actual widget masking and HUD projection are unknown. Panorama is experimental and uses a mode hint. The ID7 composite is scaled. Feature controls retain their upstream vehicle dependencies. Never assume missing ethanol is zero. Under logging load, budgeted readings can be unavailable. See MISSING_FEATURES.md and docs/CLUSTER_CAPABILITIES.md.
