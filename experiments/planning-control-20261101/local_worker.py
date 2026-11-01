"""Resident image-only local planner/grounder. Never accepts a credential path."""
import base64,io,json,socket,sys,time,traceback
from pathlib import Path
from PIL import Image
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'task-efficiency-20261101'))
from adapters.vlx_nf4 import load_worker,selected_target
worker,load=load_worker(sys.argv[1],sys.argv[2])
import torch
def deny(*a,**k):raise RuntimeError('NETWORK_DISABLED_FOR_LOCAL_MODEL')
socket.socket.connect=deny
print(json.dumps({'ready':True,'load':load,'networkDisabled':True}),flush=True)
for line in sys.stdin:
    req=json.loads(line)
    if req.get('op')=='close':break
    try:
        image=Image.open(io.BytesIO(base64.b64decode(req['image']))).convert('RGB')
        torch.cuda.synchronize();start=time.perf_counter()
        result=worker.predict(image,req['prompt'],bbox_list=req.get('boxes'),max_new_tokens=req.get('maxTokens',192),temperature=0)
        torch.cuda.synchronize();elapsed=(time.perf_counter()-start)*1000
        answer={'text':result['answer'],'inferenceMs':elapsed,'promptTokens':result['prompt_tokens'],'completionTokens':result['completion_tokens']}
        if req.get('op')=='ground':
            target,valid=selected_target(result,[{'id':i} for i in range(len(req['boxes']))])
            answer.update(target=target,valid=valid)
        print(json.dumps(answer),flush=True)
    except Exception as e:
        print(json.dumps({'error':type(e).__name__}),flush=True)
