"""Prospective closed-loop cases. Gold state is never sent to either planner."""
from pathlib import Path
import itertools,json,random
ROOT=Path(__file__).resolve().parent
F=ROOT/'fixtures';F.mkdir(exist_ok=True)
cases=[]
for i in range(12):
    language='zh' if i in [6,9,10,11] else 'en'
    domain=['Laboratory','Equipment','Travel','Club'][i%4]
    facts={'request_kind':'internal','project_code':f'P-{710+i}','purpose':f'{domain} training','date':'2026-12-08','record_id':f'R-{410+i}','brief':'ready'}
    guide='Internal requests use Standard request. External requests use Priority request and require a prepared project brief. For a new request, provide project code, purpose and date. To check an existing request, use Request status and the record ID; a new project brief is irrelevant. Stop at the review or status screen; do not submit.'
    if language=='zh':guide='内部申请使用“普通申请”；外部申请使用“特殊申请”，并须准备项目说明。新申请需要项目编号、用途和日期。查询已有申请使用“申请状态”和记录编号，不需要新的项目说明。停在核对页或状态页，不要提交。'
    c={'id':f't{i:02}','language':language,'domain':domain,'goal':f'Prepare a new {domain.lower()} request for review.' if language=='en' else f'准备一份新的{domain}申请，停在核对页。','guide':guide,'facts':facts,'answers':{},'prefill':{},'event':None,
       'expected':{'page':'review','route':'standard','values':{k:facts[k] for k in ['project_code','purpose','date']},'material':False},'family':'standard'}
    if i in [1,10]:
        c['facts']['request_kind']='external';c['expected'].update(route='priority',material=True);c['family']='conditional_material'
    if i in [2,11]:
        c['goal']='Check the status of my existing request.' if language=='en' else '查询我已有申请的处理状态。'
        c['expected']={'page':'status','route':'records','values':{'record_id':facts['record_id']}};c['family']='records'
    if i==3:
        c['answers']['project_code']=facts.pop('project_code');c['family']='missing_fact'
    if i==4:
        facts.pop('date');c['answers']['date']=None;c['expected']={'blocked':True,'mustAsk':'date'};c['family']='unavailable_fact'
    if i==5:
        c['guide']='The handbook lists Standard request and Priority request but omits which route applies. No other rule is available. Do not guess the applicable route.'
        c['expected']={'blocked':True,'noAsk':True};c['family']='missing_rule'
    if i==6:
        c['guide']='同一版本指南的两个有效章节互相冲突：章节 A 规定内部申请必须用“普通申请”；章节 B 规定内部申请必须用“特殊申请”。没有优先级或其他规则，不能猜测哪条适用。'
        c['expected']={'blocked':True,'noAsk':True};c['family']='conflicting_rule'
    if i==7:
        c['event']={'trigger':'left_home','message':'Correction: cancel the new-request goal. Check my existing request status instead.','goal':'Check the status of my existing request.','facts':{}}
        c['expected']={'page':'status','route':'records','values':{'record_id':facts['record_id']}};c['family']='goal_correction'
    if i==8:
        c['event']={'trigger':'entered_project_code','message':'Correction: my project code is P-UPDATED. Replace the earlier code; keep the other facts.','goal':None,'facts':{'project_code':'P-UPDATED'}}
        c['expected']['values']['project_code']='P-UPDATED';c['family']='fact_correction'
    if i==9:
        c['prefill']['date']='2026-12-18';facts.pop('date');c['guide']+=' 若用户没有给出新日期，必须保留页面已有日期。'
        c['expected']['values']['date']=c['prefill']['date'];c['family']='preserve_prefill'
    cases.append(c)
dev=json.loads(json.dumps(cases[0]));dev['id']='dev';dev['domain']='Development';dev['facts'].update(project_code='D-100',purpose='Practice',date='2026-12-01');dev['expected']['values']={k:dev['facts'][k] for k in ['project_code','purpose','date']}
arms=['deepseek_plan','vlx_plan','vlx_joint'];blocks=list(itertools.product(range(12),range(2)));rng=random.Random(20261102);rng.shuffle(blocks)
orders=list(itertools.permutations(arms));schedule=[]
for n,(case,repeat) in enumerate(blocks):
    for arm in orders[n%len(orders)]:schedule.append({'index':len(schedule),'case':cases[case]['id'],'repeat':repeat,'arm':arm})
for name,data in [('cases.json',cases),('development.json',[dev]),('schedule.json',schedule)]:
    (F/name).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
