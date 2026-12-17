"""Compare native frames across releases or enforce deterministic reproduction."""
import argparse
import hashlib
from pathlib import Path
import struct
import json
from collections import Counter

def inventory(root):
    if not root.is_dir():
        raise SystemExit('Missing preview folder')
    result={}
    for p in root.rglob('*.png'):
        raw=p.read_bytes()
        if not raw.startswith(b'\x89PNG\r\n\x1a\n'):
            raise ValueError(p.name)
        result[p.relative_to(root).as_posix()]=(struct.unpack('>II',raw[16:24]),hashlib.sha256(raw).hexdigest())
    if not result:
        raise SystemExit('No frames')
    return result

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('before',type=Path)
    parser.add_argument('after',type=Path)
    parser.add_argument('--strict',action='store_true')
    parser.add_argument('--output',type=Path)
    args=parser.parse_args()
    first,second=inventory(args.before),inventory(args.after)
    states={}
    for k in sorted(first.keys()|second.keys()):
        states[k]=('added' if k not in first else 'removed' if k not in second else
                   'resized' if first[k][0]!=second[k][0] else
                   'changed' if first[k]!=second[k] else 'identical')
    if args.output:
        args.output.write_text(json.dumps(states,indent=2)+'\n',encoding='utf8')
    print(dict(Counter(states.values())))
    if args.strict and set(states.values())!={'identical'}:
        raise SystemExit('Image regression')
