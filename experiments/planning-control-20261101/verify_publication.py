"""Verify published freeze, schedule, zero-API controls and audited outcomes."""
import datetime,hashlib,json,math,subprocess,sys
from pathlib import Path
from contracts import score
ROOT=Path(__file__).resolve().parent
subprocess.run([sys.executable,str(ROOT/'freeze.py'),'--verify'],check=True)
def read(name):return json.loads((ROOT/name).read_text())
rows=[json.loads(x) for x in (ROOT/'results/attempt1.jsonl').read_text().splitlines()]
steps=[json.loads(x) for x in (ROOT/'results/attempt1.steps.jsonl').read_text().splitlines()]
schedule=read('fixtures/schedule.json');cases=read('fixtures/cases.json')
assert len(rows)==len(schedule)==72
assert [{k:r[k] for k in ['index','case','repeat','arm']} for r in rows]==schedule
assert all(r['deepseekCalls']==0 for r in rows if r['arm']!='deepseek_plan')
env=read('results/attempt1.environment.json');freeze=read('freeze.json')
assert env['completed']==72 and env['localNetworkDisabled'] and env['local']['networkDisabled']
assert datetime.datetime.fromisoformat(freeze['createdUtc'])<datetime.datetime.fromisoformat(env['startedUtc'])
audit=read('results/terminal-audit.json')
assert audit['episodes']==72 and audit['allOutcomesMatch'] and audit['modelCalls']==0
for row,record in zip(rows,audit['records'],strict=True):
    assert row['index']==record['trial']
    case=next(c for c in cases if c['id']==row['case'])
    failures=score(case,record['state'],record['terminal'],record['asked'],record['events'])
    if row['error']:failures.append(row['error'])
    assert failures==row['failures']==record['failures']
    assert row['success']==(not failures)
    assert row['validDecisions']==len([s for s in steps if s['trial']==row['index']])
    assert row['validDecisions']<=row['decisions']<=12
    total=sum(row[k] for k in ['planningMs','groundingMs','jointMs','observationMs','executionMs','proposalMs'])
    assert math.isfinite(row['latencyMs']) and 0<=row['latencyMs']-total<10
    assert row['failurePenalizedMs']==(row['latencyMs'] if row['success'] else 150000)
manifest=ROOT/'artifact-manifest.json'
if manifest.exists():
    for name,digest in read('artifact-manifest.json')['files'].items():
        assert hashlib.sha256((ROOT/name).read_bytes()).hexdigest()==digest,name
print(json.dumps({'episodes':72,'auditOutcomesMatch':True,'localArmApiCalls':0,'freezePredatesRun':True,'stageAccountingResidualBelowMs':10}))
