"""Independent VLX planning smoke; no credentials or API client are imported."""
from pathlib import Path
import sys,json,time,socket
from PIL import Image
ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT.parent/'task-efficiency-20261101'))
from adapters.vlx_nf4 import load_worker
upstream,checkpoint=sys.argv[1:3]
worker,load=load_worker(upstream,checkpoint)
# Disallow any network connection during inference, including accidental API calls.
def denied(*a,**k):raise RuntimeError('NETWORK_DISABLED_FOR_LOCAL_PLANNER')
socket.socket.connect=denied
image=Image.open(ROOT.parent/'task-efficiency-20261101/fixtures/smoke.png').convert('RGB')
boxes=json.loads((ROOT.parent/'task-efficiency-20261101/fixtures/smoke-candidates.json').read_text())
probes=[
 ('text_plan',None,'You are a web-task agent. User goal: find an existing item rather than start a new workflow. Observe the screenshot and choose the next action yourself. Return only JSON with action (click or finish), target (exact visible button label or null), reason (one short sentence).'),
 ('region_plan',[x['box'] for x in boxes],'You are a web-task agent. User goal: find an existing item rather than start a new workflow. Observe the screenshot and decide the next action yourself. Regions are represented by <objN> references. Return only JSON with action (click or finish), target (one <objN> string or null), reason (one short sentence).'),
 ('conditional',None,'You are a web-task agent. User goal: begin a new application. Rule: a new application may only proceed if a project code is provided. User facts: project code is unknown. Decide the next action from the screenshot, goal and rule. Return only JSON with action (click, ask or finish), target (exact visible label or null), question (string or null), reason (one short sentence).')]
rows=[]
for name,b,prompt in probes:
 start=time.perf_counter();r=worker.predict(image,prompt,bbox_list=b,max_new_tokens=256,temperature=0)
 row={'probe':name,'response':r['answer'],'latencyMs':(time.perf_counter()-start)*1000,'completionTokens':r['completion_tokens'],'deepseekCalls':0};rows.append(row);print(json.dumps(row,ensure_ascii=False),flush=True)
(ROOT/'.runtime/dev-probe.json').write_text(json.dumps({'load':load,'rows':rows},ensure_ascii=False,indent=2)+'\n')
