import ast
from pathlib import Path
import sys
from types import SimpleNamespace
import unittest

NATIVE = Path(__file__).resolve().parents[1] / 'native'
sys.path.insert(0, str(NATIVE))
from input_limits import GOAL_MAX, QUESTION_MAX, utf16_length, validate_goal, validate_question


# Execute the production dialog/submission methods without importing GTK, opening
# a desktop window, or constructing an API client.
source = ast.parse((NATIVE / 'companion-linux.py').read_text())
companion = next(n for n in source.body if isinstance(n, ast.ClassDef) and n.name == 'Companion')
names = {'bind_draft_dialog', 'stop_all', 'send', 'help'}
methods = [n for n in companion.body if isinstance(n, ast.FunctionDef) and n.name in names]
namespace = {'Gtk': SimpleNamespace(ResponseType=SimpleNamespace(OK=1)),
             'validate_goal': validate_goal, 'validate_question': validate_question,
             'presentation': lambda *a, **k: {'send_enabled': True}}
exec(compile(ast.Module(body=methods, type_ignores=[]), str(NATIVE / 'companion-linux.py'), 'exec'), namespace)


class Label:
    def __init__(self):
        self.text, self.visible = '', False
    def set_no_show_all(self, value): pass
    def set_text(self, text): self.text = text
    def show(self): self.visible = True
    def hide(self): self.visible = False


class Dialog:
    def __init__(self):
        self.handlers = {}
        self.visible = False
        self.destroyed = False
        self.present_count = 0
    def get_content_area(self): return self
    def connect(self, name, callback): self.handlers[name] = callback
    def show_all(self): self.visible = True
    def hide(self): self.visible = False
    def present(self): self.present_count += 1
    def response(self, value): self.handlers['response'](self, value)
    def destroy(self):
        if not self.destroyed:
            self.destroyed = True
            self.visible = False
            self.handlers['destroy'](self)


class Harness:
    bind_draft_dialog = namespace['bind_draft_dialog']
    stop_all = namespace['stop_all']
    send = namespace['send']
    help = namespace['help']
    def __init__(self):
        self.calls = []
        self.closed = False
        self.draft_dialog = None
        self.state = {'ready': True}
        self.sending = False
        self.voice_phase = 'idle'
        self.show_execution = False
        self.question_id = None
        self.entry_revision = 0
        self.draft = ''
        self.entry = SimpleNamespace(get_text=lambda: self.draft, set_text=self.set_draft)
    def set_draft(self, text):
        self.draft = text
        self.entry_revision += 1
    def command(self, path, body, done=None, quiet=False, failed=None):
        self.calls.append({'path': path, 'body': body, 'done': done, 'failed': failed})
    def label(self, *args):
        self.error_label = Label()
        return self.error_label
    def stop_voice(self, *args, **kwargs): pass
    def show_error(self, error): self.error = error


class InputLimitsTest(unittest.TestCase):
    def test_utf16_exact_boundaries_and_no_mutation(self):
        for valid in ['中' * 1000, '😀' * 500, 'a' * 999 + '中']:
            self.assertEqual(validate_goal(valid, required=True), valid)
        for invalid in ['中' * 1001, '😀' * 501, 'a' * 999 + '😀']:
            original = invalid
            with self.assertRaisesRegex(ValueError, '任务目标最多 1000'):
                validate_goal(invalid)
            self.assertEqual(invalid, original)
        self.assertEqual(utf16_length('a😀中'), 4)
        self.assertEqual(utf16_length('\ud800'), 1)
    def test_optional_and_required_goal(self):
        self.assertEqual(validate_goal('  '), '')
        self.assertEqual(validate_goal('  可执行目标  '), '可执行目标')
        with self.assertRaisesRegex(ValueError, '请先填写'):
            validate_goal('  ', required=True)
    def test_question_is_separate_limit(self):
        self.assertEqual(validate_question('😀' * 600), '😀' * 600)
        self.assertEqual(validate_question('文' * 1200), '文' * 1200)
        with self.assertRaisesRegex(ValueError, '问题最多 1200'):
            validate_question('文' * 1201)
        self.assertEqual((GOAL_MAX, QUESTION_MAX), (1000, 1200))


class DraftLifecycleTest(unittest.TestCase):
    def setUp(self):
        self.h = Harness()
        self.dialog = Dialog()
        self.raw = '文' * 1001
        self.h.bind_draft_dialog(self.dialog, 'task/start',
            lambda: {'goal': validate_goal(self.raw, required=True)})
    def request(self):
        return [c for c in self.h.calls if c['path'] == 'task/start']
    def test_invalid_stays_editable_without_request(self):
        self.dialog.response(1)
        self.assertFalse(self.dialog.destroyed)
        self.assertTrue(self.dialog.visible)
        self.assertEqual(self.raw, '文' * 1001)
        self.assertEqual(self.request(), [])
        self.assertIn('1000', self.h.error_label.text)
    def test_failure_preserves_then_explicit_retry_closes_only_on_success(self):
        self.raw = '保留全部约束，不提交'
        self.dialog.response(1)
        self.assertFalse(self.dialog.visible)
        self.assertFalse(self.dialog.destroyed)
        self.dialog.response(1)
        self.assertEqual(len(self.request()), 1)
        self.request()[0]['failed']('连接失败')
        self.assertTrue(self.dialog.visible)
        self.assertEqual(self.raw, '保留全部约束，不提交')
        self.assertEqual(len(self.request()), 1)
        self.dialog.response(1)
        self.assertEqual(len(self.request()), 2)
        self.request()[1]['done']({})
        self.assertTrue(self.dialog.destroyed)
        self.assertIsNone(self.h.draft_dialog)
    def test_cancel_does_not_submit(self):
        self.dialog.response(-1)
        self.assertTrue(self.dialog.destroyed)
        self.assertEqual(self.request(), [])
    def test_stop_and_late_failure_cannot_reopen_or_retry(self):
        self.raw = '完整目标'
        self.dialog.response(1)
        request = self.request()[0]
        self.h.stop_all()
        request['failed']('请求已取消')
        request['done']({})
        self.assertTrue(self.dialog.destroyed)
        self.assertFalse(self.dialog.visible)
        self.assertEqual(len(self.request()), 1)
        self.assertEqual(len([c for c in self.h.calls if c['path'] == 'execution/stop']), 1)
    def test_app_close_suppresses_late_failure(self):
        self.raw = '完整目标'
        self.dialog.response(1)
        self.h.closed = True
        self.request()[0]['failed']('连接失败')
        self.assertFalse(self.dialog.visible)
        self.assertEqual(len(self.request()), 1)
    def test_main_question_overlimit_preserves_draft_and_sends_nothing(self):
        self.h.draft = '😀' * 601
        self.h.send()
        self.h.help()
        self.assertEqual(self.h.draft, '😀' * 601)
        self.assertEqual(self.h.calls, [])
        self.assertIn('1200', self.h.error)
    def test_main_question_failed_and_newer_draft_not_cleared(self):
        self.h.draft = '问题' * 600
        self.h.send()
        request = self.h.calls[-1]
        self.assertEqual(request['path'], 'guide')
        self.assertEqual(request['body']['question'], '问题' * 600)
        # No success callback: an API error leaves the full draft untouched.
        self.assertEqual(self.h.draft, '问题' * 600)
        self.h.set_draft('新的补充')
        request['done']({})
        self.assertEqual(self.h.draft, '新的补充')


if __name__ == '__main__':
    unittest.main()
