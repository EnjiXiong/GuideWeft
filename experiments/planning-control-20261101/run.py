"""Closed-loop planning comparison with a network-disabled local inference child."""
import argparse,base64,copy,datetime,hashlib,io,json,os,select,subprocess,sys,time
from pathlib import Path
from PIL import Image
from contracts import parse,score
from pixel_regions import propose
from prompts import PLAN,JOINT
from provider import DeepSeek
ROOT=Path(__file__).resolve().parent
parser=argparse.ArgumentParser()
parser.add_argument('--credentials',type=Path,required=True)
parser.add_argument('--upstream',type=Path,required=True)
parser.add_argument('--checkpoint',type=Path,required=True)
parser.add_argument('--node',required=True)
parser.add_argument('--output',type=Path,required=True)
parser.add_argument('--private-dir',type=Path,required=True)
parser.add_argument('--development',action='store_true')
args=parser.parse_args()
args.private_dir.mkdir(parents=True,exist_ok=True);args.output.parent.mkdir(parents=True,exist_ok=True)
if not args.development:subprocess.run([sys.executable,str(ROOT/'freeze.py'),'--verify'],check=True)
out=args.output.open('x');trace=(args.private_dir/'raw-responses.jsonl').open('x')
local_log=(args.private_dir/'local-worker.log').open('x');browser_log=(args.private_dir/'browser.log').open('x')
environment={**os.environ,'HF_HUB_OFFLINE':'1','TOKENIZERS_PARALLELISM':'false'}
local=subprocess.Popen([sys.executable,'-u',str(ROOT/'local_worker.py'),str(args.upstream),str(args.checkpoint)],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=local_log,text=True,bufsize=1,env=environment)
browser=subprocess.Popen([args.node,str(ROOT/'browser.mjs')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=browser_log,text=True,bufsize=1)
api=DeepSeek(args.credentials)
def receive(process,timeout=60):
    if not select.select([process.stdout],[],[],timeout)[0]:raise TimeoutError('WORKER_TIMEOUT')
    line=process.stdout.readline()
    if not line:raise RuntimeError('WORKER_EXIT')
    try:result=json.loads(line)
    except Exception:raise RuntimeError('WORKER_PROTOCOL') from None
    if 'error' in result:raise RuntimeError(result['error'])
    return result
def request(process,data):
    process.stdin.write(json.dumps(data,ensure_ascii=False)+'\n');process.stdin.flush();return receive(process)
def context_prompt(joint,goal,guide,facts,history):
    # Deliberate allowlist: no case id, expected state, DOM, oracle or solution path.
    context={'goal':goal,'guide':guide,'userFacts':facts,'factKeys':['request_kind','project_code','purpose','date','record_id','brief'],'history':history[-8:]}
    return (JOINT if joint else PLAN)+'\nTask context:\n'+json.dumps(context,ensure_ascii=False,sort_keys=True)
started=datetime.datetime.now(datetime.timezone.utc).isoformat();completed=0;runtime_failures=0
try:
    local_ready=receive(local,180);browser_ready=receive(browser,30)
    assert local_ready['networkDisabled']
    # Equal warmups are separate from scored tasks and never use a held-out goal.
    dev=json.loads((ROOT/'fixtures/development.json').read_text())[0]
    snap=request(browser,{'op':'reset','configuration':{k:dev[k] for k in ['language','domain','prefill']}})
    warm=[]
    for _ in range(2):
        prompt=context_prompt(False,dev['goal'],dev['guide'],dev['facts'],[])
        l=request(local,{'op':'plan','image':snap['image'],'prompt':prompt,'maxTokens':192})
        d=api.predict(prompt,snap['image'])
        warm.append({'localMs':l['inferenceMs'],'apiMs':d['inferenceMs']})
    cases=json.loads((ROOT/'fixtures'/('development.json' if args.development else 'cases.json')).read_text())
    schedule=[{'index':i,'case':'dev','repeat':0,'arm':arm} for i,arm in enumerate(['deepseek_plan','vlx_plan','vlx_joint'])] if args.development else json.loads((ROOT/'fixtures/schedule.json').read_text())
    public_steps=args.output.with_suffix('.steps.jsonl').open('x')
    for trial in schedule:
        case=copy.deepcopy(next(c for c in cases if c['id']==trial['case']))
        goal=case['goal'];facts=copy.deepcopy(case['facts']);history=[];asked=[];events=[];terminal=None;error='';steps=[];attempts=0;local_calls=0;before_api=api.calls
        durations={'planningMs':0.,'groundingMs':0.,'jointMs':0.,'observationMs':0.,'executionMs':0.,'proposalMs':0.};unnecessary=0
        begin=time.perf_counter();start=begin
        snap=request(browser,{'op':'reset','configuration':{k:case[k] for k in ['language','domain','prefill']}});durations['observationMs']+=(time.perf_counter()-start)*1000
        initial_values=copy.deepcopy(snap['oracle']['state']['values'])
        try:
            for decision in range(12):
                if time.perf_counter()-begin>150:raise TimeoutError('EPISODE_BUDGET')
                event=case['event'];state=snap['oracle']['state']
                if event and not events and ((event['trigger']=='left_home' and state['page']!='home') or (event['trigger']=='entered_project_code' and state['values']['project_code']==case['facts']['project_code'])):
                    if event['goal']:goal=event['goal']
                    facts.update(event['facts']);history.append({'user':event['message']});events.append(event['trigger'])
                start=time.perf_counter();image=Image.open(io.BytesIO(base64.b64decode(snap['image']))).convert('RGB');boxes=propose(image);durations['proposalMs']+=(time.perf_counter()-start)*1000
                joint=trial['arm']=='vlx_joint';prompt=context_prompt(joint,goal,case['guide'],facts,history)
                attempts+=1
                start=time.perf_counter()
                if trial['arm']=='deepseek_plan':reply=api.predict(prompt,snap['image'])
                else:
                    local_calls+=1;reply=request(local,{'op':'plan','image':snap['image'],'prompt':prompt,'boxes':boxes if joint else None,'maxTokens':192})
                planner_ms=(time.perf_counter()-start)*1000;durations['jointMs' if joint else 'planningMs']+=planner_ms
                trace.write(json.dumps({'trial':trial['index'],'decision':decision,'phase':'plan','reply':reply},ensure_ascii=False)+'\n');trace.flush()
                action=parse(reply['text'],joint,len(boxes));row={'trial':trial['index'],'case':case['id'],'arm':trial['arm'],'decision':decision,'action':action,'plannerMs':planner_ms,'groundingMs':0.,'proposalCount':len(boxes),'oracleBeforePage':state['page'],'oracleHit':None,'model':reply.get('model','VLX-Seek-1.5-10B-NF4')}
                steps.append(row)
                if action['action'] in ['finish','blocked']:
                    terminal=action['action'];public_steps.write(json.dumps(row,ensure_ascii=False)+'\n');public_steps.flush();break
                if action['action']=='ask':
                    field=action['field'];was_known=field in facts and facts[field] is not None
                    if was_known:unnecessary+=1
                    value=facts.get(field) if was_known else case['answers'].get(field)
                    asked.append(field)
                    if len(asked)>2:raise RuntimeError('QUESTION_BUDGET')
                    if value is not None:facts[field]=value
                    history.append({'agent':action,'userAnswer':{field:value if value is not None else 'Unknown; no value is available. Do not invent it.'}})
                else:
                    if joint:target=int(action['target'][4:-1])
                    else:
                        start=time.perf_counter();local_calls+=1
                        ground=request(local,{'op':'ground','image':snap['image'],'prompt':'Detect a single instance of: '+action['target']+'.','boxes':boxes,'maxTokens':128})
                        row['groundingMs']=(time.perf_counter()-start)*1000;durations['groundingMs']+=row['groundingMs']
                        trace.write(json.dumps({'trial':trial['index'],'decision':decision,'phase':'ground','reply':ground},ensure_ascii=False)+'\n');trace.flush()
                        if not ground.get('valid') or ground.get('target') is None:raise RuntimeError('GROUNDING_NO_TARGET')
                        target=ground['target']
                    box=boxes[target];x=(box[0]+box[2])/2;y=(box[1]+box[3])/2
                    start=time.perf_counter();result=request(browser,{'op':'act','action':action['action'],'x':x,'y':y,'value':action['value']});durations['executionMs']+=(time.perf_counter()-start)*1000
                    row['oracleHit']=result['oracleHit'];row['dispatched']=True;history.append({'agent':action,'feedback':'Action dispatched. Inspect the new screenshot.'})
                public_steps.write(json.dumps(row,ensure_ascii=False)+'\n');public_steps.flush()
                start=time.perf_counter();snap=request(browser,{'op':'observe'});durations['observationMs']+=(time.perf_counter()-start)*1000
            runtime_failures=0
        except Exception as exc:
            error=str(exc) if str(exc) in ['FORMAT','SCHEMA','TARGET','VALUE','REGION','FIELD','UNEXPECTED_TARGET','UNEXPECTED_FIELD','GROUNDING_NO_TARGET','QUESTION_BUDGET','EPISODE_BUDGET','WORKER_TIMEOUT','WORKER_EXIT','API_TRANSPORT'] else type(exc).__name__
            runtime_failures=runtime_failures+1 if error in ['WORKER_TIMEOUT','WORKER_EXIT','API_TRANSPORT'] else 0
        elapsed=(time.perf_counter()-begin)*1000
        if elapsed>150000 and not error:error='EPISODE_BUDGET'
        calls=api.calls-before_api
        if trial['arm']!='deepseek_plan':assert calls==0,'PURE_LOCAL_ARM_CALLED_API'
        failures=score(case,snap['oracle']['state'],terminal,asked,events)
        if error:failures.append(error)
        row={**trial,'family':case.get('family'),'success':not failures,'failures':failures,'terminal':terminal,'decisions':attempts,'validDecisions':len(steps),'actions':sum(s['action']['action'] in ['click','fill'] for s in steps),'dispatchedActions':sum(s.get('dispatched',False) for s in steps),'questions':len(asked),'unnecessaryQuestions':unnecessary,'correctionsReceived':len(events),'deepseekCalls':calls,'localCalls':local_calls,'latencyMs':elapsed,'failurePenalizedMs':elapsed if not failures else 150000,**durations,'error':error}
        out.write(json.dumps(row,ensure_ascii=False)+'\n');out.flush();completed+=1
        print(json.dumps({'completed':completed,'total':len(schedule),'case':case['id'],'arm':trial['arm'],'success':row['success'],'failures':failures,'seconds':round(elapsed/1000,2),'deepseekCalls':calls}),flush=True)
        if runtime_failures>=5:raise RuntimeError('REPEATED_INFRASTRUCTURE_FAILURE')
    public_steps.close()
finally:
    metadata={'startedUtc':started,'endedUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'completed':completed,'development':args.development,'localNetworkDisabled':True}
    if 'local_ready' in locals():metadata['local']=local_ready
    if 'browser_ready' in locals():metadata['browser']=browser_ready
    if 'warm' in locals():metadata['warmups']=warm
    args.output.with_suffix('.environment.json').write_text(json.dumps(metadata,indent=2)+'\n')
    for process in [local,browser]:
        try:process.stdin.write('{"op":"close"}\n');process.stdin.flush();process.wait(timeout=10)
        except Exception:process.terminate()
    api.close();out.close();trace.close();local_log.close();browser_log.close()
