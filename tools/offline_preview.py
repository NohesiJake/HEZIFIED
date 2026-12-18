"""Generate repeatable desktop replay and log comparison from synthetic telemetry."""
import argparse
import csv
from pathlib import Path
import tempfile

from compare_logs import build_comparison
from replay import build_replay

ROOT = Path(__file__).resolve().parents[1]
COLUMNS = ['t_ms','rpm','speed_kmh','gear','boost_bar','boost_target_bar','lambda','iat_c',
           'oil_c','coolant_c','gearbox_c','throttle_pct','timing_deg','hpfp_bar',
           'lpfp_bar','torque_nm','power_kw','g_lat','g_long','brake_on']


def synthetic(file, offset=0):
    with file.open('w', newline='', encoding='utf-8') as handle:
        writer=csv.writer(handle)
        writer.writerow(COLUMNS)
        for i in range(20):
            rpm=1800+i*270
            time=i*100+(900 if i>=14 else 0)
            if i in (14,15):
                writer.writerow([time,rpm,40+i*5,3]+['']*(len(COLUMNS)-4))
                continue
            boost=round(.15+min(1.9,i*.12)+offset,3)
            torque=200+i*20
            writer.writerow([time,rpm,40+i*5,3 if i<17 else 4,boost,round(boost+.1,3),
                             .99-i*.007,30+i*.5,92,87,81,min(100,20+i*8),15-i*.2,
                             170+i*2,5.5-i*.035,torque,round(torque*rpm/9549,1),.1,.25+i*.01,0])


def main(stage, output):
    output.mkdir(parents=True,exist_ok=True)
    with tempfile.TemporaryDirectory() as folder:
        left,right=[Path(folder)/name for name in ('synthetic-a.csv','synthetic-b.csv')]
        synthetic(left)
        synthetic(right,offset=.12)
        count=build_replay(left,stage,output/'replay',max_frames=12)
        build_comparison(left,right,output/'comparison.html')
        frames=list((output/'replay'/'frames').glob('*.png'))
        if len(frames)!=10*count or not all(frame.stat().st_size>500 for frame in frames):
            raise RuntimeError('Replay frame inventory incomplete')
        print(f'Offline replay and comparison rendered: {count} frames × twelve layouts.')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--stage',type=Path,default=ROOT/'dist/hezified')
    parser.add_argument('--output',type=Path,default=ROOT/'preview')
    args=parser.parse_args()
    main(args.stage,args.output)
