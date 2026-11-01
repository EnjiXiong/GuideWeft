"""Post-run, model-free replay of published control hits; never used by planners.

This checks the terminal rubric against reconstructed browser state. It does not
re-measure inference, re-select targets, or count as another model experiment.
"""
import copy,json,subprocess,sys
from pathlib import Path
from contracts import score
ROOT=Path(__file__).resolve().parent
rows=[json.loads(x) for x in (ROOT/'results/attempt1.jsonl').read_text().splitlines()]
steps=[json.loads(x) for x in (ROOT/'results/attempt1.steps.jsonl').read_text().splitlines()]
cases=json.loads((ROOT/'fixtures/cases.json').read_text())
p=subprocess.Popen([sys.argv[1],str(ROOT/'browser.mjs')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1)
assert json.loads(p.stdout.readline())['ready']
def request(data):
    p.stdin.write(json.dumps(data)+'\n');p.stdin.flush()
    r=json.loads(p.stdout.readline());assert 'error' not in r,r
    return r
audits=[]
try:
    for row in rows:
        case=copy.deepcopy(next(c for c in cases if c['id']==row['case']))
        snap=request({'op':'reset','configuration':{k:case[k] for k in ['language','domain','prefill']}})
        trajectory=[s for s in steps if s['trial']==row['index']]
        assert len(trajectory)==row['validDecisions']
        asked=[];events=[];terminal=None
        for decision in range(row['decisions']):
            event=case['event'];state=snap['oracle']['state']
            if event and not events and ((event['trigger']=='left_home' and state['page']!='home') or (event['trigger']=='entered_project_code' and state['values']['project_code']==case['facts']['project_code'])):
                events.append(event['trigger'])
            if decision>=len(trajectory):break  # Rejected model output dispatched nothing.
            step=trajectory[decision];action=step['action']
            assert state['page']==step['oracleBeforePage']
            if action['action'] in ['finish','blocked']:
                terminal=action['action'];break
            if action['action']=='ask':asked.append(action['field'])
            elif step.get('dispatched'):
                # Oracle hit is a post-run audit label, never a planner input.
                box=next(c['box'] for c in snap['oracle']['controls'] if c['key']==step['oracleHit'])
                result=request({'op':'act','action':action['action'],'x':(box[0]+box[2])/2,'y':(box[1]+box[3])/2,'value':action['value']})
                assert result['oracleHit']==step['oracleHit']
            snap=request({'op':'observe'})
        failures=score(case,snap['oracle']['state'],terminal,asked,events)
        if row['error']:failures.append(row['error'])
        assert failures==row['failures'],(row['index'],failures,row['failures'])
        assert (not failures)==row['success']
        assert terminal==row['terminal'] and len(asked)==row['questions'] and len(events)==row['correctionsReceived']
        audits.append({'trial':row['index'],'case':row['case'],'arm':row['arm'],'state':snap['oracle']['state'],'terminal':terminal,'asked':asked,'events':events,'failures':failures,'matchesRecordedOutcome':True})
    result={'audit':'post-run deterministic replay of published control hits','modelCalls':0,'episodes':len(audits),'allOutcomesMatch':True,'records':audits}
    (ROOT/'results/terminal-audit.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({k:v for k,v in result.items() if k!='records'}))
finally:
    p.stdin.write('{"op":"close"}\n');p.stdin.flush()
    try:p.wait(timeout=10)
    except subprocess.TimeoutExpired:p.terminate();p.wait(timeout=5)
