# Host display benchmark · v0.3.0-beta

600 timed desktop software redraws per run after 40 warmups, Node 26.15.0. Layout changes every 12 frames and profile every 60. Run node --expose-gc tools/benchmark_display.js dist/hezified preview/stress.json 600 all after staging. Omit all for the original five.

Set | Median ms | p95 ms | p99 ms | Heap delta bytes
---|---|---|---|---
0.2 shared five | 14.88 | 25.01 | 30.17 | 314696
0.3 shared five | 13.05 | 22.16 | 28.27 | 401928
0.3 all eight | 11.40 | 28.70 | 35.95 | 487176

The all-layout run reached 47.68 ms maximum. The shared five had lower measured median and p95 but higher retained heap in this sample. Different layout mixes and machine load limit comparison. These are single-run development observations, without transport, GPU, SDK or head-unit timing. A finite heap change cannot rule out leaks. TRACE is bounded to 98 entries. Diagnostic cadence is inherited and logger selection takes priority. Sustained responsiveness, resource use, wake/sleep and battery impact still need real qualification.
