"""Offline analysis of native HEZIFIED CSVs or explicitly mapped external logs."""
import argparse
import csv
import json
import math
from pathlib import Path
from statistics import median

MPH_TO_MPS = 0.44704
KMH_TO_MPH = 1 / 1.609344
STOP_MPH = 0.5
RANGES = {'0-30 mph': (STOP_MPH, 30), '0-60 mph': (STOP_MPH, 60),
          '0-100 mph': (STOP_MPH, 100), '60-130 mph': (60, 130),
          '100-200 km/h': (100 * KMH_TO_MPH, 200 * KMH_TO_MPH)}
DISTANCES = {'60 ft': 60 * .3048, '1/8 mile': 201.168, '1/4 mile': 402.336}

def numeric(value):
    try:
        result = float(value)
        return result if math.isfinite(result) else None
    except (ValueError, TypeError):
        return None

def split_samples(rows, time_col, speed_col, time_factor, speed_factor, max_gap):
    segments, current = [], []
    for row in rows:
        t, v = numeric(row.get(time_col)), numeric(row.get(speed_col))
        if t is None or v is None or v < 0:
            if current: segments.append(current)
            current = []
            continue
        point = (t * time_factor, v * speed_factor)
        if current and not 0 < point[0] - current[-1][0] <= max_gap:
            segments.append(current)
            current = []
        current.append(point)
    if current: segments.append(current)
    return [segment for segment in segments if len(segment) >= 2]

def crossing(a, b, value):
    if a[1] <= value <= b[1] and b[1] > a[1]:
        return a[0] + (b[0] - a[0]) * (value - a[1]) / (b[1] - a[1])
    return None

def speed_times(segments, low, high):
    times = []
    for segment in segments:
        start = None
        for a, b in zip(segment, segment[1:]):
            if b[1] < low: start = None
            if start is None: start = crossing(a, b, low)
            end = crossing(a, b, high)
            if start is not None and end is not None and end >= start:
                times.append(end - start)
                start = None
    return times

def distance_times(segments, distance):
    times = []
    for segment in segments:
        start, travelled = None, 0.0
        for a, b in zip(segment, segment[1:]):
            if b[1] <= STOP_MPH:
                start, travelled = None, 0.0
                continue
            if start is None:
                start = crossing(a, b, STOP_MPH)
                if start is None: continue
                a = (start, STOP_MPH)
            dt = b[0] - a[0]
            v0, v1 = a[1] * MPH_TO_MPS, b[1] * MPH_TO_MPS
            covered = (v0 + v1) * dt / 2
            if travelled + covered >= distance:
                remaining = distance - travelled
                lo, hi = 0.0, dt
                for _ in range(36):
                    mid = (lo + hi) / 2
                    position = v0 * mid + (v1 - v0) * mid * mid / (2 * dt)
                    if position < remaining: lo = mid
                    else: hi = mid
                times.append(a[0] + (lo + hi) / 2 - start)
                start, travelled = None, 0.0
            else: travelled += covered
    return times

def analyze(path, time_column=None, speed_column=None, time_unit=None, speed_unit=None, max_gap=.5):
    with Path(path).open(encoding='utf-8-sig', newline='') as handle:
        lines = handle.readlines()
    # MHD and other exporters may put informational lines before the actual CSV header.
    start = None
    for i, line in enumerate(lines[:30]):
        fields = next(csv.reader([line]), [])
        lower = [field.strip().lower() for field in fields]
        has_time = time_column in fields if time_column else any(v in lower for v in ('t_ms', 'time', 'time (s)', 'time (ms)', 'time_s'))
        has_speed = speed_column in fields if speed_column else any('speed' in v for v in lower)
        if has_time and has_speed:
            start = i
            break
    if start is None: raise ValueError('No CSV header with a recognized time and speed column')
    reader = csv.DictReader(lines[start:])
    columns = reader.fieldnames or []
    if not time_column: time_column = next((c for c in columns if c.strip().lower() in ('t_ms', 'time_ms', 'time', 'time (s)', 'time (ms)', 'time_s')), None)
    if not speed_column: speed_column = next((c for c in columns if c.lower() in ('speed_kmh', 'speed_mph') or 'vehicle speed' in c.lower() or c.lower().startswith('speed')), None)
    if time_column not in columns or speed_column not in columns: raise ValueError('Time or speed column unavailable; use explicit column options')
    if not time_unit:
        time_unit = 'ms' if 'ms' in time_column.lower() else 's'
    if not speed_unit:
        low = speed_column.lower()
        speed_unit = 'kmh' if 'kmh' in low or 'km/h' in low or 'kph' in low else 'mph' if 'mph' in low else None
    if not speed_unit: raise ValueError('Speed unit ambiguous; specify --speed-unit mph or kmh')
    rows = list(reader)
    segments = split_samples(rows, time_column, speed_column, .001 if time_unit == 'ms' else 1, KMH_TO_MPH if speed_unit == 'kmh' else 1, max_gap)
    def best(values):
        return {'count': len(values), 'best_seconds': round(min(values), 3) if values else None}
    intervals = [b[0] - a[0] for segment in segments for a, b in zip(segment, segment[1:])]
    metrics = {}
    for column in columns:
        if column in (time_column, 't_iso', 'mark', speed_column): continue
        values = [numeric(row.get(column)) for row in rows]
        numbers = [value for value in values if value is not None]
        if numbers:
            metrics[column] = {'min': min(numbers), 'max': max(numbers), 'mean': round(sum(numbers) / len(numbers), 4)}
    return {
        'samples': len(rows), 'contiguous_segments': len(segments),
        'median_sample_seconds': round(median(intervals), 4) if intervals else None,
        'maximum_accepted_gap_seconds': max_gap,
        'launch_threshold_mph': STOP_MPH,
        'timers': {label: best(speed_times(segments, low, high)) for label, (low, high) in RANGES.items()},
        'distance_timers': {label: best(distance_times(segments, distance)) for label, distance in DISTANCES.items()},
        'channel_metrics_in_original_units': metrics,
        'accuracy': 'Interpolated recorded speed, not GPS validation. Launch begins at 0.5 mph; gaps and missing values split a run.',
    }

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('files', nargs='+', type=Path)
    parser.add_argument('--time-column')
    parser.add_argument('--speed-column')
    parser.add_argument('--time-unit', choices=('s', 'ms'))
    parser.add_argument('--speed-unit', choices=('mph', 'kmh'))
    parser.add_argument('--max-gap', type=float, default=.5)
    args = parser.parse_args()
    if args.max_gap <= 0: parser.error('--max-gap must be positive')
    for file in args.files:
        print(json.dumps({'file': file.name, **analyze(file, args.time_column, args.speed_column, args.time_unit, args.speed_unit, args.max_gap)}, indent=2))
