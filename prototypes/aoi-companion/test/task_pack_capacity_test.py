import hashlib
import json
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).parents[1] / 'native'))
from task_pack import parse_manifest
from input_limits import GOAL_MAX, QUESTION_MAX, utf16_length
from speech_audio import merge_transcript

def load(goal, speech=None, guide='Read the archive instructions.'):
    content = guide.encode('utf-8')
    manifest = {'sha256': {'guide.txt': hashlib.sha256(content).hexdigest()},
                'sageTask': {'version': 1, 'url': 'https://example.org/', 'goal': goal,
                             'speechPrompt': goal if speech is None else speech,
                             'guide': {'title': 'Synthetic guide', 'path': 'guide.txt'}}}
    files = {'manifest.json': json.dumps(manifest, ensure_ascii=False).encode('utf-8'), 'guide.txt': content}
    return parse_manifest(files.__getitem__)

class CapacityTests(unittest.TestCase):
    def test_task_pack_preserves_accepted_long_goal_and_speech_prompt(self):
        for text in ['档' * 307, '档' * 1000, '😀' * 500]:
            with self.subTest(length=utf16_length(text)):
                task = load(text)
                self.assertEqual(task['goal'], text)
                self.assertEqual(task['speechPrompt'], text)
        for text in ['档' * 1001, '😀' * 501]:
            with self.assertRaises(ValueError):
                load(text)
            with self.assertRaises(ValueError):
                load('Valid', speech=text)
        with self.assertRaises(ValueError):
            load('Valid', guide='文' * 3001)

    def test_speech_uses_the_same_utf16_boundary_and_never_shortens_input(self):
        self.assertEqual((GOAL_MAX, QUESTION_MAX), (1000, 1200))
        self.assertEqual(merge_transcript('', '😀' * 600), '😀' * 600)
        self.assertEqual(merge_transcript('档' * 700, '文' * 499), '档' * 700 + ' ' + '文' * 499)
        for text in ['😀' * 601, '文' * 1201]:
            with self.assertRaises(ValueError):
                merge_transcript('', text)

if __name__ == '__main__':
    unittest.main()
