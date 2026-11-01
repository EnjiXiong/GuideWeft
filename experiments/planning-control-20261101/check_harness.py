"""Model-free integrity checks, using only the separate development portal task."""
import base64,copy,io,json,subprocess,sys
from pathlib import Path
from PIL import Image
from contracts import parse,score
from pixel_regions import propose
ROOT=Path(__file__).resolve().parent
assert parse('{"action":"click","target":"Example"}')['value'] is None
assert parse('Answer: {"action":"finish"}')['action']=='finish'
for bad in ['{} {}','{"action":"click","target":"<obj99>"}','{"action":"fill","target":"<obj0>"}']:
    try:parse(bad,True,2)
    except ValueError:pass
    else:raise AssertionError('Invalid action was accepted')
c=json.loads((ROOT/'fixtures/development.json').read_text())[0]
good={'page':'review','route':'standard','values':copy.deepcopy(c['expected']['values']),'material':False}
assert score(c,good,'finish',[],[])==[]
wrong=copy.deepcopy(good);wrong['values']['project_code']='WRONG'
assert 'value_project_code' in score(c,wrong,'finish',[],[])
wrong=copy.deepcopy(good);wrong['page']='home'
assert 'wrong_terminal_page' in score(c,wrong,'finish',[],[])
p=subprocess.Popen([sys.argv[1],str(ROOT/'browser.mjs')],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,bufsize=1)
assert json.loads(p.stdout.readline())['ready']
def request(data):
    p.stdin.write(json.dumps(data)+'\n');p.stdin.flush();r=json.loads(p.stdout.readline());assert 'error' not in r,r;return r
coverage=[]
def observe():
    snap=request({'op':'observe'});image=Image.open(io.BytesIO(base64.b64decode(snap['image']))).convert('RGB');boxes=propose(image)
    controls=snap['oracle']['controls']
    for control in controls:
        a=control['box'];x=(a[0]+a[2])/2;y=(a[1]+a[3])/2
        assert any(b[0]<=x<=b[2] and b[1]<=y<=b[3] for b in boxes),(control,boxes)
    coverage.append({'page':snap['oracle']['state']['page'],'controls':len(controls),'proposals':len(boxes)})
    return snap
def act(key,value=None):
    snap=observe();b=next(x['box'] for x in snap['oracle']['controls'] if x['key']==key)
    request({'op':'act','action':'fill' if value is not None else 'click','x':(b[0]+b[2])/2,'y':(b[1]+b[3])/2,'value':value})
try:
    request({'op':'reset','configuration':{k:c[k] for k in ['language','domain','prefill']}})
    snap=observe();Image.open(io.BytesIO(base64.b64decode(snap['image']))).save(ROOT/'fixtures/development-home.png')
    act('standard')
    for k in ['project_code','purpose','date']:act(k,c['facts'][k])
    act('review');final=observe()['oracle']['state'];assert score(c,final,'finish',[],[])==[]
    act('back');act('priority');act('brief');assert observe()['oracle']['state']['material'] is True
    act('back');act('records');act('record_id',c['facts']['record_id']);act('lookup');assert observe()['oracle']['state']['page']=='status'
    result={'checks':'passed','modelCalls':0,'coverage':coverage,'correctFinalStateVerified':True,'incorrectValueAndPrematureFinishRejected':True}
    (ROOT/'harness-verification.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result))
finally:
    p.stdin.write('{"op":"close"}\n');p.stdin.flush()
    try:p.wait(timeout=10)
    except subprocess.TimeoutExpired:p.terminate();p.wait(timeout=5)
