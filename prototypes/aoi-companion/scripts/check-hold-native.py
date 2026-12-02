#!/usr/bin/env python3
"""Exercise real GTK Space callbacks with fake capture/ASR; never open a microphone."""
import importlib.util
import json
import os
from pathlib import Path
import sys
import threading
import time

root = Path(os.environ.get('SAGE_HUD_TEST_ROOT', Path(__file__).resolve().parents[1]))
os.environ.update(SAGE_AOI_ROOT=str(root), SAGE_AOI_ORIGIN='http://127.0.0.1:1',
                  SAGE_AOI_TOKEN='synthetic-hold-no-bridge')
sys.path.insert(0, str(root / 'native'))
spec = importlib.util.spec_from_file_location('sage_hold_hud', root / 'native/companion-linux.py')
hud = importlib.util.module_from_spec(spec)
spec.loader.exec_module(hud)
calls, recorders, checks = [], [], []
begin_gate = None


def api(path, body=None):
    calls.append((path, body))
    if path == 'speech/begin' and begin_gate is not None:
        assert begin_gate.wait(3), 'test gate was not released'
    if path == 'speech/transcribe':
        result = {'id': body['id'], 'text': '请检查 project ID。'}
        if any(path == 'speech/begin' and begin.get('id') == body['id'] and begin.get('useAsReference')
               for path, begin in calls):
            result['referenceSaved'] = True
        return result
    return {}


class FakeRecorder:
    def __init__(self, complete, progress):
        self.complete, self.progress = complete, progress
        self.device_name = 'Synthetic input'
        self.started = self.finished = self.cancelled = False
        recorders.append(self)

    def start(self):
        self.started = True
        self.progress(.2, .4)

    def finish(self):
        self.finished = True
        self.complete(b'synthetic-audio-not-a-real-WAV', None, False)

    def cancel(self):
        self.cancelled = True
        self.complete(None, None, True)


class TestHUD(hud.Companion):
    def command(self, path, body, done=None, quiet=False):
        calls.append((path, body))
        if done:
            hud.GLib.idle_add(done, {})
        return False

    def allocated(self, *_):
        pass


hud.api, hud.Recorder = api, FakeRecorder
window = TestHUD(start_services=False, preferences=False)
state = {'speech': {'preparation': {'phase': 'ready'},
                    'tts': {'available': True, 'phase': 'idle', 'cloneAvailable': True}}}


def settle(seconds=.1):
    until = time.monotonic() + seconds
    while time.monotonic() < until:
        while hud.Gtk.events_pending():
            hud.Gtk.main_iteration_do(False)
        time.sleep(.003)


def event(key=hud.Gdk.KEY_space, release=False, modifiers=0):
    e = hud.Gdk.Event.new(hud.Gdk.EventType.KEY_RELEASE if release else hud.Gdk.EventType.KEY_PRESS)
    e.keyval, e.state = key, modifiers
    e.window = window.get_window()
    return e


def press():
    return window.emit('key-press-event', event())


def release():
    return window.emit('key-release-event', event(release=True))


def reset():
    window.hold_focus_lost()
    window.stop_voice(quiet=True)
    settle()
    window.update(state)
    window.set_expanded(True)
    window.toggle_button.grab_focus()
    window.entry.set_text('')
    window.discard_transcript()
    calls.clear()
    recorders.clear()


try:
    reset()
    press(); settle(.06); release(); settle(.2)
    assert not recorders and not any(p == 'speech/begin' for p, _ in calls)
    checks.append('short tap does not capture')

    reset()
    press(); settle(.3)
    assert window.voice_phase == 'recording' and len(recorders) == 1
    for _ in range(4):
        press()
    release(); settle(.2)
    assert recorders[0].finished and window.entry.get_text() == '请检查 project ID。'
    assert window.voice_phase == 'idle' and len(recorders) == 1
    assert not any(p in ('guide', 'task/message', 'clarification', 'task/start') for p, _ in calls)
    checks.append('hold release transcribes once without sending')

    reset()
    window.entry.grab_focus()
    assert not window.keypress(window, event()), 'typing must retain Space'
    assert not window.keyrelease(window, event(release=True))
    window.toggle_button.grab_focus()
    assert not window.keypress(window, event(modifiers=hud.Gdk.ModifierType.CONTROL_MASK))
    window.more.show()
    assert not window.keypress(window, event()), 'popover controls keep their normal keys'
    window.more.hide(); settle(.2)
    assert not recorders
    checks.append('text fields modifiers and popovers are excluded')

    reset()
    begin_gate = threading.Event()
    press(); settle(.24)
    assert window.voice_phase == 'starting'
    release(); settle(.06)
    begin_gate.set(); settle(.15)
    begin_gate = None
    assert not recorders and window.voice_phase == 'idle'
    assert not any(p == 'speech/transcribe' for p, _ in calls)
    checks.append('release before begin prevents late microphone opening')

    reset()
    begin_gate = threading.Event()
    press(); settle(.24)
    window.entry.grab_focus(); settle(.06)
    begin_gate.set(); settle(.15)
    begin_gate = None
    assert not recorders and window.voice_phase == 'idle'
    checks.append('editing focus cancels pending hold capture')

    reset()
    press(); settle(.3)
    window.hold_focus_lost(); settle(.15)
    assert recorders[0].cancelled and window.voice_phase == 'idle'
    assert not any(p == 'speech/transcribe' for p, _ in calls)
    assert not window.entry.get_text()
    checks.append('window focus loss cancels and discards')

    reset()
    press(); settle(.3)
    window.emit('key-press-event', event(hud.Gdk.KEY_Escape)); settle(.1)
    press(); settle(.25); release(); settle(.1)
    assert len(recorders) == 1 and recorders[0].cancelled
    assert not any(p == 'speech/transcribe' for p, _ in calls)
    checks.append('Escape cancels and held-key repeat cannot restart')

    reset()
    press(); settle(.3)
    window.entry.set_text('用户在转写前编辑的草稿')
    release(); settle(.2)
    assert window.entry.get_text() == '用户在转写前编辑的草稿'
    assert window.pending_transcript == '请检查 project ID。'
    checks.append('concurrent draft edits survive hold dictation')

    reset()
    window.mic_button.clicked(); settle(.15)
    assert window.voice_phase == 'recording'
    window.mic_button.clicked(); settle(.15)
    assert recorders[0].finished and window.entry.get_text() == '请检查 project ID。'
    checks.append('click recording remains available')

    reset()
    window.reference_enroll.set_active(True)
    window.mic_button.clicked(); settle(.15)
    assert window.voice_phase == 'recording' and not window.reference_enroll.get_active()
    window.mic_button.clicked(); settle(.15)
    assert window.entry.get_text() == '请检查 project ID。' and '声音参考已设定' in window.voice_notice
    window.mic_button.clicked(); settle(.15)
    window.mic_button.clicked(); settle(.15)
    begins = [body for path, body in calls if path == 'speech/begin']
    assert [body.get('useAsReference') for body in begins] == [True, None]
    assert not any(p in ('guide', 'task/message', 'clarification', 'task/start') for p, _ in calls)
    checks.append('opted-in capture retains one reference and still transcribes to the draft')
finally:
    if begin_gate is not None:
        begin_gate.set()
    window.stop_voice(quiet=True)
    window.closed = True
    window.destroy()

print(json.dumps({'ok': True, 'checks': checks, 'realMicrophoneOpened': False, 'modelCalls': 0}))
