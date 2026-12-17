# Host rendering performance

PC preview measurement with Node.js v26.15.0; 20 frames per layout using the shared synthetic fixture and host software replay.

| Layout | Draw recording median | Software replay median | Replay maximum |
|---|---:|---:|---:|
| PHANTOM | 0.52 ms | 14.38 ms | 27.33 ms |
| APEX | 0.41 ms | 11.88 ms | 17.77 ms |
| VELOCITY | 0.36 ms | 8.81 ms | 12.50 ms |
| STEALTH | 0.27 ms | 5.45 ms | 8.44 ms |
| CIRCUIT | 0.39 ms | 16.96 ms | 31.23 ms |

Process RSS at the end of this run was about 96 MiB, including the renderer and comparison image buffers. These desktop measurements are illustrative; MGU frame rate, CPU, memory, thermal behavior and diagnostic polling cost remain unmeasured.

Reproduce locally in a shell with HEZIFIED_BENCHMARK set to 20.

```sh
node tools/preview_layouts.js dist/hezified preview/layouts
```

The benchmark writes `preview/layouts/performance.json`.
