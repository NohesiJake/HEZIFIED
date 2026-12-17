# Offline log analysis and replay

Run these tools on a desktop with Python 3 and Node.js. They use recorded or synthetic CSV data and isolated local rendering. No head-unit application entry point, vehicle adapter or diagnostic transport is loaded by replay.

## Analysis

```sh
python3 tools/analyze_log.py recorded.csv --interval 20:70
python3 tools/compare_logs.py first.csv second.csv --output comparison.html
```

The analysis includes 0–30/60/100 mph, 60–130 mph, 100–200 km/h, custom speed intervals, 60-foot/eighth-/quarter-mile distance estimates, channel coverage and original-unit statistics, paired boost deviation, intake-temperature change, calculated acceleration and observed gear changes. Distance estimates integrate recorded road speed from a 0.5 mph launch threshold. The 0.5-second gap threshold is configurable. Missing or implausible values and time discontinuities split the valid sample intervals.

An external CSV such as an MHD export can include a metadata preamble. Map columns explicitly when they differ from the native CSV:

```sh
python3 tools/analyze_log.py external.csv --time-column "Time" --time-unit s --speed-column "Vehicle Speed" --speed-unit mph --map "boost_bar=Boost (PSI),psi"
```

Supported canonical target fields and units are declared in `tools/analyze_log.py`. Explicitly mapped fuel pressure, temperature, torque and power units are converted before comparison. The HTML comparator overlays compatible traces in elapsed-time, RPM or speed alignment and displays valid/missing/invalid counts and side-by-side statistics. RPM/speed alignment follows the longest strictly increasing contiguous segment per channel to prevent conflating repeated pulls.

These are recorded-data estimates. Missing gearbox mode, redline and eligibility context prevent a reliable offline manual-upshift classification, though the app's upstream-derived Pull Coach assessment uses that context in simulation. Sampling resolution, source freshness in legacy CSVs and road-speed accuracy are open limitations.

## Replay

```sh
python3 kit/tools/build.py --preview-only hezified
python3 tools/replay.py recorded.csv --output replay-output
```

Open the generated `index.html` from the output folder. Select one of the five actual native dashboard renders, play/pause, restart, seek, or change playback speed. For long logs the tool samples frames, preserving gap transitions and the endpoints. Replay rejects unordered timestamps, and intervals exceeding the allowed gap display missing readings. A replay contains images of recorded telemetry, so choose local output folders and keep real logs and results private.

The reproducible synthetic demos are produced by `python3 tools/offline_preview.py`. They are included in the offline preview ZIP. Vehicle testing and GPS-grade validation remain pending.
