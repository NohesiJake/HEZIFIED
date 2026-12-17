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
# Native logger identifiers stay unchanged. External headers whose units are
# ambiguous must be explicitly mapped; conversions below are deterministic.
FIELDS = {
    'rpm': ('rpm', 0, 12000), 'speed_kmh': ('kmh', 0, 450),
    'gear': ('gear', 0, 20), 'boost_bar': ('bar', -2, 10),
    'boost_target_bar': ('bar', -2, 10), 'lambda': ('lambda', .2, 3),
    'iat_c': ('c', -60, 220), 'oil_c': ('c', -60, 220),
    'coolant_c': ('c', -80, 220), 'gearbox_c': ('c', -80, 220),
    'ambient_c': ('c', -80, 100), 'throttle_pct': ('pct', 0, 100),
    'timing_deg': ('deg', -90, 90), 'hpfp_bar': ('bar', 0, 1000),
    'lpfp_bar': ('bar', 0, 40), 'torque_nm': ('nm', -3000, 3000),
    'power_kw': ('kw', -1500, 2500), 'brake_on': ('bool', 0, 1),
    'g_lat': ('g', -10, 10), 'g_long': ('g', -10, 10), 'ethanol_pct': ('pct', 0, 100),
}
COMPARE_FIELDS = ('boost_bar', 'boost_target_bar', 'hpfp_bar', 'lpfp_bar',
                  'iat_c', 'oil_c', 'coolant_c', 'gearbox_c', 'lambda', 'timing_deg',
                  'ethanol_pct', 'throttle_pct', 'rpm', 'speed_kmh', 'gear')
CONVERSIONS = {
    ('mph', 'kmh'): lambda n: n * 1.609344,
    ('psi', 'bar'): lambda n: n / 14.5037738,
    ('kpa', 'bar'): lambda n: n / 100,
    ('mpa', 'bar'): lambda n: n * 10,
    ('f', 'c'): lambda n: (n - 32) * 5 / 9,
    ('hp', 'kw'): lambda n: n * .745699872,
    ('lb-ft', 'nm'): lambda n: n * 1.355817948,
}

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

def import_log(path, time_column=None, speed_column=None, time_unit=None, speed_unit=None, mappings=None):
    """Read native or explicitly mapped external telemetry without editing inputs."""
    mappings = dict(mappings or {})
    with Path(path).open(encoding='utf-8-sig', newline='') as handle:
        lines = handle.readlines()
    if not lines:
        raise ValueError('Empty CSV')
    time_aliases = ('t_ms', 'time_ms', 'time', 'time (s)', 'time (ms)', 'time_s')
    start = None
    for i, line in enumerate(lines[:30]):
        fields = next(csv.reader([line]), [])
        lower = [field.strip().lower() for field in fields]
        has_time = time_column in fields if time_column else any(v in lower for v in time_aliases)
        has_telemetry = any(name in FIELDS or 'speed' in name for name in lower) or any(col in fields for col, _ in mappings.values())
        if has_time and (has_telemetry or (speed_column is not None and speed_column in fields)):
            start = i
            break
    if start is None:
        raise ValueError('No CSV header with a recognized time and telemetry column')
    reader = csv.DictReader(lines[start:])
    columns = reader.fieldnames or []
    if len(set(columns)) != len(columns):
        raise ValueError('Duplicate CSV column name')
    if not time_column:
        time_column = next((c for c in columns if c.strip().lower() in time_aliases), None)
    if time_column not in columns:
        raise ValueError('Time column unavailable; use explicit column options')
    if not time_unit:
        time_unit = 'ms' if 'ms' in time_column.lower() else 's'
    if time_unit not in ('ms', 's'):
        raise ValueError('Unsupported time unit')
    if not speed_column:
        speed_column = next((c for c in columns if c.lower() in ('speed_kmh', 'speed_mph') or 'vehicle speed' in c.lower() or c.lower().startswith('speed')), None)
    if speed_column and 'speed_kmh' not in mappings:
        if speed_column not in columns:
            raise ValueError('Speed column unavailable')
        if not speed_unit:
            low = speed_column.lower()
            speed_unit = 'kmh' if 'kmh' in low or 'km/h' in low or 'kph' in low else 'mph' if 'mph' in low else None
        if not speed_unit:
            raise ValueError('Speed unit ambiguous; specify --speed-unit mph or kmh')
        mappings['speed_kmh'] = (speed_column, speed_unit)
    selected = {key: (key, unit) for key, (unit, _, _) in FIELDS.items() if key in columns}
    selected.update(mappings)
    for key, (column, unit) in selected.items():
        if key not in FIELDS or column not in columns:
            raise ValueError(f'Unknown field mapping: {key} -> {column}')
        canonical = FIELDS[key][0]
        if unit != canonical and (unit, canonical) not in CONVERSIONS:
            raise ValueError(f'Incompatible units for {key}: {unit} to {canonical}')
    rows = list(reader)
    if any(None in row for row in rows):
        raise ValueError('Malformed CSV row contains additional columns')
    samples = []
    counters = {key: {'valid': 0, 'missing': 0, 'invalid': 0, 'unit': FIELDS[key][0]} for key in FIELDS}
    origin = None
    for row in rows:
        timestamp = numeric(row.get(time_column))
        if timestamp is not None:
            timestamp *= .001 if time_unit == 'ms' else 1
            if origin is None:
                origin = timestamp
        sample = {'time_s': timestamp - origin if timestamp is not None else None}
        for key, (canonical, minimum, maximum) in FIELDS.items():
            raw = row.get(selected[key][0]) if key in selected else None
            value = numeric(raw)
            if value is not None:
                unit = selected[key][1]
                if unit != canonical:
                    value = CONVERSIONS[unit, canonical](value)
                if not minimum <= value <= maximum:
                    value = None
            if raw is None or not str(raw).strip():
                counters[key]['missing'] += 1
            elif value is None:
                counters[key]['invalid'] += 1
            elif timestamp is not None:
                counters[key]['valid'] += 1
            else:
                counters[key]['invalid'] += 1
                value = None
            sample[key] = value
        samples.append(sample)
    return {'samples': samples, 'coverage': counters, 'columns': columns,
            'rows': rows, 'time_column': time_column, 'speed_column': speed_column,
            'time_unit': time_unit, 'mapping': selected}


def series_segments(samples, key, max_gap, axis='time_s'):
    """Split on missing data, timing discontinuities and reversed alignment axes."""
    segments, segment = [], []
    previous_time = None
    for sample in samples:
        t, x, value = sample.get('time_s'), sample.get(axis), sample.get(key)
        valid = all(v is not None and math.isfinite(v) for v in (t, x, value))
        discontinuity = previous_time is not None and (t is None or not 0 < t - previous_time <= max_gap)
        previous_time = t
        if not valid or discontinuity or (segment and x <= segment[-1][0]):
            if segment:
                segments.append(segment)
                segment = []
        if valid:
            segment.append((x, value))
    if segment:
        segments.append(segment)
    return segments


def analyze(path, time_column=None, speed_column=None, time_unit=None, speed_unit=None, max_gap=.5,
            mappings=None, custom_intervals=()):
    if max_gap <= 0:
        raise ValueError('Maximum sample gap must be positive')
    imported = import_log(path, time_column, speed_column, time_unit, speed_unit, mappings)
    samples, rows = imported['samples'], imported['rows']
    segments = split_samples(samples, 'time_s', 'speed_kmh', 1, KMH_TO_MPH, max_gap)
    def best(values):
        return {'count': len(values), 'best_seconds': round(min(values), 3) if values else None}
    intervals = [b[0] - a[0] for segment in segments for a, b in zip(segment, segment[1:])]
    metrics = {}
    for column in imported['columns']:
        if column in (imported['time_column'], 't_iso', 'mark', imported['speed_column']): continue
        values = [numeric(row.get(column)) for row in rows]
        numbers = [value for value in values if value is not None]
        if numbers:
            metrics[column] = {'min': min(numbers), 'max': max(numbers), 'mean': round(sum(numbers) / len(numbers), 4)}
    ranges = dict(RANGES)
    for low, high in custom_intervals:
        if not 0 <= low < high <= 280:
            raise ValueError('Custom interval must be increasing and within 0–280 mph')
        ranges[f'{low:g}-{high:g} mph'] = (max(STOP_MPH, low), high)
    coverage = imported['coverage']
    available_samples = sum(point['time_s'] is not None for point in samples)
    quality = 'insufficient' if available_samples < 2 else 'partial' if any(coverage[key]['valid'] < available_samples for key in ('rpm','speed_kmh','boost_bar','lambda','hpfp_bar','lpfp_bar','timing_deg')) else 'complete for listed fields'
    paired = [point['boost_bar'] - point['boost_target_bar'] for point in samples
              if point['boost_bar'] is not None and point['boost_target_bar'] is not None]
    acceleration = [(b[1] - a[1]) * MPH_TO_MPS / (b[0] - a[0])
                    for segment in segments for a, b in zip(segment, segment[1:])]
    intakes = [segment for segment in series_segments(samples, 'iat_c', max_gap) if len(segment) > 1]
    shifts = []
    for a, b in zip(samples, samples[1:]):
        t0, t1 = a['time_s'], b['time_s']
        if t0 is None or t1 is None or not 0 < t1 - t0 <= max_gap:
            continue
        if a['gear'] is not None and b['gear'] is not None and a['gear'] != b['gear']:
            shifts.append({'seconds': round(t1, 3), 'from': a['gear'], 'to': b['gear'], 'pre_shift_rpm': a['rpm']})
    return {
        'samples': len(rows), 'contiguous_segments': len(segments),
        'median_sample_seconds': round(median(intervals), 4) if intervals else None,
        'maximum_accepted_gap_seconds': max_gap,
        'launch_threshold_mph': STOP_MPH,
        'timers': {label: best(speed_times(segments, low, high)) for label, (low, high) in ranges.items()},
        'distance_timers': {label: best(distance_times(segments, distance)) for label, distance in DISTANCES.items()},
        'channel_metrics_in_original_units': metrics,
        'channel_coverage': coverage, 'data_coverage': quality,
        'invalid_timestamp_samples': len(rows) - available_samples,
        'boost_deviation_bar': {'paired_samples': len(paired), 'max_over_target': round(max(paired), 3) if paired else None,
                               'max_under_target': round(min(paired), 3) if paired else None},
        'intake_temperature_max_rise_c': round(max(seg[-1][1] - seg[0][1] for seg in intakes), 2) if intakes else None,
        'peak_calculated_acceleration_mps2': round(max(acceleration), 2) if acceleration else None,
        'observed_gear_changes': shifts,
        'accuracy': 'Interpolated recorded speed, no GPS validation. Launch begins at 0.5 mph; gaps and missing values split a run. Recorded data freshness and shift eligibility may be unknown.',
    }


def compare_logs(left, right, *, axis='time_s', max_gap=.5, fields=COMPARE_FIELDS, **options):
    """Return aligned trace segments in canonical units, safe for offline overlays."""
    if axis not in ('time_s', 'rpm', 'speed_kmh'):
        raise ValueError('Alignment must be time_s, rpm or speed_kmh')
    if max_gap <= 0:
        raise ValueError('Maximum sample gap must be positive')
    a, b = [import_log(file, **options) for file in (left, right)]
    channels = {}
    for key in fields:
        if key not in FIELDS:
            raise ValueError(f'Unknown comparison field: {key}')
        first, second = [series_segments(data['samples'], key, max_gap, axis) for data in (a, b)]
        if axis != 'time_s':
            # Compare each log's longest increasing observed segment to avoid
            # mixing multiple pulls with the same RPM or road speed.
            first = [max(first, key=lambda s: s[-1][0] - s[0][0])] if first else []
            second = [max(second, key=lambda s: s[-1][0] - s[0][0])] if second else []
        channels[key] = {'unit': FIELDS[key][0], 'left': first, 'right': second,
                         'available_both': bool(a['coverage'][key]['valid'] and b['coverage'][key]['valid']),
                         'coverage_left': a['coverage'][key], 'coverage_right': b['coverage'][key]}
    return {'axis': axis, 'max_gap_seconds': max_gap, 'channels': channels,
            'labels': [Path(left).name, Path(right).name],
            'method': 'Relative elapsed time or longest strictly increasing alignment segment per log; disconnected intervals remain separate.'}


def parse_mapping(value):
    try:
        target, remainder = value.split('=', 1)
        column, unit = remainder.rsplit(',', 1)
    except ValueError as error:
        raise argparse.ArgumentTypeError('Use FIELD=CSV COLUMN,UNIT') from error
    if target not in FIELDS:
        raise argparse.ArgumentTypeError('Unknown target field: ' + target)
    return target, (column, unit)


def parse_interval(value):
    try:
        low, high = map(float, value.split(':'))
        return low, high
    except ValueError as error:
        raise argparse.ArgumentTypeError('Use LOW:HIGH in mph') from error

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('files', nargs='+', type=Path)
    parser.add_argument('--time-column')
    parser.add_argument('--speed-column')
    parser.add_argument('--time-unit', choices=('s', 'ms'))
    parser.add_argument('--speed-unit', choices=('mph', 'kmh'))
    parser.add_argument('--max-gap', type=float, default=.5)
    parser.add_argument('--map', action='append', type=parse_mapping, default=[], help='explicit external FIELD=CSV COLUMN,UNIT')
    parser.add_argument('--interval', action='append', type=parse_interval, default=[], help='custom LOW:HIGH interval in mph')
    parser.add_argument('--compare', choices=('time_s', 'rpm', 'speed_kmh'), help='compare two logs')
    args = parser.parse_args()
    if args.max_gap <= 0: parser.error('--max-gap must be positive')
    options = dict(time_column=args.time_column, speed_column=args.speed_column,
                   time_unit=args.time_unit, speed_unit=args.speed_unit, mappings=dict(args.map))
    if args.compare:
        if len(args.files) != 2:
            parser.error('--compare requires exactly two CSV files')
        print(json.dumps(compare_logs(*args.files, axis=args.compare, max_gap=args.max_gap, **options), indent=2))
    else:
        for file in args.files:
            print(json.dumps({'file': file.name, **analyze(file, max_gap=args.max_gap, custom_intervals=args.interval, **options)}, indent=2))
