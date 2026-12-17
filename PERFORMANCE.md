# Host rendering performance

Desktop Node.js v26.15.0. Both candidates used the same synthetic values, 40 frames per layout, with the native recorder and software renderer.

| Layout | 0.1.0 recording median (ms) | 0.2.0 recording median (ms) | 0.1.0 software replay median (ms) | 0.2.0 replay median / p95 (ms) |
|---|---:|---:|---:|---:|
| PHANTOM | 0.47 | 0.46 | 16.54 | 17.32 / 21.28 |
| APEX | 0.36 | 0.39 | 13.47 | 14.03 / 19.23 |
| VELOCITY | 0.27 | 0.34 | 7.94 | 9.06 / 11.67 |
| STEALTH | 0.31 | 0.28 | 5.58 | 5.51 / 6.72 |
| CIRCUIT | 0.27 | 0.32 | 16.83 | 19.19 / 24.64 |

The 600-frame shared stress harness reuses a recorder and canvas, changes telemetry each frame, switches layouts every 12 frames, changes profiles and units, and forces heap collection before and after the run.

| Metric | 0.1.0-beta | 0.2.0-beta |
|---|---:|---:|
| Median frame | 11.51 ms | 12.10 ms |
| p95 | 17.56 ms | 19.45 ms |
| p99 | 21.79 ms | 26.78 ms |
| CPU total | 6.94 s | 7.44 s |
| Wall duration | 6.82 s | 7.27 s |
| Post-GC heap growth | 299,000 bytes | 313,984 bytes |
| RSS growth | 1,212,416 bytes | 1,175,552 bytes |

An integrated emulator run recorded startup in approximately 125 ms, five layout frame median 32 ms and 18 rapid page switches in approximately 1.34 s. These desktop results suggest additional drawing cost for the expanded information. Steady-number caches cap at 400 entries, invalidate by view/unit/age and are independent of telemetry polling. Pending reports connect only while necessary. No sustained MGU performance, native GPU rendering, vehicle thermals or vehicle-memory behavior is established by this short benchmark.

Reproduce:

```sh
node --expose-gc tools/benchmark_display.js dist/hezified preview/stress-performance.json 600
```

Set HEZIFIED_BENCHMARK=40 before running tools/preview_layouts.js for the per-layout draw and replay statistics.
