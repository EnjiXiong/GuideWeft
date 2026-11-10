"""Presentation decisions for the task HUD. No browser or speech side effects."""


def presentation(state, *, sending=False, voice_phase='idle', execution_view=False):
    task = state.get('taskFlow') or {}
    continuation_hold = bool(task.get('active') and task.get('continuationHold') and not task.get('stopped'))
    step = {} if continuation_hold else task.get('current') or {}
    execution = state.get('execution') or {}
    speech = state.get('speech') or {}
    tts = speech.get('tts') or {}
    turn = task.get('turn') or {}
    turn_held = turn.get('phase') in ('interpreting', 'needs_clarification', 'error')
    question = None if continuation_hold else (state.get('userState') or {}).get('pending')
    review = (task.get('review') or {}).get('notice') if not continuation_hold and not turn_held and not question and not execution_view and not task.get('stopped') else None
    # An answer to an explicit turn can coexist with a next step. In particular,
    # missing page evidence must not disappear behind an otherwise valid action.
    reply = (state.get('reply') or '').strip()
    task_reply = bool(task.get('active') and step and reply and not turn_held and not question
        and reply != (step.get('instruction') or '').strip()
        and ((turn.get('phase') == 'resolved' and turn.get('action') in ('follow_up', 'answer_only'))
             or (state.get('guidance') or {}).get('status') == 'insufficient_evidence'))
    paused = bool(state.get('paused'))
    working = bool(task.get('busy') or execution.get('busy') or state.get('phase') == 'thinking' or sending)
    voice_busy = voice_phase != 'idle' or tts.get('phase') in ('playing', 'synthesizing')
    enabled = not working and voice_phase == 'idle' and not paused
    primary, label = 'start', '开始任务'
    if paused:
        primary, label = 'resume', '继续指导'
    elif turn_held or question or execution_view:
        primary, label = None, ''
    elif task.get('active') and task.get('stopped'):
        primary, label = 'refresh', '继续当前任务'
    elif continuation_hold:
        primary, label = 'refresh', '继续指导'
    elif review:
        primary, label = ('review-locate', '定位待核对项') if review.get('targetId') else ('review-dismiss', '返回步骤')
    elif task.get('active'):
        target = next((r for r in step.get('references', []) if r.get('id') == step.get('targetId')), {})
        if target.get('kind') == 'link':
            primary, label = 'open', '打开所需页面'
        elif step.get('targetId'):
            primary, label = 'locate', '定位填写位置' if target.get('kind') == 'form-field' else '定位当前步骤'
        else:
            primary, label = 'refresh', '查看当前步骤'
    if voice_phase == 'recording':
        badge = '正在录音'
    elif voice_phase in ('starting', 'transcribing'):
        badge = '语音处理中'
    elif tts.get('phase') in ('playing', 'synthesizing'):
        badge = '播报中' if tts.get('phase') == 'playing' else '准备播报'
    elif paused:
        badge = '已暂停'
    elif working:
        badge = '正在准备下一步'
    elif turn.get('phase') == 'needs_clarification':
        badge = '请说明新的目标'
    elif turn.get('phase') == 'error':
        badge = '目标尚未更改'
    elif execution.get('pending'):
        badge = '有操作需要确认'
    elif question:
        badge = '有一个问题'
    elif task.get('active') and task.get('stopped'):
        badge = '已停止指导'
    elif continuation_hold:
        badge = '指导已暂停'
    elif task.get('error') or state.get('error'):
        badge = '需要查看'
    elif review:
        badge = '待核对' if review.get('items') else '检查结果'
    elif step.get('status') == 'blocked':
        badge = '这步受阻'
    else:
        badge = ''
    return {
        'primary': primary, 'primary_label': label,
        'primary_enabled': (not working and voice_phase == 'idle') if paused else enabled,
        'task_card': bool(task.get('active')) and (not question or turn_held) and not execution_view,
        'reply': not working and bool((question and not turn_held) or execution_view or (task_reply and not review) or (not task.get('active') and state.get('reply'))),
        'welcome': not task.get('active') and not question and not execution_view and not state.get('reply'),
        'complete': bool(review.get('targetId')) if review else bool(task.get('active') and step) and not task.get('stopped') and not turn_held and not question and not execution_view,
        'review': bool(review),
        'complete_enabled': enabled,
        'send_enabled': enabled,
        'stop': bool(working or voice_busy or (task.get('active') and not task.get('stopped')) or execution.get('pending')),
        'badge': badge,
    }


def clamp_position(x, y, width, height, area):
    """Keep the title/controls reachable after a resize or monitor change."""
    left, top, available_width, available_height = area
    return (max(left, min(int(x), left + max(0, available_width - width))),
            max(top, min(int(y), top + max(0, available_height - height))))


def task_instruction(state, *, sending=False):
    task = state.get('taskFlow') or {}
    turn = task.get('turn') or {}
    if task.get('stopped'):
        return '任务内容已保留。继续后会重新查看当前页面。'
    if task.get('busy') or state.get('phase') == 'thinking' or sending or turn.get('phase') == 'interpreting':
        return '正在核对进度，准备下一步…'
    if turn.get('phase') in ('needs_clarification', 'error'):
        return turn.get('question') or turn.get('notice') or '请查看当前问题。'
    review = (task.get('review') or {}).get('notice') or {}
    step = task.get('current') or {}
    text = review.get('message') or step.get('instruction') or state.get('reply') or task.get('note') or '正在读取页面…'
    if (task.get('workflow') or {}).get('preview'):
        text = '仅预览后续，略过项仍未完成。\n' + text
    return text


def workflow_rows(task):
    titles = {'pending': '待处理', 'in_progress': '正在处理', 'reported': '已报告，待核对结果',
              'observed': '已填写，待本人核对', 'checked': '本人已核对', 'deferred': '仅预览，实际未完成'}
    return [titles.get(n.get('status'), '待核对') + ' · ' + n.get('label', '')
            for n in (task.get('workflow') or {}).get('nodes', []) if n.get('kind') != 'navigation']
