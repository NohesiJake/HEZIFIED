# DEV03 panel measurements

The [current measurements](docs/DEV03.md) cover image submissions and reconstructed pixels. The older timing samples below describe previous host builds.

# Host rendering performance · v0.3.2-beta

The clean build at 2c57c6d completed 1,000 dashboard selections and 1,000 page changes. Dashboard median and p95 were 11.85 and 28.33 ms. Page changes measured 28.10 and 48.31 ms. No application errors or growth in listeners, timers or subscriptions were observed. The isolated shutdown released all three main timers.

A separate paired desktop check rotated all ten layouts in 80-frame blocks, alternating logging off, on, on and off for four rounds after warm-up. With 640 frames per condition, the median was 9.23 ms off and 9.62 ms on. The p95 was 19.73 ms off and 20.08 ms on. These samples include layout switching. Host load, storage latency and runtime differences limit comparisons. Real MGU performance, USB writes and power-loss durability remain unmeasured.

## Prior v0.3.1-beta run

See TEST_RESULTS.md for the prior 2,003-frame software emulator run and measured memory. The full export records checkpoint heap, RSS and external-buffer usage. The dashboard median was 10.01 ms and p95 20.14 ms. Page rendering median was 29.59 ms and p95 45.56 ms. No settings listener, main timer or subscription count grew. Three main timers were released on isolated shutdown.

The previous 0.3.0 host benchmark is preserved on development/v0.3.0. Measurements use different render mixes and instrumentation and should not be compared as a controlled hardware benchmark.
