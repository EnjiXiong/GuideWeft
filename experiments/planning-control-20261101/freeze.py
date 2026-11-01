import argparse,datetime,hashlib,json
from pathlib import Path
ROOT=Path(__file__).resolve().parent
p=argparse.ArgumentParser();p.add_argument('--verify',action='store_true');args=p.parse_args()
manifest=ROOT/'freeze.json'
if args.verify:
    for n,h in json.loads(manifest.read_text())['files'].items():
        assert hashlib.sha256((ROOT/n).read_bytes()).hexdigest()==h,n
    print('Planning experiment freeze verified')
else:
    names=['PROTOCOL.md','freeze.py','run.py','browser.mjs','contracts.py','provider.py','local_worker.py','pixel_regions.py','prompts.py','environment.json',
           'fixtures/cases.json','fixtures/development.json','fixtures/schedule.json','fixtures/portal.html',
           '../task-efficiency-20261101/adapters/vlx_nf4.py']
    value={'createdUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'baseline':'51d7aa1164b919b316ef062e3988e5e195a83621',
           'files':{n:hashlib.sha256((ROOT/n).read_bytes()).hexdigest() for n in names}}
    with manifest.open('x') as f:json.dump(value,f,indent=2);f.write('\n')
    print('Planning experiment frozen',len(names))
