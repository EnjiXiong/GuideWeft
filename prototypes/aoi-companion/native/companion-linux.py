#!/usr/bin/env python3
"""GTK character for SAGE's authenticated loopback bridge; no model credentials."""
import fcntl
import json
import os
from pathlib import Path
import signal
import threading
import time
import urllib.error
import urllib.request

import gi
if os.environ.get('SAGE_GI_CAIRO_PATH'):
    gi.__path__.append(os.environ['SAGE_GI_CAIRO_PATH'])
gi.require_foreign('cairo')
gi.require_version('Gtk', '3.0')
from gi.repository import Gtk, Gdk, GdkPixbuf, GLib, Pango
import cairo

ROOT = Path(os.environ['SAGE_AOI_ROOT'])
ORIGIN = os.environ['SAGE_AOI_ORIGIN']
TOKEN = os.environ['SAGE_AOI_TOKEN']
RUNTIME = ROOT / '.runtime'
RUNTIME.mkdir(exist_ok=True)
lock_path = Path(os.environ.get('XDG_RUNTIME_DIR', '/tmp')) / ('sage-character-%s.lock' % os.getuid())
lock = open(lock_path, 'a')
os.chmod(lock_path, 0o600)
try:
    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
except BlockingIOError:
    print(json.dumps({'error': 'another_character_is_running'}), flush=True)
    raise SystemExit(73)


def api(path, body=None):
    data = None if body is None else json.dumps(body).encode()
    request = urllib.request.Request(ORIGIN + '/api/' + path, data=data,
        headers={'X-Sage-Token': TOKEN, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(request, timeout=100 if path.startswith('task/') or path in ('guide', 'clarification') else 15) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        try:
            message = json.loads(error.read()).get('error', '操作未完成。')
        except (ValueError, UnicodeDecodeError):
            message = '操作未完成。'
        raise RuntimeError(message) from None
    except (OSError, ValueError):
        raise RuntimeError('连接暂不可用，请检查 Harness 中的 SAGE 插件。') from None


class Companion(Gtk.Window):
    def __init__(self):
        super().__init__(title='SAGE · 任务指导')
        self.set_wmclass('sage-companion', 'SageCompanion')
        self.set_decorated(False)
        self.set_resizable(False)
        self.set_keep_above(True)
        self.set_skip_taskbar_hint(True)
        self.set_app_paintable(True)
        visual = self.get_screen().get_rgba_visual()
        if visual:
            self.set_visual(visual)
        self.connect('draw', self.background)
        self.connect('delete-event', self.end)
        self.connect('key-press-event', self.keypress)
        self.state = {}
        self.polling = False
        self.show_execution = False
        self.execution_id = ''
        self.pending_id = None
        self.sending = False
        self.closed = False
        self.local_error = ''
        self.error_until = 0
        self.question_id = None

        css = Gtk.CssProvider()
        css.load_from_data(b'''
        window { background-color: transparent; }
        .task-dialog, .task-dialog box, .task-dialog viewport, .task-dialog scrolledwindow { background-color: #f6faff; background-image: none; }
        .task-dialog textview, .task-dialog textview text { background-color: #ffffff; color: #19304d; caret-color: #19304d; }
        .panel { background: rgba(246,250,255,0.98); border: 1px solid #bfccdd; border-radius: 18px; padding: 12px; }
        label { color: #19304d; font-family: "Noto Sans CJK SC", sans-serif; font-size: 13px; }
        .title { font-size: 16px; font-weight: 600; }
        .muted { color: #536b85; font-size: 11px; }
        .reply { font-size: 14px; }
        button { background-image: none; background-color: #e7eff9; color: #19304d; border: 1px solid #b9cbe0; border-radius: 8px; padding: 5px 8px; min-height: 20px; }
        button:disabled { color: #728398; background-color: #edf1f6; }
        button:hover { background-color: #d5e5f8; }
        entry { background-color: white; color: #19304d; border: 1px solid #b9cbe0; border-radius: 8px; min-height: 32px; }
        .stop { color: #962c34; }
        ''')
        Gtk.StyleContext.add_provider_for_screen(self.get_screen(), css, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION)
        outer = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=0)
        outer.set_size_request(390, -1)
        outer.set_margin_top(4)
        outer.set_margin_start(4)
        outer.set_margin_end(4)
        self.add(outer)
        panel = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=8)
        panel.get_style_context().add_class('panel')
        outer.pack_start(panel, False, False, 0)
        header = self.row(panel)
        title = Gtk.Label(label='SAGE  ·  任务指导')
        title.get_style_context().add_class('title')
        title.set_xalign(0)
        drag = Gtk.EventBox()
        drag.add(title)
        drag.connect('button-press-event', self.drag)
        header.pack_start(drag, True, True, 0)
        self.pause_button = self.button(header, '暂停', self.pause)
        self.button(header, '结束', self.end)
        advanced = Gtk.Expander(label='设置与其他帮助')
        advanced_box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=6)
        advanced.add(advanced_box)
        mode_row = self.row(advanced_box)
        self.mode_combo = Gtk.ComboBoxText()
        for key, label in [('auto','自动判断'),('overview','页面导览'),('concept','理解概念'),('compare','比较选择'),('steps','下一步'),('troubleshoot','排查问题'),('reference','查找依据')]:
            self.mode_combo.append(key, label)
        self.mode_combo.set_active_id('auto')
        self.mode_combo.connect('changed', self.change_mode)
        mode_row.pack_start(self.mode_combo, False, False, 0)
        self.mode_label = self.label(mode_row, '待明确', 'muted')
        self.source = self.label(panel, '点击“开始任务”，提供目标、网站和可选指南。', 'muted')

        self.task_card = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=6)
        self.task_title = self.label(self.task_card, '当前步骤', 'title')
        self.task_instruction = self.label(self.task_card, '', 'reply')
        self.task_materials = self.label(self.task_card, '', 'muted')
        self.task_progress_label = self.label(self.task_card, '', 'muted')
        action_row = self.row(self.task_card)
        self.locate_button = self.button(action_row, '方框定位', lambda *_: self.task_action('locate'))
        self.open_target_button = self.button(action_row, '打开此入口', lambda *_: self.task_action('open'))
        self.dismiss_button = self.button(action_row, '收起方框', lambda *_: self.command('task/dismiss', {}))
        action_row = self.row(self.task_card)
        self.completed_button = self.button(action_row, '我已完成，继续', lambda *_: self.task_action('progress', 'completed'))
        self.blocked_button = self.button(action_row, '这步有问题', lambda *_: self.task_action('progress', 'blocked'))
        panel.pack_start(self.task_card, False, False, 0)

        scroll = Gtk.ScrolledWindow()
        scroll.set_policy(Gtk.PolicyType.NEVER, Gtk.PolicyType.AUTOMATIC)
        scroll.set_min_content_height(58)
        scroll.set_max_content_height(100)
        scroll.set_propagate_natural_height(True)
        self.reply = Gtk.Label(label='我会结合你的目标，帮你找到下一步。需要我操作网页时，请点“操作网页”。')
        self.reply.set_line_wrap(True)
        self.reply.set_line_wrap_mode(Pango.WrapMode.WORD_CHAR)
        self.reply.set_max_width_chars(34)
        self.reply.set_xalign(0)
        self.reply.set_yalign(0)
        self.reply.set_selectable(True)
        self.reply.get_style_context().add_class('reply')
        scroll.add(self.reply)
        panel.pack_start(scroll, False, False, 0)

        self.question_box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=4)
        self.choice_buttons = []
        for index in range(3):
            button = self.button(self.question_box, '', lambda _b, i=index: self.answer_choice(i))
            self.choice_buttons.append(button)
        self.skip_question = self.button(self.question_box, '暂不回答', lambda *_: self.answer_choice(skip=True))
        panel.pack_start(self.question_box, False, False, 0)

        details = Gtk.Expander(label='依据与预期结果')
        self.details_text = Gtk.Label()
        self.details_text.set_line_wrap(True)
        self.details_text.set_max_width_chars(36)
        self.details_text.set_xalign(0)
        self.details_text.set_selectable(True)
        details.add(self.details_text)
        panel.pack_start(details, False, False, 0)
        self.approval = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=5)
        self.approval_label = self.label(self.approval, '', 'muted')
        confirm_row = self.row(self.approval)
        self.button(confirm_row, '允许这一步', lambda *_: self.decide(True))
        self.button(confirm_row, '取消任务', lambda *_: self.decide(False))
        panel.pack_start(self.approval, False, False, 0)

        self.entry = Gtk.Entry()
        self.entry.set_placeholder_text('说说你的目标，或接着问…')
        self.entry.set_max_length(600)
        self.entry.connect('activate', self.send)
        self.entry.connect('focus-in-event', lambda *_: self.command('compose', {'active': True}, quiet=True))
        self.entry.connect('focus-out-event', lambda *_: self.command('compose', {'active': False}, quiet=True))
        panel.pack_start(self.entry, False, False, 0)
        row = self.row(panel)
        self.help_button = self.button(row, '查看当前步骤', self.help)
        self.send_button = self.button(row, '发送', self.send)
        self.goal_button = self.button(row, '开始任务', self.start_task)
        self.auto_button = Gtk.CheckButton(label='自动')
        self.auto_button.set_active(True)
        self.auto_button.connect('toggled', self.automatic)
        self.row(advanced_box).pack_start(self.auto_button, False, False, 0)
        self.progress_button = self.button(self.row(advanced_box), '用户信息与历史', self.progress)
        row = self.row(advanced_box)
        self.vision_button = self.button(row, '视觉输入', lambda *_: self.command('vision/open', {}))
        self.pointer_button = self.button(row, '鼠标模式', lambda *_: self.command('vision/source', {'source': 'pointer'}))
        self.vision_stop_button = self.button(row, '停止视觉', lambda *_: self.command('vision/stop', {}))
        self.vision_source = self.label(advanced_box, '输入：鼠标模拟关注', 'muted')
        row = self.row(advanced_box)
        self.browser_button = self.button(row, '工作浏览器', self.open_browser)
        self.execute_button = self.button(row, '操作网页', self.delegate)
        self.stop_button = self.button(self.row(panel), '停止', lambda *_: self.command('execution/stop', {}))
        self.stop_button.get_style_context().add_class('stop')
        self.return_button = self.button(self.row(panel), '返回指导', self.return_to_guidance)
        panel.pack_start(advanced, False, False, 0)
        self.status = self.label(panel, '正在连接 Harness…', 'muted')
        # The existing atlas contains open/closed eyes side by side. Render one frame.
        atlas = GdkPixbuf.Pixbuf.new_from_file(str(ROOT / 'assets/idle-front.png'))
        frame_width, frame_height = atlas.get_width() // 2, atlas.get_height()
        width = int(frame_width * 210 / frame_height)
        self.frames = [atlas.new_subpixbuf(x * frame_width, 0, frame_width, frame_height).scale_simple(width, 210, GdkPixbuf.InterpType.BILINEAR) for x in range(2)]
        self.image = Gtk.Image.new_from_pixbuf(self.frames[0])
        image_box = Gtk.EventBox()
        self.avatar_box = image_box
        image_box.set_visible_window(False)
        image_box.add(self.image)
        image_box.connect('button-press-event', self.drag)
        outer.pack_start(image_box, False, False, 0)
        avatar_toggle = Gtk.CheckButton(label='显示大肥鱼')
        avatar_toggle.connect('toggled', lambda b: self.avatar_box.set_visible(b.get_active()))
        advanced_box.pack_start(avatar_toggle, False, False, 0)
        self.move(28, 85)
        self.show_all()
        self.avatar_box.hide()
        self.task_card.hide()
        self.approval.hide()
        self.return_button.hide()
        self.question_box.hide()
        GLib.timeout_add(650, self.poll)
        GLib.timeout_add(4200, self.blink)
        GLib.idle_add(self.ready)

    def ready(self):
        (RUNTIME / 'linux-character.pid').write_text(str(os.getpid()))
        print(json.dumps({'ready': True}), flush=True)
        self.poll()
        return False

    def blink(self):
        if self.closed:
            return False
        self.image.set_from_pixbuf(self.frames[1])
        GLib.timeout_add(130, lambda: self.image.set_from_pixbuf(self.frames[0]))
        return True

    @staticmethod
    def row(parent):
        box = Gtk.Box(orientation=Gtk.Orientation.HORIZONTAL, spacing=6)
        parent.pack_start(box, False, False, 0)
        return box

    @staticmethod
    def button(parent, text, callback):
        button = Gtk.Button(label=text)
        button.connect('clicked', callback)
        parent.pack_start(button, False, False, 0)
        return button

    @staticmethod
    def label(parent, text, style):
        label = Gtk.Label(label=text)
        label.set_xalign(0)
        label.set_line_wrap(True)
        label.set_line_wrap_mode(Pango.WrapMode.WORD_CHAR)
        label.set_max_width_chars(38)
        label.get_style_context().add_class(style)
        parent.pack_start(label, False, False, 0)
        return label

    def background(self, _widget, cr):
        cr.set_operator(cairo.OPERATOR_SOURCE)
        cr.set_source_rgba(0, 0, 0, 0)
        cr.paint()
        cr.set_operator(cairo.OPERATOR_OVER)
        return False

    def drag(self, _widget, event):
        if event.button == 1:
            self.begin_move_drag(event.button, int(event.x_root), int(event.y_root), event.time)
        return True

    def keypress(self, _widget, event):
        if event.keyval == Gdk.KEY_Escape or (event.keyval in (Gdk.KEY_s, Gdk.KEY_S) and event.state & Gdk.ModifierType.CONTROL_MASK and event.state & Gdk.ModifierType.MOD1_MASK):
            self.command('execution/stop', {})
            return True
        return False

    def command(self, path, body, done=None, quiet=False):
        def work():
            try:
                result = api(path, body)
                if done:
                    GLib.idle_add(done, result)
            except RuntimeError as error:
                if not quiet:
                    GLib.idle_add(self.show_error, str(error))
                if path == 'browser/overview':
                    GLib.idle_add(self.sent)
            finally:
                if path in ('guide', 'clarification') or path.startswith('task/'):
                    GLib.idle_add(self.sent)
        threading.Thread(target=work, daemon=True).start()
        return False

    def poll(self):
        if self.closed:
            return False
        if self.polling:
            return True
        self.polling = True
        def work():
            try:
                state = api('state')
                GLib.idle_add(self.update, state)
            except RuntimeError as error:
                GLib.idle_add(self.status.set_text, str(error))
            finally:
                self.polling = False
        threading.Thread(target=work, daemon=True).start()
        return True

    def show_error(self, text):
        self.local_error = text
        self.error_until = time.monotonic() + 8
        self.status.set_text(text)
        return False

    def update(self, state):
        if self.closed:
            return False
        self.state = state
        intention = state.get('intention') or {}
        selected = intention.get('selected', 'auto')
        if self.mode_combo.get_active_id() != selected:
            self.mode_combo.set_active_id(selected)
        self.mode_label.set_text(intention.get('modeLabel', '待明确'))
        guidance = state.get('guidance') or {}
        journey = state.get('userState') or {}
        question = journey.get('pending')
        self.question_id = question.get('id') if question else None
        self.question_box.set_visible(bool(question) and not self.show_execution and not state.get('paused'))
        for index, button in enumerate(self.choice_buttons):
            option = question['options'][index] if question and index < len(question.get('options', [])) else None
            button.set_visible(bool(option))
            if option:
                button.set_label(option['label'])
                button.set_tooltip_text(option['outcome'])
            button.set_sensitive(not self.sending)
        self.skip_question.set_sensitive(not self.sending)
        detail_lines = []
        if guidance.get('nextStep'):
            n = guidance['nextStep']
            detail_lines += ['下一步：' + n['instruction'], '预期看到：' + n['expectedObservation']]
        if guidance.get('clarification'):
            detail_lines += ['为什么问：' + guidance['clarification']['neededFor']]
        for ref in guidance.get('references', []):
            detail_lines += ['依据：' + ref['label'] + ('\n' + ref['url'] if ref.get('url') else '')]
        if guidance.get('missing'):
            detail_lines += ['保留空/默认：' + '、'.join(m['field'] for m in guidance['missing'])]
        self.details_text.set_text('\n'.join(detail_lines))
        execution = state.get('execution') or {}
        busy = bool(execution.get('busy'))
        if execution.get('id') and execution['id'] != self.execution_id:
            self.execution_id = execution['id']
            self.show_execution = True
        pending = execution.get('pending')
        self.pending_id = pending.get('id') if pending else None
        self.approval.set_visible(bool(pending))
        if pending:
            text = '确认：' + pending.get('label', '')
            if pending.get('value'):
                text += '\n填写：' + pending['value']
            self.approval_label.set_text(text[:280])
        if self.show_execution:
            self.details_text.set_text('填写测试：仅预览已知值；未知字段保持空或默认。不保存、不提交。')
            self.reply.set_text(execution.get('summary') or execution.get('note') or '正在准备操作…')
            self.source.set_text('任务：' + execution.get('task', '')[:110])
        else:
            self.reply.set_text(state.get('reply') or '告诉我现在想完成什么，或点“帮我看看”查看当前页面。')
            if state.get('reply') and state.get('replyHistorical'):
                self.source.set_text('刚才的回复 · ' + state.get('replyFor', ''))
            elif state.get('attention'):
                self.source.set_text('关注 · ' + state['attention']['region']['label'])
            else:
                self.source.set_text('打开工作浏览器后，鼠标停留可提供关注线索。')
        self.entry.set_placeholder_text('回答上面的问题，或说明其他情况…' if question or (self.show_execution and execution.get('phase') == 'needs_user') else '说说你的目标，或接着问…')
        self.return_button.set_visible(self.show_execution and not busy)
        self.help_button.set_sensitive(not busy and not self.sending)
        self.send_button.set_sensitive(not busy and not self.sending)
        self.goal_button.set_sensitive(not busy)
        self.progress_button.set_sensitive(not busy)
        self.vision_button.set_sensitive(not busy)
        vision = state.get('vision') or {}
        self.vision_source.set_text('输入：' + ('注视候选' if vision.get('activeSource') == 'gaze' else '鼠标模拟关注'))
        self.vision_source.set_tooltip_text(vision.get('note', ''))
        self.browser_button.set_sensitive(not busy)
        self.execute_button.set_sensitive(not busy)
        self.stop_button.set_sensitive(busy)
        self.pause_button.set_label('继续' if state.get('paused') else '暂停')
        if self.auto_button.get_active() != state.get('automatic', True):
            self.auto_button.set_active(state.get('automatic', True))
        note = execution.get('note', '') if busy else ('已暂停' if state.get('paused') else '正在思考…' if state.get('phase') == 'thinking' else state.get('error') or ('已连接 · DeepSeek' if (state.get('browser') or {}).get('connected') else '先打开工作浏览器'))
        self.status.set_text(self.local_error if time.monotonic() < self.error_until else note)
        task = state.get('taskFlow') or {}
        step = task.get('current') or {}
        self.task_card.set_visible(bool(task.get('active')))
        task_busy = bool(task.get('busy')) or busy or state.get('phase') == 'thinking'
        if task.get('active'):
            self.source.set_text('任务：' + task.get('goal', '')[:110])
            self.task_title.set_text('当前步骤' if step else '准备当前步骤')
            self.task_instruction.set_text(step.get('instruction') or task.get('note') or '正在读取页面…')
            materials = [m['label'] for m in step.get('materials', [])]
            missing = [m['field'] for m in step.get('missing', [])]
            extra = ('需准备：' + '、'.join(materials)) if materials else ''
            if missing:
                extra += ('\n' if extra else '') + '尚缺：' + '、'.join(missing)
            self.task_materials.set_text(extra)
            status_label = {'needs_review':'待核对', 'blocked':'这步有问题', 'completed':'用户确认完成'}.get(step.get('status'), '等待指导')
            self.task_progress_label.set_text(status_label + ' · 已记录 ' + str(len(task.get('completed', []))) + ' 项用户确认')
            for b in [self.locate_button, self.completed_button, self.blocked_button]:
                b.set_sensitive(bool(step) and not task_busy and not state.get('paused'))
            self.locate_button.set_sensitive(bool(step.get('targetId')) and not task_busy and not state.get('paused'))
            target = next((r for r in step.get('references', []) if r['id'] == step.get('targetId')), {})
            self.open_target_button.set_visible(target.get('kind') == 'link')
            self.open_target_button.set_sensitive(not task_busy and not state.get('paused'))
            self.help_button.set_sensitive(not task_busy and not self.sending)
            self.send_button.set_sensitive(not task_busy and not self.sending)
            self.goal_button.set_sensitive(not task_busy)
            if task.get('error'):
                self.status.set_text(task['error'])
        self.stop_button.set_sensitive(task_busy or bool(task.get('active')))
        return False

    def sent(self):
        self.sending = False
        return False

    def send(self, *_):
        text = self.entry.get_text().strip()
        if not text or self.sending:
            return
        execution = self.state.get('execution') or {}
        if self.show_execution and execution.get('phase') == 'needs_user':
            self.command('execution/resume', {'id': execution['id'], 'answer': text}, lambda _r: self.entry.set_text(''))
            return
        if self.question_id and not self.show_execution:
            self.sending = True
            self.command('clarification', {'id': self.question_id, 'answer': text}, lambda _r: self.entry.set_text(''))
            return
        self.show_execution = False
        self.sending = True
        if (self.state.get('taskFlow') or {}).get('active'):
            self.command('task/refresh', {'question': text}, lambda _r: self.entry.set_text(''))
            return
        def submit(_result=None):
            self.command('guide', {'question': text, 'followup': bool(self.state.get('canFollowUp')), 'currentPage': True}, lambda _result: self.entry.set_text(''))
            return False
        if not self.state.get('ready') and not self.state.get('canFollowUp'):
            self.command('browser/overview', {}, submit)
        else:
            submit()

    def help(self, *_):
        if self.sending:
            return
        if (self.state.get('taskFlow') or {}).get('active'):
            self.sending = True
            self.command('task/refresh', {'question': self.entry.get_text().strip()})
            return
        self.show_execution = False
        self.sending = True
        def submit(_result=None):
            self.command('guide', {'question': self.entry.get_text().strip(), 'pin': True})
            return False
        if self.state.get('ready'):
            submit()
        else:
            self.command('browser/overview', {}, submit)

    def answer_choice(self, index=None, skip=False):
        if not self.question_id or self.sending:
            return
        self.sending = True
        body = {'id': self.question_id, 'skip': skip}
        if index is not None:
            body['option'] = index
        self.command('clarification', body)

    def progress(self, *_):
        journey = self.state.get('userState') or {}
        self.command('compose', {'active': True}, quiet=True)
        dialog = Gtk.Dialog(title='当前任务与进度', transient_for=self, modal=True)
        dialog.get_style_context().add_class('task-dialog')
        dialog.add_button('清空本轮', 10)
        dialog.add_button('取消', Gtk.ResponseType.CANCEL)
        dialog.add_button('保存修改', Gtk.ResponseType.OK)
        dialog.set_default_size(490, 490)
        scroll = Gtk.ScrolledWindow()
        scroll.set_policy(Gtk.PolicyType.NEVER, Gtk.PolicyType.AUTOMATIC)
        box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=8)
        box.set_margin_start(12)
        box.set_margin_end(12)
        box.set_margin_top(10)
        box.set_margin_bottom(10)
        scroll.add(box)
        dialog.get_content_area().pack_start(scroll, True, True, 0)
        self.label(box, '当前目标：' + (self.state.get('goal') or '尚未设置；可用主窗口的“目标”修改'), 'reply')
        self.label(box, '你提供的信息（每行一项，可修改或删除；最多12项）', 'muted')
        notes = Gtk.TextView()
        notes.set_wrap_mode(Gtk.WrapMode.WORD_CHAR)
        notes.set_size_request(450, 100)
        notes.get_buffer().set_text('\n'.join(f['text'] for f in journey.get('facts', [])))
        box.pack_start(notes, False, False, 0)
        self.label(box, '页面进度：看过和听过解释，都不会自动算作理解。', 'muted')
        topic_controls = []
        for topic in journey.get('topics', []):
            row = self.row(box)
            label = Gtk.Label(label=topic['label'][:32])
            label.set_xalign(0)
            label.set_ellipsize(Pango.EllipsizeMode.END)
            label.set_max_width_chars(25)
            label.set_tooltip_text(topic['page'])
            row.pack_start(label, True, True, 0)
            combo = Gtk.ComboBoxText()
            for key, title in [('visited','看过'),('explained','已解释'),('understood','我已理解'),('unresolved','仍有问题')]:
                combo.append(key, title)
            combo.set_active_id(topic['status'])
            row.pack_end(combo, False, False, 0)
            topic_controls.append((topic['id'], combo))
        outstanding = [q for q in journey.get('questions', []) if q['status'] in ('pending', 'deferred')]
        if outstanding:
            self.label(box, '待解决：\n' + '\n'.join(q['question'] for q in outstanding[-3:]), 'muted')
        if journey.get('nextStep'):
            self.label(box, '建议的下一步：' + journey['nextStep']['instruction'] + '\n尚未验证完成。', 'muted')
        self.label(box, '信息仅保留在本轮；生成指导时会发送给已配置的 DeepSeek。保存修改后会重新准备指导，删除的信息不会从旧对话补回。', 'muted')
        dialog.show_all()
        response = dialog.run()
        buffer = notes.get_buffer()
        raw = buffer.get_text(buffer.get_start_iter(), buffer.get_end_iter(), True)
        topics = [{'id': key, 'status': combo.get_active_id()} for key, combo in topic_controls]
        dialog.destroy()
        self.command('compose', {'active': False}, quiet=True)
        if response == 10:
            self.command('progress', {'action': 'reset'})
        elif response == Gtk.ResponseType.OK:
            self.command('progress', {'action': 'update', 'revision': journey.get('revision', 0), 'facts': [line.strip() for line in raw.splitlines() if line.strip()], 'topics': topics})

    def prompt(self, title, initial='', placeholder=''):
        dialog = Gtk.Dialog(title=title, transient_for=self, modal=True)
        dialog.get_style_context().add_class('task-dialog')
        dialog.add_button('取消', Gtk.ResponseType.CANCEL)
        dialog.add_button('确定', Gtk.ResponseType.OK)
        entry = Gtk.Entry()
        entry.set_size_request(430, -1)
        entry.set_text(initial)
        entry.set_placeholder_text(placeholder)
        entry.set_activates_default(True)
        dialog.get_content_area().pack_start(entry, True, True, 12)
        dialog.set_default_response(Gtk.ResponseType.OK)
        dialog.show_all()
        result = dialog.run()
        text = entry.get_text().strip()
        dialog.destroy()
        return text if result == Gtk.ResponseType.OK else None

    def change_mode(self, combo):
        selected = combo.get_active_id()
        if selected and selected != (self.state.get('intention') or {}).get('selected', 'auto'):
            self.command('help-mode', {'mode': selected})

    def delegate(self, *_):
        dialog = Gtk.Dialog(title='网页填写测试 · 不保存、不提交', transient_for=self, modal=True)
        dialog.get_style_context().add_class('task-dialog')
        dialog.add_button('取消', Gtk.ResponseType.CANCEL)
        dialog.add_button('开始', Gtk.ResponseType.OK)
        box = dialog.get_content_area()
        self.label(box, '任务：说明要办什么；未知信息可留空。', 'muted')
        task_entry = Gtk.Entry()
        task_entry.set_size_request(460, -1)
        task_entry.set_text(self.state.get('goal', ''))
        box.pack_start(task_entry, False, False, 6)
        self.label(box, '已知字段（选填，每行 字段名=值）。不会覆盖已有值。', 'muted')
        facts_view = Gtk.TextView()
        facts_view.set_size_request(460, 100)
        box.pack_start(facts_view, True, True, 6)
        dialog.show_all()
        response = dialog.run()
        task = task_entry.get_text().strip()
        buffer = facts_view.get_buffer()
        raw = buffer.get_text(buffer.get_start_iter(), buffer.get_end_iter(), True)
        dialog.destroy()
        if response == Gtk.ResponseType.OK and task:
            facts = []
            for line in raw.splitlines():
                if not line.strip():
                    continue
                if '=' not in line:
                    self.show_error('已知字段请用 字段名=值，每行一项。')
                    return
                field, value = line.split('=', 1)
                facts.append({'field': field.strip(), 'value': value.strip()})
            self.show_execution = True
            self.command('execution/start', {'task': task, 'facts': facts})

    def task_action(self, action, status=None):
        step = (self.state.get('taskFlow') or {}).get('current') or {}
        body = {'stepId': step.get('id')}
        if status:
            body['status'] = status
        self.sending = True
        self.command('task/' + action, body)

    def start_task(self, *_):
        self.command('compose', {'active': True}, quiet=True)
        task = self.state.get('taskFlow') or {}
        dialog = Gtk.Dialog(title='开始任务', transient_for=self, modal=True)
        dialog.get_style_context().add_class('task-dialog')
        dialog.add_button('取消', Gtk.ResponseType.CANCEL)
        dialog.add_button('打开网站并指导', Gtk.ResponseType.OK)
        box = dialog.get_content_area()
        entries = []
        for label, initial in [
            ('需要完成什么（最多 200 字）', self.state.get('goal', '')),
            ('网站地址', (self.state.get('browser') or {}).get('url', '')),
            ('指南标题 / 版本（选填）', task.get('guideTitle', ''))]:
            self.label(box, label, 'muted')
            entry = Gtk.Entry()
            entry.set_size_request(480, -1)
            entry.set_text(initial)
            box.pack_start(entry, False, False, 5)
            entries.append(entry)
        self.label(box, '指南片段（选填，最多 3000 字；保留章节标题）', 'muted')
        scroll = Gtk.ScrolledWindow()
        scroll.set_size_request(480, 160)
        notes = Gtk.TextView()
        notes.set_wrap_mode(Gtk.WrapMode.WORD_CHAR)
        notes.get_buffer().set_text(task.get('guideText', ''))
        scroll.add(notes)
        box.pack_start(scroll, True, True, 5)
        self.label(box, '目标、指南片段和页面文字将交给已配置的模型。新任务在新标签页打开；填写和上传仍由你完成。', 'muted')
        dialog.show_all()
        response = dialog.run()
        values = [e.get_text().strip() for e in entries]
        buf = notes.get_buffer()
        text = buf.get_text(buf.get_start_iter(), buf.get_end_iter(), True)
        dialog.destroy()
        self.command('compose', {'active': False}, quiet=True)
        if response == Gtk.ResponseType.OK:
            self.show_execution = False
            self.sending = True
            self.command('task/start', {'goal': values[0], 'url': values[1],
                'guide': {'title': values[2], 'text': text}})

    def goal(self, *_):
        goal = self.prompt('当前目标（留空可清除）', self.state.get('goal', ''))
        if goal is not None:
            self.command('goal', {'goal': goal})

    def open_browser(self, *_):
        url = self.prompt('打开 SAGE 测试网页', (self.state.get('browser') or {}).get('url') or 'https://myportal.hkust-gz.edu.cn/', '网页地址')
        if url:
            self.status.set_text('正在打开测试网页…')
            self.command('browser/open', {'url': url, 'newTab': True})

    def automatic(self, button):
        if button.get_active() != self.state.get('automatic', True):
            self.command('automatic', {'enabled': button.get_active()})

    def pause(self, *_):
        self.command('pause', {'paused': not self.state.get('paused', False)})

    def decide(self, allow):
        if self.pending_id:
            self.command('execution/decision', {'id': self.pending_id, 'allow': allow})

    def return_to_guidance(self, *_):
        self.show_execution = False
        self.reply.set_text(self.state.get('reply') or '把鼠标停在关注区域，或告诉我现在想完成什么。')
        self.update(self.state)

    def capture(self):
        width, height = self.get_size()
        surface = cairo.ImageSurface(cairo.FORMAT_ARGB32, width, height)
        self.draw(cairo.Context(surface))
        surface.write_to_png(str(RUNTIME / 'linux-character.png'))
        return False

    def end(self, *_):
        self.closed = True
        self.command('desktop/close', {}, quiet=True)
        GLib.timeout_add(150, Gtk.main_quit)
        return True


window = Companion()
signal.signal(signal.SIGUSR1, lambda *_: GLib.idle_add(window.capture))
signal.signal(signal.SIGTERM, lambda *_: os._exit(0))
Gtk.main()
try:
    (RUNTIME / 'linux-character.pid').unlink(missing_ok=True)
finally:
    lock.close()
