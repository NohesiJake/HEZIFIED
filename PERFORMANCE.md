# Host rendering performance · v0.3.1-beta

See TEST_RESULTS.md for the current 2,003-frame software emulator run and measured memory. The full export records checkpoint heap, RSS and external-buffer usage. The dashboard median was 10.01 ms and p95 20.14 ms. Page rendering median was 29.59 ms and p95 45.56 ms. No settings listener, main timer or subscription count grew. Three main timers were released on isolated shutdown.

The previous 0.3.0 host benchmark is preserved on development/v0.3.0. Measurements use different render mixes and instrumentation and should not be compared as a controlled hardware benchmark.
