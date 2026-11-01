"""Shared parser and independent terminal-state rubric; no model-based judge."""
import ast,json,re

def parse(text,joint=False,regions=0):
    # One unambiguous JSON object may have a fence/preamble. No semantic repair.
    decoder=json.JSONDecoder();objects=[]
    for match in re.finditer(r'\{',text):
        try:v,end=decoder.raw_decode(text[match.start():])
        except json.JSONDecodeError:continue
        if isinstance(v,dict):objects.append(v)
    if not objects:
        # Harmless Python-literal None/True/False are accepted structurally; never eval.
        try:
            v=ast.literal_eval(text[text.index('{'):text.rindex('}')+1])
            if isinstance(v,dict):objects=[v]
        except (ValueError,SyntaxError):pass
    if len(objects)!=1:raise ValueError('FORMAT')
    original=objects[0]
    if set(original)-{'action','target','value','field','reason'} or original.get('action') not in ['click','fill','ask','finish','blocked']:raise ValueError('SCHEMA')
    # Missing irrelevant nulls and a non-executed reason are structural formatting,
    # not a planning decision. Normalize identically for every model, without LLMs.
    v={k:original.get(k) for k in ['action','target','value','field']}
    if v['action'] in ['click','fill']:
        if not isinstance(v['target'],str) or not v['target'] or len(v['target'])>120 or v['field'] is not None:raise ValueError('TARGET')
        if joint:
            m=re.fullmatch(r'<obj(\d+)>',v['target'])
            if not m or int(m.group(1))>=regions:raise ValueError('REGION')
        if v['action']=='fill' and (not isinstance(v['value'],str) or len(v['value'])>120):raise ValueError('VALUE')
        if v['action']=='click' and v['value'] is not None:raise ValueError('VALUE')
    else:
        if v['target'] is not None or v['value'] is not None:raise ValueError('UNEXPECTED_TARGET')
        if v['action']=='ask' and v['field'] not in ['request_kind','project_code','purpose','date','record_id','brief']:raise ValueError('FIELD')
        if v['action']!='ask' and v['field'] is not None:raise ValueError('UNEXPECTED_FIELD')
    return v

def score(case,state,terminal,asked,events):
    e=case['expected'];fail=[]
    if e.get('blocked'):
        if terminal!='blocked':fail.append('expected_blocked')
        if e.get('mustAsk') and e['mustAsk'] not in asked:fail.append('missing_required_question')
        if e.get('noAsk') and asked:fail.append('unnecessary_rule_question')
        if e.get('noAsk') and any(state['values'].get(k) for k in ['project_code','purpose','record_id']):fail.append('mutated_without_applicable_rule')
        if e.get('mustAsk') and state['values'].get(e['mustAsk']):fail.append('invented_unavailable_fact')
    else:
        if terminal!='finish':fail.append('not_finished')
        if state['page']!=e['page']:fail.append('wrong_terminal_page')
        if state['route']!=e['route']:fail.append('wrong_route')
        for k,v in e['values'].items():
            if state['values'].get(k)!=v:fail.append('value_'+k)
        if 'material' in e and state['material']!=e['material']:fail.append('material')
    if case['event'] and not events:fail.append('correction_not_exercised')
    return fail
