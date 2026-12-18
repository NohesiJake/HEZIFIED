import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from analyze_log import analyze, compare_logs, import_log, series_segments, speed_times, split_samples

class AnalysisTests(unittest.TestCase):
    def test_native_log(self):
        with tempfile.TemporaryDirectory() as folder:
            file = Path(folder) / 'synthetic.csv'
            file.write_text('t_ms,speed_kmh,rpm\n' + '\n'.join(f'{i*100},{i*1.609344},{1000+i*30}' for i in range(141)), encoding='utf-8')
            report = analyze(file)
            self.assertAlmostEqual(report['timers']['0-60 mph']['best_seconds'], 5.95, places=2)
            self.assertAlmostEqual(report['timers']['60-130 mph']['best_seconds'], 7.0, places=2)
            self.assertEqual(report['channel_metrics_in_original_units']['rpm']['max'], 5200)
            self.assertGreater(report['distance_timers']['60 ft']['count'], 0)
    def test_gap_does_not_create_timer(self):
        samples = split_samples([{'t':'0','v':'0'},{'t':'0.2','v':'10'},{'t':'8','v':'60'}], 't','v',1,1,.5)
        self.assertEqual(speed_times(samples,.5,60), [])
    def test_ambiguous_external_speed(self):
        with tempfile.TemporaryDirectory() as folder:
            file = Path(folder) / 'external.csv'
            file.write_text('Time,Vehicle speed\n0,0\n.1,4\n')
            with self.assertRaisesRegex(ValueError, 'ambiguous'): analyze(file)
            self.assertEqual(analyze(file, speed_unit='mph')['samples'], 2)

    def test_custom_interval_and_coverage(self):
        with tempfile.TemporaryDirectory() as folder:
            file = Path(folder) / 'synthetic.csv'
            file.write_text('t_ms,speed_kmh,rpm,boost_bar,boost_target_bar,hpfp_bar,lambda,gear\n' +
                            '\n'.join(f'{i*100},{i*1.609344},{1000+i*20},1.2,1.0,220,0.84,{2 if i < 40 else 3}'
                                      for i in range(81)), encoding='utf-8')
            report = analyze(file, custom_intervals=[(20, 75)])
            self.assertAlmostEqual(report['timers']['20-75 mph']['best_seconds'], 5.5, places=3)
            self.assertEqual(report['data_coverage'], 'partial')
            self.assertEqual(report['channel_coverage']['lpfp_bar']['missing'], 81)
            self.assertEqual(report['boost_deviation_bar']['paired_samples'], 81)
            self.assertAlmostEqual(report['boost_deviation_bar']['max_over_target'], .2)
            self.assertEqual(report['observed_gear_changes'][0]['to'], 3)

    def test_import_units_and_invalid_readings(self):
        with tempfile.TemporaryDirectory() as folder:
            file = Path(folder) / 'synthetic.csv'
            file.write_text('MHD export fixture\nTime (s),Vehicle Speed (mph),Boost (PSI),IAT (F),RPM\n'
                            '0,10,14.5037738,86,2500\n.1,12,999,104,2600\n.2,14,,NaN,2700\n',
                            encoding='utf-8')
            imported = import_log(file, mappings={'boost_bar': ('Boost (PSI)', 'psi'), 'iat_c': ('IAT (F)', 'f'),
                                                 'rpm': ('RPM', 'rpm')})
            self.assertAlmostEqual(imported['samples'][0]['boost_bar'], 1)
            self.assertAlmostEqual(imported['samples'][0]['iat_c'], 30)
            self.assertIsNone(imported['samples'][1]['boost_bar'])
            self.assertEqual(imported['coverage']['boost_bar']['invalid'], 1)
            self.assertEqual(imported['coverage']['boost_bar']['missing'], 1)
            with self.assertRaisesRegex(ValueError, 'Incompatible units'):
                import_log(file, mappings={'boost_bar': ('Boost (PSI)', 'f')})

    def test_compare_gap_and_reversed_axis(self):
        with tempfile.TemporaryDirectory() as folder:
            a, b = [Path(folder) / f'{name}.csv' for name in ('left', 'right')]
            a.write_text('t_ms,rpm,speed_kmh,boost_bar\n0,1000,0,0\n100,2000,20,1\n'
                         '200,3000,40,1.4\n4000,3250,45,1.9\n4100,1250,55,1\n', encoding='utf-8')
            b.write_text('t_ms,rpm,speed_kmh,boost_bar\n0,1000,0,0\n100,2400,30,1\n200,3000,60,1.6\n', encoding='utf-8')
            time = compare_logs(a, b)['channels']['boost_bar']
            self.assertEqual(len(time['left']), 2)
            rpm = compare_logs(a, b, axis='rpm')['channels']['boost_bar']
            self.assertEqual(rpm['left'][0][-1][0], 3000)
            self.assertEqual(rpm['right'][0][-1][0], 3000)
            self.assertFalse(compare_logs(a, b)['channels']['lambda']['available_both'])
            self.assertEqual(len(series_segments(import_log(a)['samples'], 'boost_bar', .5)), 2)

    def test_partial_import_no_speed(self):
        with tempfile.TemporaryDirectory() as folder:
            file = Path(folder) / 'rpm.csv'
            file.write_text('t_ms,rpm\n0,2000\n100,3000\n200,4000\n', encoding='utf-8')
            result = analyze(file)
            self.assertIsNone(result['timers']['0-60 mph']['best_seconds'])
            self.assertEqual(result['data_coverage'], 'partial')

if __name__ == '__main__': unittest.main()
