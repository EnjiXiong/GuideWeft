"""Behavior checks for contextual task controls; no GTK, model or microphone."""
import copy
from pathlib import Path
import sys
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'native'))
from hud_state import presentation, clamp_position, task_instruction, workflow_rows


def task_state(kind='link'):
    return {'taskFlow': {'active': True, 'current': {'id': 'step1', 'targetId': 'p0',
            'references': [{'id': 'p0', 'kind': kind}]}}}


class TaskControls(unittest.TestCase):
    def test_processing_hides_stale_missing_evidence_and_reply(self):
        state = {'phase': 'thinking', 'reply': '依据不足', 'taskFlow': {'active': True, 'busy': True,
                 'note': '材料不足', 'current': {'instruction': '缺少资料'}}}
        self.assertEqual(task_instruction(state), '正在核对进度，准备下一步…')
        self.assertFalse(presentation(state)['reply'])
        state['taskFlow']['busy'] = False
        state['phase'] = 'idle'
        self.assertEqual(task_instruction(state), '缺少资料')

    def test_progress_list_attributes_reports_and_preview_without_fake_completion(self):
        task = {'workflow': {'preview': True, 'nodes': [
            {'label': 'Saved details', 'kind': 'field', 'status': 'reported'},
            {'label': 'Invoice', 'kind': 'material', 'status': 'deferred'}]}}
        self.assertIn('待核对结果', workflow_rows(task)[0])
        self.assertIn('实际未完成', workflow_rows(task)[1])
        self.assertIn('仅预览后续', task_instruction({'taskFlow': task}))

    def test_link_and_field_have_distinct_primary_actions(self):
        self.assertEqual(presentation(task_state())['primary'], 'open')
        self.assertEqual(presentation(task_state('form-field'))['primary'], 'locate')
        self.assertEqual(presentation(task_state('heading'))['primary_label'], '定位当前步骤')

    def test_document_evidence_is_not_a_navigation_target(self):
        state = task_state('guide-excerpt')
        state['taskFlow']['current'].pop('targetId')
        self.assertEqual(presentation(state)['primary'], 'refresh')

    def test_idle_and_ready_step_have_no_redundant_badge(self):
        self.assertEqual(presentation({})['badge'], '')
        self.assertEqual(presentation(task_state())['badge'], '')

    def test_completion_stays_explicit(self):
        view = presentation(task_state())
        self.assertTrue(view['complete'])
        self.assertNotEqual(view['primary'], 'complete')

    def test_busy_and_recording_disable_task_actions_but_keep_stop(self):
        state = task_state()
        state['taskFlow']['busy'] = True
        for view in (presentation(state), presentation(task_state(), sending=True),
                     presentation(task_state(), voice_phase='transcribing')):
            self.assertFalse(view['primary_enabled'])
            self.assertFalse(view['complete_enabled'])
            self.assertFalse(view['send_enabled'])
            self.assertTrue(view['stop'])

    def test_pending_question_takes_priority_over_old_task_step(self):
        state = task_state()
        state['userState'] = {'pending': {'id': 'q'}}
        view = presentation(state)
        self.assertIsNone(view['primary'])
        self.assertFalse(view['task_card'])
        self.assertFalse(view['complete'])
        self.assertTrue(view['reply'])

    def test_paused_resume_cannot_complete_or_send(self):
        state = task_state()
        state['paused'] = True
        view = presentation(state)
        self.assertEqual(view['primary'], 'resume')
        self.assertTrue(view['primary_enabled'])
        self.assertFalse(view['complete_enabled'])
        self.assertFalse(view['send_enabled'])

    def test_stop_available_for_audio_without_task(self):
        self.assertTrue(presentation({}, voice_phase='recording')['stop'])
        self.assertTrue(presentation({'speech': {'tts': {'phase': 'playing'}}})['stop'])
        self.assertFalse(presentation({})['stop'])

    def test_stopped_task_needs_fresh_guidance_not_old_navigation(self):
        state = task_state()
        state['taskFlow']['stopped'] = True
        view = presentation(state)
        self.assertEqual(view['primary'], 'refresh')
        self.assertEqual(view['primary_label'], '继续当前任务')
        self.assertFalse(view['complete'])
        self.assertFalse(view['stop'])
        self.assertEqual(view['badge'], '已停止指导')

    def test_checker_hold_has_enabled_fresh_recovery_without_old_actions(self):
        state = task_state('form-field')
        state['taskFlow'].update({
            'continuationHold': {'code': 'FACT_CHECK_UNAVAILABLE'}, 'busy': False,
            'note': '原目标、资料和完成报告仍保留；请说“继续”重新核对。',
            'turn': {'phase': 'resolved', 'action': 'follow_up'},
            'review': {'notice': {'targetId': 'old-review'}},
        })
        state['phase'] = 'error'
        state['error'] = '已有资料核对仍未通过，接续已暂停。'
        state['reply'] = 'An old instruction'
        view = presentation(state)
        self.assertEqual(view['primary'], 'refresh')
        self.assertEqual(view['primary_label'], '继续指导')
        self.assertTrue(view['primary_enabled'])
        self.assertTrue(view['task_card'])
        self.assertTrue(view['send_enabled'])
        self.assertFalse(view['complete'])
        self.assertFalse(view['review'])
        self.assertFalse(view['reply'])
        self.assertEqual(view['badge'], '指导已暂停')

    def test_execution_approval_is_not_hidden_by_task_actions(self):
        view = presentation(task_state(), execution_view=True)
        self.assertIsNone(view['primary'])
        self.assertFalse(view['task_card'])
        self.assertTrue(view['reply'])

    def test_pending_intent_holds_old_task_actions_and_old_question(self):
        state = task_state()
        state['userState'] = {'pending': {'id': 'old-question'}}
        for phase in ('interpreting', 'needs_clarification', 'error'):
            state['taskFlow']['turn'] = {'phase': phase}
            view = presentation(state)
            self.assertIsNone(view['primary'])
            self.assertFalse(view['complete'])
            self.assertFalse(view['reply'])
            self.assertTrue(view['task_card'])

    def test_presentation_does_not_modify_task(self):
        state = task_state()
        before = copy.deepcopy(state)
        presentation(state)
        self.assertEqual(state, before)

    def test_request_answer_survives_a_coexisting_next_step(self):
        state = task_state('form-field')
        state['taskFlow']['current']['instruction'] = '核对申请用途。'
        state['reply'] = '本页没有 API key 或 project ID，无法检查。'
        state['taskFlow']['turn'] = {'phase': 'resolved', 'action': 'follow_up'}
        view = presentation(state)
        self.assertTrue(view['reply'])
        self.assertTrue(view['task_card'])
        self.assertEqual(view['primary'], 'locate')
        state['taskFlow']['turn'] = {'phase': 'interpreting'}
        self.assertFalse(presentation(state)['reply'], 'do not present the old answer as the new response')

    def test_missing_evidence_is_visible_without_duplicating_an_instruction(self):
        state = task_state()
        state['guidance'] = {'status': 'insufficient_evidence'}
        state['reply'] = '当前页面没有要求检查的字段。'
        self.assertTrue(presentation(state)['reply'])
        state['taskFlow']['current']['instruction'] = state['reply']
        self.assertFalse(presentation(state)['reply'])

    def test_expansion_at_screen_edge_stays_reachable(self):
        self.assertEqual(clamp_position(1800, 950, 376, 550, (0, 24, 1920, 1056)), (1544, 530))
        self.assertEqual(clamp_position(-1800, 60, 376, 550, (-1920, 0, 1920, 1080)), (-1800, 60))
        self.assertEqual(clamp_position(500, 800, 376, 900, (0, 0, 1024, 768)), (500, 0))


if __name__ == '__main__':
    unittest.main()
