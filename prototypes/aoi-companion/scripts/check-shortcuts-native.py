#!/usr/bin/env python3
"""Real GTK callbacks for task shortcuts. Synthetic state; no bridge, audio or browser."""
import copy
import importlib.util
import json
import os
from pathlib import Path
import sys
import time

root = Path(os.environ.get('SAGE_HUD_TEST_ROOT', Path(__file__).resolve().parents[1]))
native = Path(os.environ.get('SAGE_SHORTCUT_NATIVE', root / 'native/companion-linux.py'))
os.environ.update(SAGE_AOI_ROOT=str(root), SAGE_AOI_ORIGIN='http://127.0.0.1:1',
                  SAGE_AOI_TOKEN='synthetic-shortcut-no-bridge')
sys.path.insert(0, str(root / 'native'))
sys.path.insert(0, str(native.parent))
spec = importlib.util.spec_from_file_location('sage_shortcut_hud', native)
hud = importlib.util.module_from_spec(spec)
spec.loader.exec_module(hud)
calls, checks = [], []


class TestHUD(hud.Companion):
    def command(self, path, body, done=None, quiet=False):
        calls.append((path, copy.deepcopy(body)))
        return False

    def allocated(self, *_):
        pass


window = TestHUD(start_services=False, preferences=False)
base = {'phase': 'ready', 'automatic': False,
        'speech': {'preparation': {'phase': 'ready'}, 'tts': {'phase': 'idle'}},
        'taskFlow': {'active': True, 'id': 'synthetic-task', 'revision': 7, 'stopped': False,
                     'current': {'id': 'step-7', 'instruction': '填写项目用途', 'references': []}}}


def settle(seconds=.06):
    until = time.monotonic() + seconds
    while time.monotonic() < until:
        while hud.Gtk.events_pending():
            hud.Gtk.main_iteration_do(False)
        time.sleep(.003)


def event(key, release=False, modifiers=0):
    e = hud.Gdk.Event.new(hud.Gdk.EventType.KEY_RELEASE if release else hud.Gdk.EventType.KEY_PRESS)
    e.keyval, e.state, e.window = key, modifiers, window.get_window()
    return e


def press(key, modifiers=0):
    return window.emit('key-press-event', event(key, modifiers=modifiers))


def release(key):
    return window.emit('key-release-event', event(key, release=True))


def reset(state=None):
    window.hold_focus_lost()
    window.sending = False
    window.show_execution = False
    window.voice_phase = 'idle'
    window.voice_id = None
    window.more.hide()
    window.entry.set_text('')
    window.update(copy.deepcopy(state or base))
    window.set_expanded(True)
    window.title_focus.grab_focus()
    calls.clear()


def commands():
    return [(p, b) for p, b in calls if p.startswith('task/')]


try:
    reset()
    press(hud.Gdk.KEY_Return)
    expected = {'action': 'next', 'taskId': 'synthetic-task', 'revision': 7, 'stepId': 'step-7', 'stopped': False}
    assert commands() == [('task/shortcut', expected)]
    checks.append('Enter confirms exactly the displayed task revision and step')
    for _ in range(4):
        window.sending = False
        press(hud.Gdk.KEY_Return)
    release(hud.Gdk.KEY_Return)
    press(hud.Gdk.KEY_Return)
    assert len(commands()) == 1
    release(hud.Gdk.KEY_Return); settle()
    window.sending = False
    press(hud.Gdk.KEY_Return)
    assert len(commands()) == 2
    checks.append('held and X11-style repeat pairs trigger once until a real release')

    reset()
    window.entry.set_text('保留草稿 r')
    window.title_focus.grab_focus()
    press(hud.Gdk.KEY_r)
    assert commands()[0][1]['action'] == 'refresh' and 'question' not in commands()[0][1]
    assert window.entry.get_text() == '保留草稿 r'
    checks.append('R refreshes without sending or erasing a draft')

    reset()
    window.set_expanded(False)
    assert window.get_focus() == window.title_focus
    press(hud.Gdk.KEY_KP_Enter)
    assert commands()[0][1]['action'] == 'next'
    checks.append('collapsed HUD and keypad Enter use the same explicit action')

    reset()
    window.entry.grab_focus()
    assert not window.keypress(window, event(hud.Gdk.KEY_Return))
    assert not window.keypress(window, event(hud.Gdk.KEY_r))
    assert not commands()
    window.entry.set_text('普通 r 和空格')
    window.entry.emit('activate')
    assert calls[-1][0] == 'task/message' and calls[-1][1]['text'] == '普通 r 和空格'
    assert not any(p == 'task/shortcut' for p, _ in calls)
    checks.append('entry retains ordinary text and Enter-to-send')

    for focus in (window.primary_button, window.completed_button, window.toggle_button, window.mic_button):
        reset(); focus.grab_focus()
        assert not window.keypress(window, event(hud.Gdk.KEY_Return))
        assert not window.keypress(window, event(hud.Gdk.KEY_r))
        assert not commands()
    checks.append('focused buttons retain native key behavior')

    reset()
    for modifier in (hud.Gdk.ModifierType.SHIFT_MASK, hud.Gdk.ModifierType.CONTROL_MASK,
                     hud.Gdk.ModifierType.MOD1_MASK, hud.Gdk.ModifierType.SUPER_MASK):
        assert not window.keypress(window, event(hud.Gdk.KEY_r, modifiers=modifier))
        assert not window.keypress(window, event(hud.Gdk.KEY_Return, modifiers=modifier))
    window.more.show()
    assert not window.keypress(window, event(hud.Gdk.KEY_Return))
    window.more.hide()
    dialog = hud.Gtk.Dialog(transient_for=window, modal=True)
    dialog.show_all()
    assert not window.keypress(window, event(hud.Gdk.KEY_Return))
    dialog.destroy()
    assert not commands()
    checks.append('modifiers popover and modal dialog exclude task shortcuts')

    cases = [('paused', {'paused': True}), ('busy', {'taskFlow': {'busy': True}}),
             ('stopped next', {'taskFlow': {'stopped': True}}),
             ('question', {'userState': {'pending': {'id': 'q', 'question': '哪个任务？', 'options': []}}}),
             ('pending intention', {'taskFlow': {'turn': {'phase': 'needs_clarification', 'question': '哪个目标？'}}}),
             ('execution approval', {'execution': {'id': 'e', 'pending': {'id': 'approval', 'label': '测试'}}}),
             ('review notice', {'taskFlow': {'review': {'notice': {'id': 'review', 'message': '核对联系信息', 'items': []}}}})]
    for label, delta in cases:
        state = copy.deepcopy(base)
        for key, value in delta.items():
            state[key] = {**state.get(key, {}), **value} if isinstance(value, dict) else value
        reset(state)
        press(hud.Gdk.KEY_Return)
        assert not commands(), label
    checks.append('busy pause Stop question approval and review block completion')

    for phase in ('starting', 'recording', 'transcribing'):
        reset(); window.voice_phase = phase
        press(hud.Gdk.KEY_Return); press(hud.Gdk.KEY_r)
        assert not commands()
    checks.append('voice capture and transcription cannot advance or refresh a task')

    reset(); press(hud.Gdk.KEY_r)
    window.hold_focus_lost(); window.sending = False
    press(hud.Gdk.KEY_r)
    assert len(commands()) == 2
    checks.append('focus loss resets the latch when keyup goes to another window')

    reset()
    press(hud.Gdk.KEY_Return)
    window.sent()
    window.emit('key-press-event', event(hud.Gdk.KEY_Escape))
    press(hud.Gdk.KEY_Return)
    assert len(commands()) == 1 and ('execution/stop', {}) in calls
    checks.append('Escape cannot rearm a held completion key')

    assert window.help_button.get_label() == '重新指引 · R'
    assert window.completed_button.get_label() == '下一步'
    assert 'Enter' in window.title_focus.get_tooltip_text()
    assert window.title_focus.get_can_focus()
    checks.append('shortcuts are discoverable in labels/tooltips without standing instructions')
    print(json.dumps({'passed': len(checks), 'checks': checks, 'evidence': 'synthetic GTK callbacks; no physical keyboard/user timing claim'}, ensure_ascii=False))
finally:
    window.task_keys.reset()
    window.closed = True
    window.destroy()
