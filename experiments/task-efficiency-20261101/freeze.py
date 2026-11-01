"""Create or verify a per-track immutable source/input manifest before model calls."""
import argparse
import datetime
import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('track', choices=['intention', 'grounding', 'guidance'])
parser.add_argument('--verify', action='store_true')
args = parser.parse_args()
path = ROOT / f'freeze-{args.track}.json'
if args.verify:
    manifest = json.loads(path.read_text())
    for name, sha in manifest['files'].items():
        if hashlib.sha256((REPO / name).read_bytes()).hexdigest() != sha:
            raise SystemExit('Frozen file changed: '+name)
    print('Verified freeze:', args.track)
else:
    names = ['PROTOCOL.md', 'freeze.py']
    if args.track == 'intention':
        names += ['fixtures/intention.json', 'fixtures/intention-schedule.json',
                  'run_intention.mjs', 'adapters/deepseek.mjs']
        extra = ['prototypes/aoi-companion/lib/task-intent.mjs',
                 'prototypes/aoi-companion/lib/task-router.mjs',
                 'prototypes/aoi-companion/lib/attention.mjs']
    elif args.track == 'grounding':
        names += ['fixtures/pages.json', 'fixtures/grounding.json',
                  'fixtures/grounding-schedule.json', 'run_grounding.py',
                  'adapters/vlx_nf4.py', 'adapters/grounding_prompt.txt']
        names += [str(p.relative_to(ROOT)) for p in (ROOT / 'fixtures').glob('p*.*')]
        names += ['fixtures/render-environment.json', 'environment-vlx.json']
        extra = []
    else:
        names += ['fixtures/guidance.json', 'run_guidance.mjs', 'adapters/deepseek.mjs']
        extra = ['prototypes/aoi-companion/lib/attention.mjs',
                 'prototypes/aoi-companion/lib/guidance.mjs']
    files = sorted(set([ROOT / name for name in names] + [REPO / name for name in extra]))
    manifest = {'track': args.track, 'createdUtc': datetime.datetime.now(datetime.timezone.utc).isoformat(),
                'productionBaseline': '71d70dcf81ac522b1f39ea2ddd79fc7de317f924',
                'files': {str(p.relative_to(REPO)): hashlib.sha256(p.read_bytes()).hexdigest() for p in files}}
    with path.open('x') as out:
        json.dump(manifest, out, indent=2)
        out.write('\n')
    print('Created freeze:', args.track, 'files:', len(files))
