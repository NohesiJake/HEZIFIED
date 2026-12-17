# Validation record

Historical baseline: the 0.1.0-beta milestone passed in the development checkout and a fresh extraction of Git commit `8dbf52c35215068b6233fcea1325ef2df82d072b`. The prior uploaded commit `e442ba11cf197da7e29f320793ec1e539845dd9f` was verified on the private overnight branch and its offline CI run succeeded.

For 0.2.0-beta, a fresh ZIP extraction of implementation checkpoint `c4ff2dd660f529404087b2789ae9626804dfe5c4` passed archive integrity, privacy, the complete offline suite and full-gallery rendering. The original 23 sleep checks, 20 Python tests, targeted data, renderer and secondary-page tests, all five dashboards, cluster/HUD, desktop replay and all scenarios passed.

The clean extraction matched 70 of 72 directly comparable tracked renders byte-for-byte. The two differences were the thermal and fuel history traces, caused by the real 1 Hz sampling interval advancing at different host times. The fixture clock now advances the history sampler deterministically. Two successive test runs produced identical hashes for Datalogger, Engine Live, Thermals and Fuel & ignition. The separate final release report records verification of the final packaged commit.

The real Store build requires the BMW OAP SDK, which is excluded from the repository. The offline staging directory and screenshots are PC preview artifacts. See [test results](../TEST_RESULTS.md) and [compatibility](COMPATIBILITY.md).
