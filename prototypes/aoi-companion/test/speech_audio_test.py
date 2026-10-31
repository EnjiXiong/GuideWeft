import importlib.util
import io
import json
from pathlib import Path
import threading
import unittest
import wave

spec = importlib.util.spec_from_file_location('speech_audio', Path(__file__).parents[1] / 'native/speech_audio.py')
audio = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audio)


class SpeechAudioTests(unittest.TestCase):
    def test_wave_duration_limit_and_real_header(self):
        data = audio.encode_wave(bytes(32000))
        with wave.open(io.BytesIO(data), 'rb') as f:
            self.assertEqual((f.getnchannels(), f.getsampwidth(), f.getframerate(), f.getnframes()), (1, 2, 16000, 16000))
        for data in [b'', b'x', bytes(960002)]:
            with self.assertRaises(ValueError):
                audio.encode_wave(data)

    def test_cancel_during_device_discovery_never_opens_microphone(self):
        entered, release, complete = threading.Event(), threading.Event(), threading.Event()
        result = []
        def run(*args, **kwargs):
            entered.set()
            release.wait(2)
            return type('Result', (), {'stdout': 'microphone'})()
        def forbidden(*args, **kwargs):
            self.fail('cancelled capture must not start parec')
        r = audio.Recorder(lambda *x: (result.append(x), complete.set()), run=run, popen=forbidden)
        r.start()
        self.assertTrue(entered.wait(2))
        r.cancel()
        release.set()
        self.assertTrue(complete.wait(2))
        self.assertEqual(result, [(None, None, True)])

    def test_monitor_source_is_never_used_as_microphone(self):
        result = []
        r = audio.Recorder(lambda *x: result.append(x), run=lambda *a, **k: type('R', (), {'stdout': 'speaker.monitor'})())
        r._capture()
        self.assertIsNone(result[0][0])
        self.assertIn('麦克风', result[0][1])

    def test_merge_preserves_draft_and_does_not_silently_truncate(self):
        self.assertEqual(audio.merge_transcript('现有内容', '下一步'), '现有内容 下一步')
        with self.assertRaises(ValueError):
            audio.merge_transcript('a' * 590, 'b' * 20)

    def test_disconnected_microphone_is_reported_before_capture(self):
        result = []
        def run(args, **kwargs):
            value = 'mic' if args[-1] == 'get-default-source' else json.dumps([
                {'name': 'mic', 'active_port': 'front', 'ports': [{'name': 'front', 'availability': 'not available'}]}])
            return type('Result', (), {'stdout': value})()
        r = audio.Recorder(lambda *x: result.append(x), run=run,
            popen=lambda *a, **k: self.fail('must not open disconnected input'))
        r._capture()
        self.assertIn('未检测到', result[0][1])


if __name__ == '__main__':
    unittest.main()
