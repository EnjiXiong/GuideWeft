#!/usr/bin/env python3
"""Isolated GTK HUD checks and synthetic offscreen previews. No bridge/ASR calls.

Run under a GTK desktop display (a locked display is sufficient):
  python3 scripts/check-hud-native.py --output /private/review/hud
Optional --native selects a staged companion-linux.py while using this package's assets.
"""
import argparse
import copy
import importlib.util
import json
import os
from pathlib import Path
import sys
import time

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--output', required=True, type=Path)
parser.add_argument('--native', type=Path)
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
# A staged checker can explicitly select the real source asset directory.
root = Path(os.environ.get('SAGE_HUD_TEST_ROOT', str(root)))
native = args.native or root / 'native/companion-linux.py'
os.environ['SAGE_AOI_ROOT'] = str(root)
os.environ['SAGE_AOI_ORIGIN'] = 'http://127.0.0.1:1'
os.environ['SAGE_AOI_TOKEN'] = 'synthetic-hud-test-no-bridge'
sys.path.insert(0, str(root / 'native'))
sys.path.insert(0, str(native.parent))
spec = importlib.util.spec_from_file_location('sage_hud', native)
hud = importlib.util.module_from_spec(spec)
spec.loader.exec_module(hud)
hud.Gtk.Settings.get_default().set_property('gtk-enable-animations', False)


class TestHUD(hud.Companion):
    def __init__(self):
        self.calls = []
        self.callbacks = []
        super().__init__(start_services=False, preferences=False)

    def command(self, path, body, done=None, quiet=False, failed=None):
        self.calls.append((path, copy.deepcopy(body)))
        if done:
            self.callbacks.append(done)
        return False

    def allocated(self, *_):
        pass  # Keep deterministic geometry for this isolated test window.


def settle():
    until = time.monotonic() + .12
    while time.monotonic() < until:
        while hud.Gtk.events_pending():
            hud.Gtk.main_iteration_do(False)
        time.sleep(.005)


window = TestHUD()
args.output.mkdir(parents=True, exist_ok=True)

base = {
    'automatic': True, 'phase': 'ready', 'browser': {'connected': True, 'title': '项目资源申请', 'url': 'https://example.org/request'},
    'speech': {'preparation': {'phase': 'ready'}, 'tts': {'available': True, 'phase': 'idle'}},
    'taskFlow': {'id': 'synthetic-task', 'revision': 1, 'active': True, 'goal': '申请项目所需的计算资源', 'completed': [], 'current': {
        'id': 'synthetic-step', 'status': 'needs_review', 'instruction': '在「申请用途」中填写项目目标，以及需要使用的计算资源。',
        'targetId': 'p0', 'materials': [{'label': '项目说明'}], 'missing': [{'field': '预计使用时长'}],
        'expectedObservation': '申请用途与项目说明一致；未知内容先留空。',
        'references': [{'id': 'p0', 'kind': 'form-field', 'label': '申请用途'}, {'id': 'd0', 'kind': 'guide-excerpt', 'label': '项目申请指南 · 所需材料'}],
    }},
}
previews = {}


def capture(name, state, expanded=True):
    window.sending = False
    window.show_execution = False
    window.voice_phase = 'idle'
    window.update(copy.deepcopy(state))
    window.set_expanded(expanded)
    settle()
    # A locked desktop may suspend frame-clock allocations. Allocate and draw
    # the real content tree explicitly, without reading display pixels or
    # reparenting popovers into an unsupported OffscreenWindow.
    width = window.outer.get_preferred_width()[1]
    height = window.outer.get_preferred_height_for_width(width)[1]
    allocation = hud.Gdk.Rectangle()
    allocation.x = allocation.y = 0
    allocation.width, allocation.height = width, height
    window.outer.size_allocate(allocation)
    surface = hud.cairo.ImageSurface(hud.cairo.FORMAT_ARGB32, width, height)
    window.outer.draw(hud.cairo.Context(surface))
    surface.write_to_png(str(args.output / (name + '.png')))
    previews[name] = {'width': width, 'height': height}


capture('hud-expanded', base)
assert window.primary_button.get_label() == '定位填写位置'
assert not window.reply_scroll.get_visible(), 'do not repeat the task as a reply'
assert window.read_button.get_label() == '朗读步骤'
window.calls.clear()
window.primary_button.clicked()
assert window.calls == [('task/locate', {'stepId': 'synthetic-step'})]
window.sent()
window.completed_button.clicked()
assert window.calls[-1] == ('task/progress', {'stepId': 'synthetic-step', 'status': 'completed'})

link = copy.deepcopy(base)
link['taskFlow']['current'].update(instruction='打开「新项目申请」，先查看申请表需要准备哪些材料。')
link['taskFlow']['current']['references'][0]['kind'] = 'link'
capture('hud-link', link)
window.calls.clear()
window.primary_button.clicked()
assert window.calls == [('task/open', {'stepId': 'synthetic-step'})]

capture('hud-collapsed', base, False)
assert not window.body.get_visible() and window.stop_button.get_visible()
window.entry.set_text('保留我的草稿')
window.set_expanded(True)
window.set_expanded(False)
window.set_expanded(True)
assert window.entry.get_text() == '保留我的草稿'
window.entry.set_text('')

question = copy.deepcopy(base)
question['userState'] = {'pending': {'id': 'q1', 'question': '你要申请新资源，还是查看已有申请？', 'options': [
    {'label': '申请新资源', 'outcome': '进入申请页面'}, {'label': '查看已有申请', 'outcome': '查看进度'}]}}
window.set_expanded(False)
window.update(question)
assert window.expanded and window.question_box.get_visible()
assert not window.task_card.get_visible() and not window.primary_button.get_visible()
assert not window.read_button.get_visible(), 'do not expose a hidden old step beside a clarification'
assert window.reply.get_text() == question['userState']['pending']['question']
capture('hud-question', question)
window.calls.clear()
window.choice_buttons[1].clicked()
assert window.calls[-1] == ('clarification', {'id': 'q1', 'skip': False, 'option': 1})
window.sent()
window.update(base)
window.voice_phase = 'recording'
window.voice_id = 'synthetic-recording'
window.calls.clear()
window.entry.emit('focus-out-event', hud.Gdk.Event.new(hud.Gdk.EventType.FOCUS_CHANGE))
assert window.calls[-1] == ('compose', {'active': True}), 'recording keeps the compose lease even when the input loses focus'
window.set_expanded(False)
window.update(base)
assert window.stop_button.get_visible() and not window.send_button.get_sensitive()
window.calls.clear()
window.stop_button.clicked()
assert ('speech/stop', {'id': 'synthetic-recording'}) in window.calls
assert ('execution/stop', {}) in window.calls
assert window.voice_phase == 'idle'

window.update(base)
window.voice_id = 'synthetic-asr'
window.voice_phase = 'transcribing'
window.voice_draft = (window.entry_revision, window.voice_context(), window.entry.get_text())
window.entry.set_text('转写期间用户新输入')
window.transcribed('synthetic-asr', {'text': '旧录音结果'})
assert window.entry.get_text() == '转写期间用户新输入'
assert window.pending_transcript == '旧录音结果'
window.discard_transcript()
window.entry.set_text('')
window.voice_notice_until = 0

paused = copy.deepcopy(base)
paused['paused'] = True
window.update(paused)
window.calls.clear()
window.entry.set_text('不能在暂停时发送')
window.send()
assert not any(p in ('task/refresh', 'guide') for p, _ in window.calls)
window.entry.set_text('')
window.primary_button.clicked()
assert window.calls[-1] == ('pause', {'paused': False})

speaking = copy.deepcopy(base)
speaking['speech']['tts']['phase'] = 'playing'
window.update(speaking)
assert window.read_button.get_label() == '停止播报'
window.calls.clear()
window.read_button.clicked()
assert ('speech/stop', {}) in window.calls
assert not any(p.startswith('task/') or p == 'execution/stop' for p, _ in window.calls)
window.voice_notice_until = 0

window.update(question)
explanation = copy.deepcopy(question)
explanation['taskFlow']['turn'] = {'phase': 'resolved', 'action': 'answer_only'}
explanation['reply'] = '申请是新建请求；查询是查看已有记录。'
window.update(explanation)
assert explanation['reply'] in window.reply.get_text() and window.question_box.get_visible()
window.update(question)
window.entry.set_text('不是新申请了，改成查询进度')
window.calls.clear()
window.send()
assert window.calls[-1] == ('task/message', {'text': '不是新申请了，改成查询进度', 'taskId': 'synthetic-task', 'revision': 1, 'questionId': 'q1'})
window.sent()
window.entry.set_text('')
change = copy.deepcopy(question)
change['taskFlow']['current'] = None
change['taskFlow']['turn'] = {'phase': 'needs_clarification', 'question': '新的目标是什么？'}
window.update(change)
assert window.task_card.get_visible() and not window.question_box.get_visible()
assert not window.primary_button.get_visible() and not window.completed_button.get_visible()
assert window.task_instruction.get_text() == '新的目标是什么？'
answer = copy.deepcopy(base)
answer['taskFlow']['current'] = None
answer['reply'] = '这是对当前字段的解释；目标没有改变。'
window.update(answer)
assert window.task_instruction.get_text() == answer['reply']

response = copy.deepcopy(base)
response['taskFlow']['turn'] = {'phase': 'resolved', 'action': 'follow_up'}
response['reply'] = '本页没有 API key 或 project ID，无法检查；可以继续核对申请用途。'
capture('hud-response', response)
assert window.reply_scroll.get_visible() and window.task_card.get_visible()
assert window.reply.get_text() == response['reply']
assert window.task_instruction.get_text() == base['taskFlow']['current']['instruction']
assert window.content.get_children().index(window.reply_scroll) < window.content.get_children().index(window.task_card)
missing_evidence = copy.deepcopy(response)
missing_evidence['taskFlow'].pop('turn')
missing_evidence['guidance'] = {'status': 'insufficient_evidence'}
window.update(missing_evidence)
assert window.reply_scroll.get_visible() and window.reply.get_text() == response['reply']

stopped = copy.deepcopy(base)
stopped['taskFlow']['stopped'] = True
capture('hud-stopped', stopped)
assert window.primary_button.get_label() == '继续当前任务'
assert not window.completed_button.get_visible()
window.calls.clear()
window.primary_button.clicked()
assert window.calls[-1][0] == 'task/refresh'
window.sent()
window.update(base)
window.entry.set_text('这次提交的内容')
window.send()
window.entry.set_text('提交后写的新草稿')
window.callbacks[-1]({})
assert window.entry.get_text() == '提交后写的新草稿'
window.sent()
window.entry.set_text('')
assert window.more.get_child().get_visible()
assert window.help_button.get_visible() and window.goal_button.get_visible()
window.more_button.set_active(True)
settle()
window.calls.clear()
window.help_button.clicked()
assert window.calls[-1][0] == 'task/shortcut' and window.calls[-1][1]['action'] == 'refresh'
window.sent()

approval = copy.deepcopy(base)
approval['execution'] = {'id': 'synthetic-operation', 'busy': True, 'pending': {'id': 'approval', 'label': '预览已知用途', 'value': '虚构课程项目'}, 'task': '预览填写'}
window.set_expanded(False)
window.update(approval)
assert window.expanded and window.approval.get_visible() and window.stop_button.get_visible()
assert not window.primary_button.get_visible()
assert not window.read_button.get_visible(), 'operation view must not offer an unrelated task utterance'
capture('hud-approval', approval)
long_step = copy.deepcopy(base)
long_step['taskFlow']['current']['instruction'] *= 8
long_step['taskFlow']['current']['materials'] *= 5
capture('hud-long-step', long_step)
assert previews['hud-long-step']['height'] <= 700

review = copy.deepcopy(base)
review['taskFlow']['review'] = {'notice': {'id': 'review-synthetic', 'targetId': 'r1',
    'message': '「联系人」为必填，尚未填写；请核对「在读证明」的上传结果。',
    'instruction': '「联系人」为必填，尚未填写。',
    'items': [{'id': 'r1', 'text': '联系人：页面标记必填。'}]}}
capture('hud-review', review)
assert window.task_instruction.get_text() == review['taskFlow']['review']['notice']['message']
assert window.primary_button.get_label() == '定位待核对项'
assert window.completed_button.get_label() == '暂不提醒'
assert window.read_button.get_label() == '朗读提醒'
assert not window.task_materials.get_visible() and not window.reply_scroll.get_visible()
review_error = copy.deepcopy(review)
review_error['error'] = review_error['taskFlow']['error'] = '模型指导暂不可用。'
window.update(review_error)
assert not window.alert.get_visible(), 'a successful local review must not display an unrelated guidance error'
review_error['taskFlow']['review']['notice'] = None
window.update(review_error)
assert window.alert.get_visible(), 'returning to guidance preserves its unresolved error'
window.update(review)
window.calls.clear()
window.primary_button.clicked()
assert window.calls[-1] == ('task/review/locate', {'id': 'review-synthetic'})
window.sent()
window.completed_button.clicked()
assert window.calls[-1] == ('task/review/dismiss', {'id': 'review-synthetic'})
assert not any(c[0] == 'task/progress' for c in window.calls)
window.sent()
window.calls.clear()
window.read_step()
assert window.calls[-1][0] == 'speech/speak' and window.calls[-1][1]['stepId'] == 'review-synthetic'
assert window.calls[-1][1]['voice'] == 'auto'
window.tts_id = None
clear_review = copy.deepcopy(review)
clear_review['taskFlow']['review']['notice'].update(targetId=None, items=[], message='未发现可检测的必填空项或格式错误。')
capture('hud-review-clear', clear_review)
assert window.primary_button.get_label() == '返回步骤' and not window.completed_button.get_visible()
window.calls.clear()
window.primary_button.clicked()
assert window.calls[-1][0] == 'task/review/dismiss'
window.sent()
window.update(base)
assert window.completed_button.get_label() == '下一步' and window.read_button.get_label() == '朗读步骤'
window.tts_voice.set_active_id('jenny')
window.read_button.clicked()
assert window.calls[-1][0] == 'speech/speak' and window.calls[-1][1]['voice'] == 'jenny'
window.tts_id = None
clone = copy.deepcopy(base)
clone['speech']['tts'].update(available=False, cloneAvailable=True, referenceReady=False)
window.update(clone)
window.tts_voice.set_active_id('own')
window.tts_auto.set_active(True)
window.calls.clear()
window.update(clone)
assert not window.read_button.get_visible() and not any(p == 'speech/speak' for p, _ in window.calls)
window.tts_auto.set_active(False)
clone['speech']['tts']['referenceReady'] = True
window.update(clone)
window.read_button.clicked()
assert window.calls[-1][0] == 'speech/speak' and window.calls[-1][1]['voice'] == 'own'
window.tts_id = None
window.tts_voice.set_active_id('auto')
window.update(base)
window.calls.clear()
window.review_button.clicked()
assert window.calls[-1] == ('task/review', {})
window.sent()
assert window.heatmap_button.get_sensitive()
window.heatmap_button.clicked()
assert window.calls[-1] == ('task/heatmap', {})
window.sent()

idle = {'speech': base['speech']}
capture('hud-welcome', idle)
assert not window.heatmap_button.get_sensitive()
assert not window.badge.get_visible() and not window.status.get_visible()
assert not window.voice_label.get_visible() and not window.context_row.get_visible()
assert previews['hud-welcome']['height'] < 240, 'idle view should contain actions and composer only'
capture('hud-idle', idle, False)
assert not window.stop_button.get_visible()
assert max(p['width'] for p in previews.values()) <= 400, previews
assert max(p['height'] for p in previews.values()) <= 700, previews
window.closed = True
window.destroy()
print(json.dumps({'ok': True, 'checks': ['contextual navigation', 'explicit completion', 'draft preservation', 'clarification priority', 'collapsed Stop', 'stale ASR draft', 'paused Send', 'audio-only Stop', 'stopped task recovery', 'draft edits during Send', 'More menu', 'operation approval', 'long instruction scrolling', 'recording retains compose lease', 'task message routing', 'goal clarification priority', 'answer without next step', 'explain pending choice', 'request answer alongside next step', 'missing page evidence remains visible', 'review reuses task card', 'review locate and dismiss never complete', 'review speech identity', 'clear review returns to step', 'voice selection and local readiness', 'on-demand review menu', 'on-demand heatmap menu'], 'previews': previews}, ensure_ascii=False))
