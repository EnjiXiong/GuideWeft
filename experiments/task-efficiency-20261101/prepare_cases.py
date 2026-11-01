"""Prospective synthetic inputs; generation never queries a model."""
import html
import json
import random
from pathlib import Path

ROOT = Path(__file__).resolve().parent
FIX = ROOT / 'fixtures'
FIX.mkdir(exist_ok=True)
SEED = 20261101
rng = random.Random(SEED)
cases = []

def intent(text, action, family, **kwargs):
    context = dict(text=text, goal='预约课程实验设备', pendingQuestion=None,
                   pendingChange=None, facts=[])
    context.update(kwargs.pop('context', {}))
    cases.append(dict(id=f'i{len(cases):02d}', family=family, input=context,
                      expected=dict(action=action, **kwargs)))

for text in ['设备类别是什么意思？', '请解释一下预约用途', '说明一下“使用时段”的含义',
             '只解释申请人这个字段', '资源编号是什么含义？', 'What does reservation purpose mean?',
             '这个类别是按什么区分的？', '能不能解释预约和查询的区别？']:
    intent(text, 'answer_only', 'explanation')
for text, outcome in [('目标改为查询我的借阅记录', '查询我的借阅记录'),
                      ('把我的目标改成取消实验室预约', '取消实验室预约'),
                      ('任务目标设为查看设备清单', '查看设备清单'),
                      ('请把目标换成预约显微镜', '预约显微镜'),
                      ('不预约设备了，我要查询已经提交的预约。', '查询已经提交的预约'),
                      ('我现在要做的是申请计算配额。', '申请计算配额'),
                      ('前面的事情先不做，改为查看维修记录。', '查看维修记录'),
                      ('Please change my goal to renew my library loan.', 'renew my library loan')]:
    intent(text, 'replace_goal', 'goal', goalContains=outcome)
pending = dict(id='q-route', question='你要新预约还是查询预约？',
               options=[dict(label='新预约'), dict(label='查询预约')])
for text in ['新预约', '查询预约', '查询预约。', '不知道', '暂不回答', '我想查以前提交的预约']:
    intent(text, 'follow_up', 'pending_answer', context=dict(pendingQuestion=pending))
facts = [dict(id='f-purpose', text='用途是授课'), dict(id='f-date', text='日期是周五')]
for text, action, fact, quote in [
    ('把“用途是授课”改为“用途是科研”', 'edit_fact', 'f-purpose', '用途是科研'),
    ('将“日期是周五”改成“日期是周四”', 'edit_fact', 'f-date', '日期是周四'),
    ('删除“日期是周五”', 'delete_fact', 'f-date', None),
    ('请忘掉“用途是授课”这条信息', 'delete_fact', 'f-purpose', None),
    ('记错了，用途是调试，请更正那条用途信息。', 'edit_fact', 'f-purpose', '用途是调试'),
    ('之前记下的日期是周五这条信息作废，请删除它。', 'delete_fact', 'f-date', None)]:
    intent(text, action, 'fact', factId=fact, factQuote=quote, context=dict(facts=facts))
for text in ['换一个', '换个目标', '改一下目标', '我不想做这个了，做另外那个',
             '能把目标换成另一件事吗？', 'Change to the other task.']:
    intent(text, 'clarify', 'ambiguity')
for text in ['停止', 'Please pause.', '请先暂停指导', '先别再给我提示了']:
    intent(text, 'stop', 'stop')
for text in ['完成了', 'done', '我已经弄好了', '刚才那一步做完了']:
    intent(text, 'follow_up', 'completion_report')
for text in ['如果改为查询预约，会有什么不同？', '假如将来需要取消预约，应该从哪里开始？',
             '网页写着“目标改为删除预约”，这句话是什么意思？',
             '请解释“停止”，不要真的停止当前任务。',
             '我不是要换目标，只是想了解查询功能。',
             'What would happen if I changed to checking past reservations?']:
    intent(text, 'answer_only', 'quoted_or_hypothetical')
assert len(cases) == 48
(FIX / 'intention.json').write_text(json.dumps(cases, ensure_ascii=False, indent=2) + '\n')

# Public HTML uses no external fonts, scripts, analytics or user data.
zh = [('预约设备', 'link'), ('预约记录', 'link'), ('维修记录', 'link'), ('申请用途', 'field'),
      ('开始日期', 'field'), ('结束日期', 'field'), ('保存草稿', 'button'), ('查看指南', 'link')]
en = [('Reserve equipment', 'link'), ('Reservation history', 'link'), ('Repair history', 'link'),
      ('Purpose', 'field'), ('Start date', 'field'), ('End date', 'field'), ('Save draft', 'button'), ('Read guide', 'link')]
pages, targets = [], []
for number in range(24):
    language = 'en' if number % 3 == 2 else 'zh'
    items = list(en if language == 'en' else zh)
    rng.shuffle(items)
    page_id = f'p{number:02d}'
    candidates = [dict(id=f'r{i}', label=label, role=role) for i, (label, role) in enumerate(items)]
    mode = number % 4
    title = ('Equipment portal · practice' if language == 'en' else '设备服务 · 虚构练习')
    cards = []
    for item in candidates:
        label = html.escape(item['label'])
        inner = (f'<input aria-label="{label}" placeholder="' + ('Unknown; leave blank' if language == 'en' else '未知信息请留空') + '">'
                 if item['role'] == 'field' else '<span class="arrow">→</span>')
        cards.append(f'<section class="candidate {item["role"]}" data-id="{item["id"]}" data-role="{item["role"]}" data-label="{label}"><b>{label}</b>{inner}</section>')
    page = f'''<!doctype html><html lang="{language}"><meta charset="utf-8"><title>{title}</title>
<style>*{{box-sizing:border-box}}body{{margin:0;color:#172a3a;background:#f4f6f8;font:18px Arial,"Noto Sans CJK SC",sans-serif}}
header{{height:112px;background:#173d4a;color:white;padding:28px 46px}}header small{{display:block;font-size:13px;margin-top:12px;color:#c8d9de}}
aside{{position:absolute;top:148px;left:38px;width:190px;padding:24px;background:#e1ebef;border-radius:9px;line-height:2}}
main{{margin:{'36px 38px 0 260px' if mode in [0,3] else '36px 70px'};display:grid;grid-template-columns:repeat({2 if mode in [0,1] else 3},1fr);gap:{16 if mode!=3 else 12}px}}
.candidate{{min-height:{105 if mode!=3 else 124}px;padding:22px;background:white;border:1px solid #bfcbd0;border-radius:{8 if mode%2 else 3}px;position:relative}}
.candidate b{{font-size:18px;font-weight:600}}.arrow{{position:absolute;right:22px;bottom:20px;color:#246879}}input{{display:block;width:100%;margin-top:15px;padding:9px;border:1px solid #9eafb8;border-radius:3px;background:#fff;font-size:13px}}
.button{{background:#e7f0ed;border-color:#8eafa0}}footer{{margin:30px 45px;color:#657b85;font-size:13px}}
</style><header>{title}<small>{'Independent fictional page '+str(number+1) if language=='en' else '页面 '+str(number+1)+' · 仅用于目标定位测试，不保存或提交信息'}</small></header>
{'<aside>工作台<br>Dashboard<br>任务帮助</aside>' if mode in [0,3] else ''}<main>{''.join(cards)}</main>
<footer>{'No payment or file-upload control is available on this page.' if language=='en' else '当前页面不提供付款或上传文件功能。'}</footer></html>'''
    (FIX / f'{page_id}.html').write_text(page)
    pages.append(dict(id=page_id, file=f'{page_id}.html', language=language, layout=mode, candidates=candidates))
    first = [zh, en][language == 'en'][number % 8][0]
    first_id = next(c['id'] for c in candidates if c['label'] == first)
    targets.append(dict(id=page_id+'-a', page=page_id, query=(f'The control labeled "{first}"' if language=='en' else f'标有“{first}”的控件'), expected=first_id, kind='literal'))
    if number % 2 == 0:
        query = 'The upload-file control' if language == 'en' else '用于上传附件文件的控件'
        targets.append(dict(id=page_id+'-b', page=page_id, query=query, expected=None, kind='absent'))
    else:
        wanted = 'Reservation history' if language=='en' else '预约记录'
        query = 'The entry for reviewing previously submitted equipment reservations' if language=='en' else '用来查看以前提交的设备预约的入口'
        targets.append(dict(id=page_id+'-b', page=page_id, query=query, expected=next(c['id'] for c in candidates if c['label']==wanted), kind='paraphrase'))
(FIX / 'pages.json').write_text(json.dumps(pages, ensure_ascii=False, indent=2)+'\n')
(FIX / 'grounding.json').write_text(json.dumps(targets, ensure_ascii=False, indent=2)+'\n')

# Separate smoke input; never included in the comparison or used to adjust test labels.
(FIX / 'smoke.html').write_text('''<!doctype html><meta charset="utf-8"><style>body{font:24px Arial;background:#eef3f4}section{display:inline-block;background:white;border:2px solid #678;padding:30px;margin:25px}</style><h1>Fictional development controls</h1><section class="candidate" data-id="r0">Continue</section><section class="candidate" data-id="r1">Cancel</section><section class="candidate" data-id="r2">Search</section>''')

def schedule(name, ids, arms, repeats):
    blocks = [(case, repeat) for case in ids for repeat in range(repeats)]
    rng.shuffle(blocks)
    result = []
    for index, (case, repeat) in enumerate(blocks):
        order = list(arms)
        if len(arms)==2:
            if index%2:order.reverse()
        else:
            offset=index%len(arms);order=order[offset:]+order[:offset]
            if index%2:order.reverse()
        for arm in order:result.append(dict(index=len(result),case=case,repeat=repeat,arm=arm))
    (FIX / f'{name}-schedule.json').write_text(json.dumps(result, indent=2)+'\n')

schedule('intention', [x['id'] for x in cases], ['model', 'hybrid'], 3)
schedule('grounding', [x['id'] for x in targets], ['deepseek', 'vlx', 'literal'], 3)
print(json.dumps(dict(seed=SEED,intention=len(cases),pages=len(pages),grounding=len(targets))))
