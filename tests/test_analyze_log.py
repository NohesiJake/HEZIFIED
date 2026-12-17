import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from analyze_log import analyze, speed_times, split_samples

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

if __name__ == '__main__': unittest.main()
