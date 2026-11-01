"""Task-cluster analysis; fast failed episodes are never reported as completions."""
from pathlib import Path
from collections import Counter
import json,math
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
ROOT=Path(__file__).resolve().parent
ARMS=['deepseek_plan','vlx_plan','vlx_joint'];SEED=20261102
rows=[json.loads(x) for x in (ROOT/'results/attempt1.jsonl').read_text().splitlines()]
schedule=json.loads((ROOT/'fixtures/schedule.json').read_text())
assert len(rows)==len(schedule)==72
assert {(r['index'],r['case'],r['repeat'],r['arm']) for r in rows}=={(r['index'],r['case'],r['repeat'],r['arm']) for r in schedule}
assert all(r['deepseekCalls']==0 for r in rows if r['arm']!='deepseek_plan')
assert all(math.isfinite(r['latencyMs']) and r['latencyMs']>=0 for r in rows)
cases=sorted({r['case'] for r in rows});assert len(cases)==12
draw=np.random.default_rng(SEED).integers(0,12,(10000,12))
metrics=['success','latencyMs','failurePenalizedMs','planningMs','groundingMs','jointMs','deepseekCalls','localCalls']
def ci(a):return np.quantile(a,[.025,.975]).tolist()
values={};result={'seed':SEED,'bootstrapResamples':10000,'taskConfigurations':12,'samplingLimit':'Configurations share templates; not a random sample of web tasks.','episodes':72,'arms':{},'differences':{},'cases':{}}
for arm in ARMS:
    selected=[r for r in rows if r['arm']==arm];lat=np.array([r['latencyMs'] for r in selected]);success=[r for r in selected if r['success']]
    item={'episodes':len(selected),'successes':len(success),'allAttemptMeanMs':float(lat.mean()),'allAttemptSDMs':float(lat.std(ddof=1)),'allAttemptMedianMs':float(np.median(lat)),'allAttemptP95Ms':float(np.quantile(lat,.95)),
          'successfulMedianMs':float(np.median([r['latencyMs'] for r in success])) if success else None,
          'successfulMeanMs':float(np.mean([r['latencyMs'] for r in success])) if success else None,
          'deepseekCalls':sum(r['deepseekCalls'] for r in selected),'localCalls':sum(r['localCalls'] for r in selected),
          'decisions':sum(r['decisions'] for r in selected),'validDecisions':sum(r['validDecisions'] for r in selected),
          'questions':sum(r['questions'] for r in selected),'redundantKnownFactQuestions':sum(r['unnecessaryQuestions'] for r in selected),
          'prematureOrIncorrectFinishes':sum(r['terminal']=='finish' and not r['success'] for r in selected),
          'failures':dict(Counter(f for r in selected for f in r['failures'])),'runtimeErrors':dict(Counter(r['error'] for r in selected if r['error']))}
    values[arm]={}
    for m in metrics:
        arr=np.array([np.mean([r[m] for r in selected if r['case']==c]) for c in cases],dtype=float);values[arm][m]=arr
        item[m+'Mean']=float(arr.mean());item[m+'CI95']=ci(arr[draw].mean(axis=1))
    item['meanStagesMs']={m:float(np.mean([r[m] for r in selected])) for m in ['planningMs','groundingMs','jointMs','observationMs','executionMs','proposalMs']}
    result['arms'][arm]=item
for arm in ['vlx_plan','vlx_joint']:
    pair={}
    for m in metrics:
        delta=values[arm][m]-values['deepseek_plan'][m];pair[m]={'estimate':float(delta.mean()),'ci95':ci(delta[draw].mean(axis=1))}
    pairs=[]
    for case in cases:
        for repeat in range(2):
            a=next(r for r in rows if r['case']==case and r['repeat']==repeat and r['arm']==arm)
            b=next(r for r in rows if r['case']==case and r['repeat']==repeat and r['arm']=='deepseek_plan')
            if a['success'] and b['success']:pairs.append({'case':case,'repeat':repeat,'deltaMs':a['latencyMs']-b['latencyMs']})
    pair['bothSuccessfulEpisodePairs']=pairs
    result['differences'][arm+'_minus_deepseek_plan']=pair
for case in cases:
    result['cases'][case]={'family':next(r['family'] for r in rows if r['case']==case),**{arm:sum(r['success'] for r in rows if r['case']==case and r['arm']==arm) for arm in ARMS}}
(ROOT/'results/analysis.json').write_text(json.dumps(result,indent=2)+'\n')
lines=['# Whole-task results','','The resampling unit is a task configuration (n=12), with two episodes per arm; configurations share templates and are not a random sample of web tasks. No local-only episode made a DeepSeek call. Successful-only time is conditional and may describe different task subsets. Failure-penalized time assigns 150 s to every failure; it is not observed waiting.','',
'All observed task clusters have the same success contrast. Consequently the empirical bootstrap success intervals collapse to a point; this does not mean zero uncertainty about unseen tasks or true population success. Stage totals also reflect different trajectory lengths and cannot establish intrinsic per-call model speed.','',
'| Arm | Success | API calls | Local calls | All-attempt median s | Successful median s | Penalized mean s |','|---|---:|---:|---:|---:|---:|---:|']
for arm,a in result['arms'].items():
    sm='—' if a['successfulMedianMs'] is None else f"{a['successfulMedianMs']/1000:.3f}"
    lines.append(f"| {arm} | {a['successes']}/24 | {a['deepseekCalls']} | {a['localCalls']} | {a['allAttemptMedianMs']/1000:.3f} | {sm} | {a['failurePenalizedMsMean']/1000:.3f} |")
lines+=['','| Contrast | Endpoint | Difference | Paired task-bootstrap 95% CI |','|---|---|---:|---:|']
for pair,d in result['differences'].items():
    for metric in ['success','latencyMs','failurePenalizedMs','planningMs','groundingMs','jointMs']:
        x=d[metric];scale=100 if metric=='success' else .001;unit=' pp' if metric=='success' else ' s'
        lines.append(f"| {pair} | {metric} | {x['estimate']*scale:.3f}{unit} | [{x['ci95'][0]*scale:.3f}, {x['ci95'][1]*scale:.3f}] |")
(ROOT/'results/TABLES.md').write_text('\n'.join(lines)+'\n')
plt.rcParams.update({'font.size':9,'svg.fonttype':'none','svg.hashsalt':'sage-planning-20261102'})
fig,axes=plt.subplots(2,2,figsize=(12,9),layout='constrained')
matrix=np.array([[result['cases'][c][a]/2 for a in ARMS] for c in cases])
im=axes[0,0].imshow(matrix,vmin=0,vmax=1,cmap='Blues',aspect='auto')
axes[0,0].set(xticks=range(3),xticklabels=['API planner','Local planner','Local joint'],yticks=range(12),yticklabels=[c+' '+result['cases'][c]['family'] for c in cases],title='A. Whole-task success by task (two repeats)')
for y in range(12):
    for x in range(3):axes[0,0].text(x,y,f'{int(matrix[y,x]*2)}/2',ha='center',va='center',color='white' if matrix[y,x]>.5 else 'black')
for i,arm in enumerate(ARMS):
    selected=[r for r in rows if r['arm']==arm];jitter=np.random.default_rng(SEED+i).uniform(-.12,.12,len(selected))
    for success,marker,color in [(True,'o','#267b64'),(False,'x','#b44e35')]:
        ids=[j for j,r in enumerate(selected) if r['success']==success]
        axes[0,1].scatter([i+jitter[j] for j in ids],[selected[j]['latencyMs']/1000 for j in ids],marker=marker,color=color,s=30,label=('success' if success else 'failure') if i==0 else None)
axes[0,1].set(xticks=range(3),xticklabels=['API planner','Local planner','Local joint'],ylabel='Observed episode duration (s)',title='B. All attempts; failure is not completion');axes[0,1].legend(frameon=False)
stages=['planningMs','groundingMs','jointMs','observationMs','executionMs','proposalMs'];bottom=np.zeros(3)
for stage in stages:
    v=np.array([result['arms'][a]['meanStagesMs'][stage]/1000 for a in ARMS]);axes[1,0].bar(range(3),v,bottom=bottom,label=stage.removesuffix('Ms'));bottom+=v
axes[1,0].set(xticks=range(3),xticklabels=['API planner','Local planner','Local joint'],ylabel='Mean stage time per attempt (s)',title='C. Measured components, including failed attempts');axes[1,0].legend(frameon=False,fontsize=8)
means=np.array([result['arms'][a]['failurePenalizedMsMean']/1000 for a in ARMS]);intervals=np.array([result['arms'][a]['failurePenalizedMsCI95'] for a in ARMS])/1000
axes[1,1].bar(range(3),means,color=['#366899','#6d8b67','#b77a40']);axes[1,1].errorbar(range(3),means,yerr=[means-intervals[:,0],intervals[:,1]-means],fmt='none',color='black',capsize=4)
axes[1,1].set(xticks=range(3),xticklabels=['API planner','Local planner','Local joint'],ylabel='Failure-penalized duration (s)',title='D. Prespecified 150 s failure penalty; 95% CI')
for ax in [axes[0,1],axes[1,0],axes[1,1]]:ax.spines[['top','right']].set_visible(False);ax.grid(axis='y',alpha=.15)
svg=ROOT/'results/planning-comparison.svg';fig.savefig(svg,metadata={'Date':None});svg.write_text('\n'.join(x.rstrip() for x in svg.read_text().splitlines())+'\n');fig.savefig(ROOT/'results/planning-comparison.png',dpi=180);plt.close(fig)
print(json.dumps({'episodes':len(rows),'taskClusters':12,'zeroApiInLocalArms':True}))
