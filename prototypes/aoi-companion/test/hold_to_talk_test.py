"""Gesture timing and ownership checks without GTK, timers or microphone input."""
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'native'))
from hold_to_talk import HoldToTalk


class Scheduler:
    def __init__(self):
        self.now = self.next_id = 0
        self.timers = {}

    def add(self, milliseconds, callback):
        self.next_id += 1
        self.timers[self.next_id] = (self.now + milliseconds, callback)
        return self.next_id

    def remove(self, timer):
        self.timers.pop(timer, None)

    def advance(self, milliseconds):
        until = self.now + milliseconds
        while self.timers:
            timer = min(self.timers, key=lambda k: self.timers[k][0])
            due, callback = self.timers[timer]
            if due > until:
                break
            self.now = due
            del self.timers[timer]
            callback()
        self.now = until


class HoldGestureTests(unittest.TestCase):
    def setUp(self):
        self.clock, self.calls = Scheduler(), []
        self.hold = HoldToTalk(self.clock.add, self.clock.remove,
            lambda: self.calls.append('start') or True,
            lambda: self.calls.append('finish'), lambda: self.calls.append('abort'))

    def test_short_tap_never_opens_a_microphone(self):
        self.hold.press()
        self.clock.advance(100)
        self.hold.release()
        self.clock.advance(1000)
        self.assertEqual(self.calls, [])

    def test_hold_starts_once_and_release_finishes_once(self):
        self.hold.press()
        self.clock.advance(180)
        for _ in range(10):
            self.hold.press()
        self.assertEqual(self.calls, ['start'])
        self.hold.release()
        self.clock.advance(35)
        self.hold.release()
        self.assertEqual(self.calls, ['start', 'finish'])

    def test_x11_repeat_release_press_does_not_split_the_recording(self):
        self.hold.press()
        self.clock.advance(600)
        for _ in range(5):
            self.hold.release()
            self.clock.advance(1)
            self.hold.press()
            self.clock.advance(40)
        self.assertEqual(self.calls, ['start'])
        self.hold.release()
        self.clock.advance(35)
        self.assertEqual(self.calls, ['start', 'finish'])

    def test_stop_latches_until_release_so_repeat_cannot_restart(self):
        self.hold.press()
        self.clock.advance(180)
        self.hold.cancel()
        self.hold.press()
        self.clock.advance(2000)
        self.hold.release()
        self.clock.advance(35)
        self.assertEqual(self.calls, ['start', 'abort'])
        self.hold.press()
        self.clock.advance(180)
        self.assertEqual(self.calls, ['start', 'abort', 'start'])

    def test_focus_loss_discards_capture_without_waiting_for_key_up(self):
        self.hold.press()
        self.clock.advance(180)
        self.hold.cancel(reset_key=True)
        self.assertFalse(self.hold.down)
        self.hold.release()
        self.clock.advance(1000)
        self.assertEqual(self.calls, ['start', 'abort'])

    def test_cancel_before_threshold_and_unavailable_start_do_not_finish(self):
        self.hold.press()
        self.hold.cancel(reset_key=True)
        self.clock.advance(1000)
        self.assertEqual(self.calls, [])
        self.hold.start = lambda: False
        self.hold.press()
        self.clock.advance(180)
        self.hold.release()
        self.clock.advance(35)
        self.assertEqual(self.calls, [])

    def test_start_can_stop_previous_audio_without_losing_key_ownership(self):
        def start():
            self.hold.cancel(notify=False)
            self.calls.append('start')
            return True
        self.hold.start = start
        self.hold.press()
        self.clock.advance(180)
        self.hold.release()
        self.clock.advance(35)
        self.assertEqual(self.calls, ['start', 'finish'])


if __name__ == '__main__':
    unittest.main()
