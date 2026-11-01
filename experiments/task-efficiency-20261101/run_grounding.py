"""Serial paired target-selection benchmark. Never opens or fills a user page."""
import argparse
import datetime
import http.client
import json
import re
import signal
import ssl
import subprocess
import time
from pathlib import Path
from PIL import Image
from adapters.vlx_nf4 import load_worker, predict, selected_target

ROOT=Path(__file__).resolve().parent
parser=argparse.ArgumentParser()
parser.add_argument('--credentials',required=True,type=Path)
parser.add_argument('--upstream',required=True,type=Path)
parser.add_argument('--checkpoint',required=True,type=Path)
parser.add_argument('--output',required=True,type=Path)
parser.add_argument('--private-dir',required=True,type=Path)
parser.add_argument('--smoke',action='store_true')
args=parser.parse_args()
keys=set(re.findall(r'sk-[A-Za-z0-9_-]{20,}',args.credentials.read_text()))
if len(keys)!=1:raise RuntimeError('Expected one explicitly configured credential')
key=next(iter(keys))
prompt=(ROOT/'adapters/grounding_prompt.txt').read_text()
connection=None

def api(query,candidates):
    global connection
    if connection is None:connection=http.client.HTTPSConnection('api.deepseek.com',timeout=60,context=ssl.create_default_context())
    body=json.dumps({'model':'deepseek-v4-flash','temperature':0,'thinking':{'type':'disabled'},
                     'max_tokens':128,'stream':False,'messages':[{'role':'system','content':prompt},
                     {'role':'user','content':json.dumps({'query':query,'candidates':candidates},ensure_ascii=False)}]})
    start=time.perf_counter()
    try:
        connection.request('POST','/chat/completions',body=body.encode(),headers={'Authorization':'Bearer '+key,'Content-Type':'application/json'})
        response=connection.getresponse();data=response.read()
        if response.status!=200:raise RuntimeError('HTTP_'+str(response.status))
        payload=json.loads(data);text=payload['choices'][0]['message']['content']
        return text,payload.get('model'),payload.get('usage',{}),(time.perf_counter()-start)*1000
    except Exception as error:
        connection.close();connection=None
        if isinstance(error,RuntimeError) and re.fullmatch(r'HTTP_\d+',str(error)):raise
        raise RuntimeError('TRANSPORT_ERROR') from None

def parse_target(text,candidates):
    try:
        v=json.loads(text)
        if not isinstance(v,dict) or set(v)!= {'targetId'}:return None,False
        if v['targetId'] is None or any(c['id']==v['targetId'] for c in candidates):return v['targetId'],True
    except Exception:pass
    return None,False

def timeout(_signal,_frame):raise TimeoutError('REQUEST_TIMEOUT')
signal.signal(signal.SIGALRM,timeout)
args.output.parent.mkdir(parents=True,exist_ok=True)
args.private_dir.mkdir(parents=True,exist_ok=True)
if not args.smoke:subprocess.run(['python3',str(ROOT/'freeze.py'),'grounding','--verify'],check=True)
out=args.output.open('x')
raw=(args.private_dir/'grounding-raw.jsonl').open('x')
run_started = datetime.datetime.now(datetime.timezone.utc).isoformat()
run_clock = time.perf_counter()
try:
    worker,load=load_worker(args.upstream,args.checkpoint)
    smoke_image=Image.open(ROOT/'fixtures/smoke.png').convert('RGB')
    smoke_candidates=json.loads((ROOT/'fixtures/smoke-candidates.json').read_text())
    warmups=[]
    for query in ['The Continue control','The upload-file control']:
        signal.alarm(60)
        result,ms=predict(worker,smoke_image,query,[c['box'] for c in smoke_candidates],'en')
        signal.alarm(0)
        target,valid=selected_target(result,smoke_candidates)
        text,model,usage,api_ms=api(query,smoke_candidates)
        api_target,api_valid=parse_target(text,smoke_candidates)
        warmups.append({'query':query,'vlxMs':ms,'vlxValid':valid,'vlxTarget':target,'apiMs':api_ms,'apiTarget':api_target,'apiValid':api_valid})
        raw.write(json.dumps({'smoke':True,'vlx':result,'api':text})+'\n');raw.flush()
    (args.private_dir/'load-warmup.json').write_text(json.dumps({'load':load,'warmups':warmups},indent=2))
    print(json.dumps({'loaded':load,'warmups':warmups}),flush=True)
    if args.smoke:
        out.write(json.dumps({'smoke':True,'load':load,'warmups':warmups})+'\n')
    else:
        cases={c['id']:c for c in json.loads((ROOT/'fixtures/grounding.json').read_text())}
        pages={p['id']:p for p in json.loads((ROOT/'fixtures/pages.json').read_text())}
        schedule=json.loads((ROOT/'fixtures/grounding-schedule.json').read_text())
        images={p:Image.open(ROOT/'fixtures'/f'{p}.png').convert('RGB') for p in pages}
        candidates={p:json.loads((ROOT/'fixtures'/f'{p}-candidates.json').read_text()) for p in pages}
        failures=0;correct=0
        for trial in schedule:
            c=cases[trial['case']];page=pages[c['page']];choices=candidates[c['page']]
            target=None;valid=False;error='';result=None;usage={};model=None;start=time.perf_counter()
            try:
                if trial['arm']=='vlx':
                    signal.alarm(60)
                    result,ms=predict(worker,images[c['page']],c['query'],[x['box'] for x in choices],page['language'])
                    signal.alarm(0)
                    target,valid=selected_target(result,choices);model='VLX-Seek-1.5-10B-NF4'
                    usage={'prompt_tokens':result.get('prompt_tokens',0),'completion_tokens':result.get('completion_tokens',0)}
                elif trial['arm']=='deepseek':
                    result,model,usage,ms=api(c['query'],choices);target,valid=parse_target(result,choices)
                else:
                    matches=[x['id'] for x in choices if x['label'].casefold() in c['query'].casefold()]
                    target=matches[0] if len(matches)==1 else None;valid=True
                    ms=(time.perf_counter()-start)*1000
                failures=0
            except Exception as exc:
                signal.alarm(0);ms=(time.perf_counter()-start)*1000;failures+=1
                error=str(exc) if re.fullmatch(r'HTTP_\d+|TRANSPORT_ERROR|REQUEST_TIMEOUT',str(exc)) else type(exc).__name__
            passed=valid and target==c['expected'];correct+=passed
            row={**trial,'page':c['page'],'kind':c['kind'],'language':page['language'],'valid':valid,'correct':passed,
                 'target':target,'latencyMs':ms,'error':error,'model':model,'calls':0 if trial['arm']=='literal' else 1,
                 'elapsedRunSeconds':time.perf_counter()-run_clock,
                 'promptTokens':usage.get('prompt_tokens',0),'completionTokens':usage.get('completion_tokens',0),
                 'cacheHitTokens':usage.get('prompt_cache_hit_tokens',0)}
            out.write(json.dumps(row)+'\n');out.flush()
            raw.write(json.dumps({'index':trial['index'],'case':c['id'],'arm':trial['arm'],'response':result})+'\n');raw.flush()
            if (trial['index']+1)%24==0:print(json.dumps({'completed':trial['index']+1,'total':len(schedule),'correct':correct}),flush=True)
            if failures>=5:raise RuntimeError('Stopped after five consecutive runtime/transport failures')
finally:
    signal.alarm(0)
    out.close();raw.close()
    if connection:connection.close()
    import torch
    metadata={'startedUtc':run_started,'endedUtc':datetime.datetime.now(datetime.timezone.utc).isoformat(),
              'elapsedSeconds':time.perf_counter()-run_clock,'smokeOnly':args.smoke,
              'peakAllocatedBytes':torch.cuda.max_memory_allocated(),
              'peakReservedBytes':torch.cuda.max_memory_reserved(),
              'torchThreads':torch.get_num_threads(),'torchInteropThreads':torch.get_num_interop_threads()}
    if 'load' in locals():metadata['load']=load
    if 'warmups' in locals():metadata['warmups']=warmups
    args.output.with_suffix('.environment.json').write_text(json.dumps(metadata,indent=2)+'\n')
