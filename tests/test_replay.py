import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'tools'))
from analyze_log import import_log
from compare_logs import build_comparison
from replay import prepare_frames


class ReplayTests(unittest.TestCase):
    def test_missing_data_inserted_during_gap(self):
        frames = prepare_frames([{'time_s': 0, 'rpm': 1000}, {'time_s': .1, 'rpm': 2000},
                                 {'time_s': 2, 'rpm': 3000}], max_gap=.5)
        self.assertEqual(len(frames), 4)
        self.assertAlmostEqual(frames[2]['time_s'], .6)
        self.assertIsNone(frames[2]['rpm'])
        self.assertTrue(frames[2]['gap'])

    def test_unordered_timestamps_rejected(self):
        with self.assertRaisesRegex(ValueError, 'strictly increasing'):
            prepare_frames([{'time_s': 1}, {'time_s': .2}])
        with self.assertRaisesRegex(ValueError, 'valid'):
            prepare_frames([{'time_s': 0}, {'time_s': None}])

    def test_downsampling_preserves_acquisition_gap(self):
        source = [{'time_s': i / 10, 'rpm': 1000+i} for i in range(20)]
        source += [{'time_s': 3 + i / 10, 'rpm': 1500+i} for i in range(20)]
        frames = prepare_frames(source, max_frames=8)
        self.assertEqual(len(frames), 8)
        self.assertEqual(frames[0], source[0])
        self.assertEqual(frames[-1], source[-1])
        self.assertTrue(any(frame.get('gap') for frame in frames))

    def test_local_overlay_does_not_modify_inputs(self):
        with tempfile.TemporaryDirectory() as folder:
            left, right, output = [Path(folder) / v for v in ('left.csv', 'right.csv', 'comparison.html')]
            source = 't_ms,rpm,boost_bar,speed_kmh\n0,1000,.1,0\n100,2000,.5,10\n'
            left.write_text(source, encoding='utf-8')
            right.write_text(source, encoding='utf-8')
            build_comparison(left, right, output)
            page = output.read_text(encoding='utf-8')
            self.assertIn('rpm', page)
            self.assertIn('coverage_left', page)
            self.assertNotIn('https://', page)
            self.assertEqual(left.read_text(), source)
            self.assertEqual(right.read_text(), source)


if __name__ == '__main__':
    unittest.main()
