import asyncio
import importlib.util
import io
import json
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest
from unittest.mock import patch


class TtsWorkerTests(unittest.TestCase):
    def test_missing_player_does_not_leave_decoder_or_pipes_running(self):
        spec = importlib.util.spec_from_file_location('tts_worker', Path(__file__).parents[1] / 'native/tts-worker.py')
        worker = importlib.util.module_from_spec(spec)
        with patch.dict(sys.modules, {'edge_tts': SimpleNamespace()}):
            spec.loader.exec_module(worker)
        events = []
        decoder = SimpleNamespace(stdin=io.BytesIO(), stdout=io.BytesIO(),
            kill=lambda: events.append('killed'), wait=lambda: events.append('reaped'))
        with patch.object(worker.subprocess, 'Popen', side_effect=[decoder, FileNotFoundError('player unavailable')]), \
             patch.object(worker.sys, 'stdin', io.StringIO(json.dumps({'text': '请检查材料。'}))):
            with self.assertRaises(FileNotFoundError):
                asyncio.run(worker.main())
        self.assertEqual(events, ['killed', 'reaped'])
        self.assertTrue(decoder.stdin.closed)
        self.assertTrue(decoder.stdout.closed)


if __name__ == '__main__':
    unittest.main()
