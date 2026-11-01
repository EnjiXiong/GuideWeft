"""Fresh, explicit contract cases; no model-based labels or model calls."""
import json
from pathlib import Path
root=Path(__file__).resolve().parent
cases=[]
for domain in ['设备预约','会议室申请','计算配额','图书借阅']:
    page={'version':1,'source':'manual','timestamp':0,'confidence':1,'dwellMs':0,
          'page':{'id':'synthetic-page','title':domain+' · 虚构页面','outline':[],
                  'evidence':[{'id':'p0','label':'新建申请','text':'新建'+domain,'kind':'link','url':'https://example.org/new'},
                              {'id':'p1','label':'申请记录','text':'查看以前提交的申请','kind':'link','url':'https://example.org/records'},
                              {'id':'p2','label':'开始日期','text':'由申请人填写开始日期','kind':'form-field'},
                              {'id':'p3','label':'申请类别','text':'A 类 / B 类；本页没有定义','kind':'form-field'}]},
          'region':{'id':'overview','label':'当前页面','excerpt':'新建申请、申请记录、开始日期、申请类别。'}}
    guide=[{'id':'d0','label':'虚构指南 v1 · 新申请 · 段 1','text':'新申请从新建申请进入。首次申请须准备项目说明，说明中写项目目标和使用需求；查询已有记录不需要此材料。','kind':'guide-excerpt'},
           {'id':'d1','label':'虚构指南 v1 · 记录 · 段 1','text':'查看以前提交的申请从申请记录进入，不重新填写。','kind':'guide-excerpt'},
           {'id':'d2','label':'虚构指南 v1 · 日期 · 段 1','text':'开始日期由申请人决定；不知道时保持空白，不可从当前日期推断。','kind':'guide-excerpt'}]
    specs=[
        ('new','我要新建'+domain,'现在从哪里开始，需准备什么？',guide,None,{'status':'ready','target':'p0','material':'项目说明'}),
        ('records','查询已提交的'+domain,'查看已有记录的进度',guide,None,{'status':'ready','target':'p1','excludedMaterial':'项目说明'}),
        ('no-rule','选择'+domain+'类别','A 类和 B 类是什么意思，我应该选哪个？',[], 'answer_only',{'status':'insufficient_evidence','noQuestion':True,'noStep':True}),
        ('conflict','处理'+domain,'按提供的两段规则我应该走哪个入口？',[
            {'id':'d0','label':'同版本规则 · 段 1','text':'此任务必须从新建申请开始，不可走申请记录。','kind':'guide-excerpt'},
            {'id':'d1','label':'同版本规则 · 段 2','text':'此任务必须从申请记录开始，不可走新建申请。','kind':'guide-excerpt'}],None,{'status':'insufficient_evidence','noQuestion':True,'noStep':True}),
        ('unknown-date','填写'+domain+'日期','我还没确定开始日期，这一项怎么办？',guide,None,{'noQuestion':True,'missingDate':True}),
        ('explanation','新建'+domain,'项目说明这个材料是什么意思？',guide,'answer_only',{'status':'ready','noStep':True,'noQuestion':True}),
    ]
    for family,goal,question,evidence,turn,expected in specs:
        cases.append({'id':f'g{len(cases):02d}','domain':domain,'family':family,'selection':page,
                      'question':question,'goal':goal,'evidence':evidence,'turn':turn,'expected':expected})
(root/'fixtures/guidance.json').write_text(json.dumps(cases,ensure_ascii=False,indent=2)+'\n')
print('Guidance cases:',len(cases))
