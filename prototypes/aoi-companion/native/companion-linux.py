#!/usr/bin/env python3
"""GTK character for SAGE's authenticated loopback bridge; no model credentials."""
import base64
import fcntl
import uuid
from speech_audio import Recorder, merge_transcript, transcript_notice
from hud_state import presentation, clamp_position, task_instruction, workflow_rows
from hold_to_talk import HoldToTalk
from task_shortcuts import ShortcutLatch
from task_pack import load_task_pack
from input_limits import validate_goal, validate_question
from urllib.parse import urlsplit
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


def api(path, body=None):
    data = None if body is None else json.dumps(body, ensure_ascii=False).encode('utf-8')
    request = urllib.request.Request(ORIGIN + '/api/' + path, data=data,
        headers={'X-Sage-Token': TOKEN, 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(request, timeout=100 if path.startswith(('task/', 'speech/')) or path in ('guide', 'clarification') else 15) as response:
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
    def __init__(self, *, start_services=True, preferences=True):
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
        self.connect('key-release-event', self.keyrelease)
        self.state = {}
        self.polling = False
        self.poll_count = 0
        self.show_execution = False
        self.execution_id = ''
        self.pending_id = None
        self.sending = False
        self.closed = False
        self.draft_dialog = None
        self.local_error = ''
        self.error_until = 0
        self.question_id = None
        self.voice_id = None
        self.recorder = None
        self.voice_phase = 'idle'
        self.entry_revision = 0
        self.voice_draft = None
        self.pending_transcript = ''
        self.last_spoken_step = None
        self.tts_id = None
        self.reference_request_id = None
        self.reference_clearing = False
        self.voice_notice = ''
        self.voice_notice_until = 0
        self.voice_finish_pending = False
        self.hold_voice_id = None
        self.hold_to_talk = HoldToTalk(GLib.timeout_add, GLib.source_remove,
            self.start_hold_recording, self.finish_hold_recording,
            lambda: self.stop_voice(quiet=True))
        self.task_keys = ShortcutLatch(GLib.timeout_add, GLib.source_remove)
        self.connect('focus-out-event', self.hold_focus_lost)
        self.connect('set-focus', self.hold_focus_changed)

        self.preferences = preferences
        self.expanded = False
        self._laid_out_size = None
        self.layout_timer = None
        self.notice_key = None
        self.last_step_id = None
        self.last_task_id = None
        self.unseen_step = False
        self._initial_position = self.load_position()
        self.set_accept_focus(True)
        self.set_focus_on_map(False)
        self.connect('configure-event', self.configured)
        self.connect('size-allocate', self.allocated)

        css = Gtk.CssProvider()
        css.load_from_data(b'''
        window { background-color: transparent; }
        .panel { background: #ffffff; border: 1px solid #d9dfdc; border-radius: 14px; padding: 12px; }
        label { color: #202522; font-family: "Noto Sans CJK SC", sans-serif; font-size: 13px; }
        .brand { font-family: sans-serif; font-size: 14px; font-weight: 700; letter-spacing: 2px; }
        .badge, .muted { color: #4c5650; font-size: 12px; }
        .eyebrow { color: #64776d; font-size: 11px; font-weight: 600; }
        .instruction { font-size: 17px; font-weight: 600; }
        .reply { font-size: 14px; }
        .materials { font-size: 13px; }
        .context { color: #454e48; font-size: 12px; }
        .status { color: #303a34; font-size: 12px; }
        button { background-image: none; background-color: #f5f6f5; color: #30463a; border: 1px solid transparent; border-radius: 9px; padding: 6px 10px; min-height: 22px; box-shadow: none; text-shadow: none; }
        button:hover { background-color: #e5ebe2; }
        button:focus { border-color: #5d8267; }
        button:disabled { color: #8c968c; background-color: #f0f2ee; }
        .primary { background-color: #2d5b45; color: #ffffff; padding: 9px 14px; font-weight: 600; }
        .primary:hover { background-color: #214c38; }
        .primary label { color: #ffffff; }
        .primary:disabled label { color: #8c968c; }
        .stop label { color: #9e3e39; }
        .quiet { background-color: transparent; color: #607365; }
        .mic { background-color: #edf2ef; min-width: 24px; }
        .stop { color: #9e3e39; background-color: #f9ede9; }
        .alert { color: #9e3e39; font-size: 12px; }
        entry { background-color: #ffffff; color: #202522; border: 1px solid #dce3d7; border-radius: 10px; min-height: 36px; padding: 2px 10px; box-shadow: none; }
        entry:focus { border-color: #66876a; }
        .task-dialog, .task-dialog box, .task-dialog viewport, .task-dialog scrolledwindow, popover, popover box { background-color: #ffffff; background-image: none; }
        .task-dialog textview, .task-dialog textview text { background-color: #ffffff; color: #202522; caret-color: #202522; }
        expander { color: #64776d; font-size: 11px; }
        progressbar trough { min-height: 3px; background: #e5eadd; border: none; }
        progressbar progress { min-height: 3px; background: #517b54; border: none; }
        separator { background-color: #e5e9e1; min-height: 1px; }
        ''')
        Gtk.StyleContext.add_provider_for_screen(self.get_screen(), css, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION)
        self.outer = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=0)
        self.outer.set_margin_top(4)
        self.outer.set_margin_bottom(4)
        self.outer.set_margin_start(4)
        self.outer.set_margin_end(4)
        self.add(self.outer)
        self.panel = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=10)
        self.panel.get_style_context().add_class('panel')
        self.outer.pack_start(self.panel, False, False, 0)
        header = self.row(self.panel)
        drag = Gtk.EventBox()
        drag.set_visible_window(False)
        self.title_focus = drag
        drag.set_can_focus(True)
        drag.get_accessible().set_name('SAGE 任务快捷键')
        drag.set_tooltip_text('Enter 完成并继续 · R 重新指引 · 按住 Space 说话；可拖动位置')
        brand_box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=0)
        brand = self.label(brand_box, 'SAGE', 'brand')
        brand.set_line_wrap(False)
        self.badge = self.label(brand_box, '', 'badge')
        self.badge.set_line_wrap(False)
        self.badge.set_ellipsize(Pango.EllipsizeMode.END)
        self.badge.set_max_width_chars(6)
        drag.add(brand_box)
        drag.connect('button-press-event', self.drag)
        header.pack_start(drag, True, True, 0)
        self.toggle_button = self.button(header, '展开', self.toggle_expanded)
        self.toggle_button.get_style_context().add_class('quiet')
        self.toggle_button.set_tooltip_text('展开当前步骤 / 收起为悬浮条 · Ctrl+M')
        self.mic_button = Gtk.Button.new_from_icon_name('audio-input-microphone-symbolic', Gtk.IconSize.BUTTON)
        self.mic_button.get_style_context().add_class('mic')
        self.mic_button.connect('clicked', self.microphone)
        self.mic_button.get_accessible().set_name('录音')
        header.pack_start(self.mic_button, False, False, 0)
        self.stop_button = self.button(header, '停止', self.stop_all)
        self.stop_button.get_style_context().add_class('stop')
        self.stop_button.set_tooltip_text('停止当前任务和语音 · Esc')
        self.more_button = Gtk.MenuButton(label='···')
        self.more_button.set_tooltip_text('更多操作与设置')
        self.more_button.get_accessible().set_name('更多操作与设置')
        self.more_button.get_style_context().add_class('quiet')
        header.pack_start(self.more_button, False, False, 0)
        for control in (self.toggle_button, self.mic_button, self.stop_button, self.more_button):
            control.set_valign(Gtk.Align.CENTER)
        self.alert = self.label(self.panel, '', 'alert')
        self.body = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=10)
        self.panel.pack_start(self.body, False, False, 0)
        self.content_scroll = Gtk.ScrolledWindow()
        self.content_scroll.set_policy(Gtk.PolicyType.NEVER, Gtk.PolicyType.AUTOMATIC)
        self.content_scroll.set_propagate_natural_height(True)
        self.content_scroll.set_min_content_height(32)
        self.content_scroll.set_max_content_height(390)
        content = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=12)
        self.content = content
        self.content_scroll.add(content)
        self.body.pack_start(self.content_scroll, False, False, 0)
        self.context_row = self.row(content)
        self.source = self.label(self.context_row, '', 'context')
        self.source.set_max_width_chars(20)
        self.source.set_line_wrap(False)
        self.source.set_ellipsize(Pango.EllipsizeMode.END)
        self.context_row.set_child_packing(self.source, True, True, 0, Gtk.PackType.START)
        self.read_button = self.button(self.context_row, '朗读步骤', self.toggle_read)
        self.read_button.get_style_context().add_class('quiet')
        self.page_label = self.label(content, '', 'context')
        self.page_label.set_line_wrap(False)
        self.page_label.set_ellipsize(Pango.EllipsizeMode.END)
        self.page_label.set_max_width_chars(30)
        self.task_card = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=8)
        self.task_instruction = self.label(self.task_card, '', 'instruction')
        self.task_instruction.set_max_width_chars(22)
        self.task_instruction.set_selectable(True)
        self.task_materials = self.label(self.task_card, '', 'materials')
        self.task_materials.set_max_width_chars(28)
        self.workflow_button = self.button(self.task_card, '查看任务进度', self.progress)
        self.workflow_button.get_style_context().add_class('quiet')
        content.pack_start(self.task_card, False, False, 0)
        self.reply_scroll = Gtk.ScrolledWindow()
        self.reply_scroll.set_policy(Gtk.PolicyType.NEVER, Gtk.PolicyType.AUTOMATIC)
        self.reply_scroll.set_min_content_height(32)
        self.reply_scroll.set_max_content_height(150)
        self.reply_scroll.set_propagate_natural_height(True)
        self.reply = Gtk.Label()
        self.reply.set_line_wrap(True)
        self.reply.set_line_wrap_mode(Pango.WrapMode.WORD_CHAR)
        self.reply.set_max_width_chars(28)
        self.reply.set_xalign(0)
        self.reply.set_yalign(0)
        self.reply.set_selectable(True)
        self.reply.get_style_context().add_class('reply')
        self.reply_scroll.add(self.reply)
        content.pack_start(self.reply_scroll, False, False, 0)
        content.reorder_child(self.reply_scroll, content.get_children().index(self.task_card))
        self.question_box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=5)
        self.choice_buttons = []
        for index in range(3):
            button = self.button(self.question_box, '', lambda _b, i=index: self.answer_choice(i))
            button.get_child().set_line_wrap(True)
            button.get_child().set_max_width_chars(26)
            self.choice_buttons.append(button)
        self.skip_question = self.button(self.question_box, '暂不回答', lambda *_: self.answer_choice(skip=True))
        self.skip_question.get_style_context().add_class('quiet')
        content.pack_start(self.question_box, False, False, 0)
        action_row = self.row(content)
        self.primary_button = self.button(action_row, '开始任务', self.primary)
        self.primary_button.get_style_context().add_class('primary')
        action_row.set_child_packing(self.primary_button, True, True, 0, Gtk.PackType.START)
        self.completed_button = self.button(action_row, '我已完成', self.complete_or_dismiss)
        self.completed_button.get_style_context().add_class('quiet')
        self.completed_button.set_tooltip_text('确认已完成并继续 · Enter')
        self.details = Gtk.Expander(label='依据')
        self.details_text = Gtk.Label()
        self.details_text.set_line_wrap(True)
        self.details_text.set_line_wrap_mode(Pango.WrapMode.WORD_CHAR)
        self.details_text.set_max_width_chars(28)
        self.details_text.set_xalign(0)
        self.details_text.set_selectable(True)
        self.details_text.get_style_context().add_class('muted')
        self.details.add(self.details_text)
        content.pack_start(self.details, False, False, 0)
        self.approval = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=6)
        self.approval_label = self.label(self.approval, '', 'reply')
        confirm_row = self.row(self.approval)
        self.button(confirm_row, '允许这一步', lambda *_: self.decide(True))
        self.button(confirm_row, '取消操作', lambda *_: self.decide(False))
        content.pack_start(self.approval, False, False, 0)
        self.return_button = self.button(content, '返回任务指导', self.return_to_guidance)
        composer = self.row(self.body)
        self.entry = Gtk.Entry()
        self.entry.set_placeholder_text('发消息…')
        self.entry.set_width_chars(16)
        self.entry.connect('activate', self.send)
        self.entry.connect('changed', self.draft_changed)
        self.entry.connect('focus-in-event', lambda *_: self.composer_focus(True))
        self.entry.connect('focus-out-event', lambda *_: self.composer_focus(False))
        composer.pack_start(self.entry, True, True, 0)
        self.send_button = self.button(composer, '发送', self.send)
        self.send_button.set_tooltip_text('发送文字；语音转写也在这里检查后发送')
        self.voice_label = self.label(self.body, '', 'muted')
        self.voice_level = Gtk.ProgressBar()
        self.body.pack_start(self.voice_level, False, False, 0)
        self.transcript_box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=4)
        self.transcript_label = self.label(self.transcript_box, '', 'reply')
        self.transcript_label.set_selectable(True)
        self.transcript_label.set_max_width_chars(28)
        transcript_row = self.row(self.transcript_box)
        self.button(transcript_row, '插入转写', self.insert_transcript)
        self.button(transcript_row, '丢弃', self.discard_transcript)
        self.body.pack_start(self.transcript_box, False, False, 0)
        self.status = self.label(self.body, '', 'status')

        self.more = Gtk.Popover.new(self.more_button)
        self.more_button.set_popover(self.more)
        menu_scroll = Gtk.ScrolledWindow()
        menu_scroll.set_policy(Gtk.PolicyType.NEVER, Gtk.PolicyType.AUTOMATIC)
        menu_scroll.set_propagate_natural_height(True)
        menu_scroll.set_max_content_height(430)
        menu_scroll.set_min_content_width(290)
        menu = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=6)
        menu.set_border_width(12)
        menu_scroll.add(menu)
        self.more.add(menu_scroll)
        self.help_button = self.menu_button(menu, '重新指引 · R', self.reguide)
        self.review_button = self.menu_button(menu, '检查遗漏', lambda *_: self.command('task/review', {}))
        self.goal_button = self.menu_button(menu, '新任务…', self.start_task)
        advanced = Gtk.Expander(label='设置与工具')
        advanced_box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=6)
        advanced.add(advanced_box)
        menu.pack_start(advanced, False, False, 0)
        self.progress_button = self.menu_button(advanced_box, '任务信息与进度…', self.progress)
        row = self.row(advanced_box)
        self.locate_button = self.menu_button(row, '定位', lambda *_: self.task_action('locate'))
        self.dismiss_button = self.menu_button(row, '收起方框', self.dismiss_current)
        self.blocked_button = self.menu_button(advanced_box, '这步有问题', lambda *_: self.task_action('progress', 'blocked'))
        self.heatmap_button = self.menu_button(advanced_box, '关注热图', lambda *_: self.command('task/heatmap', {}))
        self.voice_stop_button = self.menu_button(advanced_box, '仅停止语音', self.stop_voice)
        self.tts_auto = Gtk.CheckButton(label='自动短播报')
        self.tts_auto.connect('toggled', self.tts_toggled)
        advanced_box.pack_start(self.tts_auto, False, False, 0)
        voice_row = self.row(advanced_box)
        self.label(voice_row, '播报音色', 'muted')
        self.tts_voice = Gtk.ComboBoxText()
        for key, label in [('auto', '自动（按语言）'), ('xiaoxiao', '晓晓（在线）'),
                           ('jenny', 'Jenny（在线）'), ('own', '我的声音（本地）')]:
            self.tts_voice.append(key, label)
        self.tts_voice.set_active_id('auto')
        self.tts_voice.connect('changed', self.tts_voice_changed)
        voice_row.pack_start(self.tts_voice, False, False, 0)
        self.reference_enroll = Gtk.CheckButton(label='用下次录音设置我的声音')
        self.reference_enroll.set_tooltip_text('录制至少 3 秒。成功转写后，参考录音和文字仅保留在本次运行的内存中。')
        advanced_box.pack_start(self.reference_enroll, False, False, 0)
        self.reference_status = self.label(advanced_box, '', 'muted')
        self.reference_clear = self.menu_button(advanced_box, '删除声音参考', self.clear_voice_reference)
        self.menu_button(advanced_box, '准备本地语音', self.prepare_voice)
        self.mode_combo = Gtk.ComboBoxText()
        for key, label in [('auto','自动判断'),('overview','页面导览'),('concept','理解概念'),('compare','比较选择'),('steps','下一步'),('troubleshoot','排查问题'),('reference','查找依据')]:
            self.mode_combo.append(key, label)
        self.mode_combo.set_active_id('auto')
        self.mode_combo.connect('changed', self.change_mode)
        advanced_box.pack_start(self.mode_combo, False, False, 0)
        self.mode_label = self.label(advanced_box, '待明确', 'muted')
        self.auto_button = Gtk.CheckButton(label='自动提供指导')
        self.auto_button.set_active(True)
        self.auto_button.connect('toggled', self.automatic)
        advanced_box.pack_start(self.auto_button, False, False, 0)
        row = self.row(advanced_box)
        self.vision_button = self.menu_button(row, '关注辅助', lambda *_: self.command('vision/open', {}))
        self.pointer_button = self.menu_button(row, '鼠标模式', lambda *_: self.command('vision/source', {'source': 'pointer'}))
        self.vision_stop_button = self.menu_button(advanced_box, '停止视觉', lambda *_: self.command('vision/stop', {}))
        self.vision_source = self.label(advanced_box, '输入：鼠标模拟关注', 'muted')
        self.browser_button = self.menu_button(advanced_box, '工作浏览器…', self.open_browser)
        self.execute_button = self.menu_button(advanced_box, '网页填写测试…', self.delegate)
        self.menu_button(advanced_box, '重置悬浮条位置', self.reset_position)
        menu.pack_start(Gtk.Separator(), False, False, 4)
        footer = self.row(menu)
        self.pause_button = self.menu_button(footer, '暂停指导', self.pause)
        self.menu_button(footer, '结束 SAGE', self.end)
        atlas = GdkPixbuf.Pixbuf.new_from_file(str(ROOT / 'assets/idle-front.png'))
        frame_width, frame_height = atlas.get_width() // 2, atlas.get_height()
        width = int(frame_width * 180 / frame_height)
        self.frames = [atlas.new_subpixbuf(x * frame_width, 0, frame_width, frame_height).scale_simple(width, 180, GdkPixbuf.InterpType.BILINEAR) for x in range(2)]
        self.image = Gtk.Image.new_from_pixbuf(self.frames[0])
        self.avatar_box = Gtk.EventBox()
        self.avatar_box.set_visible_window(False)
        self.avatar_box.add(self.image)
        self.avatar_box.connect('button-press-event', self.drag)
        self.outer.pack_start(self.avatar_box, False, False, 0)
        avatar_toggle = Gtk.CheckButton(label='显示大肥鱼')
        avatar_toggle.connect('toggled', lambda b: self.avatar_box.set_visible(b.get_active()))
        advanced_box.pack_start(avatar_toggle, False, False, 0)
        menu_scroll.show_all()
        self.move(*self._initial_position)
        self.show_all()
        self.more.hide()
        self.avatar_box.hide()
        self.alert.hide()
        self.voice_level.hide()
        self.transcript_box.hide()
        self.update({})
        self.set_expanded(False)
        if start_services:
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

    def menu_button(self, parent, text, callback):
        def activate(button):
            self.more.popdown()
            callback(button)
        return self.button(parent, text, activate)

    def set_expanded(self, expanded):
        self.expanded = bool(expanded)
        self.body.set_visible(self.expanded)
        self.toggle_button.set_label('收起' if self.expanded else '展开')
        self.outer.set_size_request(368 if self.expanded else 312, -1)
        if self.expanded:
            self.unseen_step = False
        else:
            # Moving focus out of an invisible composer releases its compose lease.
            self.title_focus.grab_focus()
        self.resize(1, 1)
        self.render_controls()

    def toggle_expanded(self, *_):
        self.set_expanded(not self.expanded)

    def toggle_read(self, *_):
        tts = (self.state.get('speech') or {}).get('tts') or {}
        if self.tts_id or tts.get('phase') in ('playing', 'synthesizing'):
            self.stop_voice()
        else:
            self.read_step()

    def load_position(self):
        if self.preferences:
            try:
                value = json.loads((RUNTIME / 'native-ui-prefs.json').read_text())
                if all(type(value.get(k)) is int and abs(value[k]) < 100000 for k in ('x', 'y')):
                    return value['x'], value['y']
            except (OSError, ValueError, TypeError, AttributeError):
                pass
        return 28, 85

    def configured(self, *_):
        if self.preferences and not self.closed:
            if self.layout_timer:
                GLib.source_remove(self.layout_timer)
            self.layout_timer = GLib.timeout_add(350, self.save_position)
        return False

    def save_position(self):
        self.layout_timer = None
        if self.closed or not self.preferences:
            return False
        x, y = self.get_position()
        try:
            fd = os.open(RUNTIME / 'native-ui-prefs.json', os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            with os.fdopen(fd, 'w') as output:
                json.dump({'x': x, 'y': y}, output)
        except OSError:
            pass
        return False

    def allocated(self, _widget, allocation):
        size = (allocation.width, allocation.height)
        if self._laid_out_size != size:
            self._laid_out_size = size
            GLib.idle_add(self.keep_reachable)

    def keep_reachable(self):
        if self.closed or not self.get_window():
            return False
        monitor = self.get_display().get_monitor_at_window(self.get_window())
        if monitor:
            area = monitor.get_workarea()
            width, height = self.get_size()
            x, y = self.get_position()
            point = clamp_position(x, y, width, height, (area.x, area.y, area.width, area.height))
            if point != (x, y):
                self.move(*point)
            # Keep the composer available on small displays; the content scrolls.
            maximum = max(100, min(390, area.height - 260))
            if self.content_scroll.get_max_content_height() != maximum:
                if self.content_scroll.get_min_content_height() > maximum:
                    self.content_scroll.set_min_content_height(maximum)
                self.content_scroll.set_max_content_height(maximum)
        return False

    def reset_position(self, *_):
        monitor = self.get_display().get_primary_monitor() or self.get_display().get_monitor(0)
        area = monitor.get_workarea()
        self.move(area.x + 28, area.y + 60)
        self.keep_reachable()

    def background(self, _widget, cr):
        cr.set_operator(cairo.OPERATOR_SOURCE)
        cr.set_source_rgba(0, 0, 0, 0)
        cr.paint()
        cr.set_operator(cairo.OPERATOR_OVER)
        return False

    def drag(self, _widget, event):
        if event.button == 1:
            self.title_focus.grab_focus()
            self.begin_move_drag(event.button, int(event.x_root), int(event.y_root), event.time)
        return True

    @staticmethod
    def task_key(event):
        return 'next' if event.keyval in (Gdk.KEY_Return, Gdk.KEY_KP_Enter) else 'refresh' if event.keyval in (Gdk.KEY_r, Gdk.KEY_R) else None

    def task_key_focus_allowed(self, event):
        modifiers = (Gdk.ModifierType.SHIFT_MASK | Gdk.ModifierType.CONTROL_MASK
            | Gdk.ModifierType.MOD1_MASK | Gdk.ModifierType.SUPER_MASK
            | Gdk.ModifierType.META_MASK | Gdk.ModifierType.HYPER_MASK)
        # Buttons, entries, menus and dialogs retain their own keyboard semantics.
        # The title is a focusable, non-action surface reached by mouse or Tab.
        return not (self.closed or event.state & modifiers or self.more.get_visible()
            or self.get_focus() not in (None, self.title_focus)
            or any(w.get_visible() and w.get_modal() and w.get_transient_for() == self
                   for w in Gtk.Window.list_toplevels()))

    def shortcut(self, action):
        task = self.state.get('taskFlow') or {}
        step = task.get('current') or {}
        view = presentation(self.state, sending=self.sending, voice_phase=self.voice_phase,
                            execution_view=self.show_execution)
        if (not task.get('active') or not view['complete_enabled'] or self.show_execution
            or self.pending_id or self.question_id
            or (task.get('turn') or {}).get('phase') in ('interpreting', 'needs_clarification', 'error')
            or (action == 'next' and (not step.get('id') or task.get('stopped') or view['review']))):
            return False
        body = {'action': action, 'taskId': task.get('id'), 'revision': task.get('revision'),
                'stepId': step.get('id'), 'stopped': bool(task.get('stopped'))}
        self.sending = True
        self.render_controls()
        self.command('task/shortcut', body)
        return True

    def reguide(self, *_):
        if (self.state.get('taskFlow') or {}).get('active'):
            self.shortcut('refresh')
        else:
            self.help()

    def keypress(self, _widget, event):
        action = self.task_key(event)
        if action and self.task_key_focus_allowed(event):
            if self.task_keys.press(action):
                self.shortcut(action)
            return True
        if event.keyval == Gdk.KEY_space and self.space_recording_allowed(event):
            self.hold_to_talk.press()
            return True
        if event.keyval in (Gdk.KEY_m, Gdk.KEY_M) and event.state & Gdk.ModifierType.CONTROL_MASK:
            self.toggle_expanded()
            return True
        if event.keyval == Gdk.KEY_Escape or (event.keyval in (Gdk.KEY_s, Gdk.KEY_S) and event.state & Gdk.ModifierType.CONTROL_MASK and event.state & Gdk.ModifierType.MOD1_MASK):
            self.stop_all()
            return True
        return False

    def keyrelease(self, _widget, event):
        action = self.task_key(event)
        if action and self.task_keys.release(action):
            return True
        if event.keyval == Gdk.KEY_space:
            return self.hold_to_talk.release()
        return False

    def editing_text(self, widget=None):
        focus = self.get_focus() if widget is None else widget
        return isinstance(focus, (Gtk.Editable, Gtk.TextView))

    def space_recording_allowed(self, event=None):
        modifiers = (Gdk.ModifierType.SHIFT_MASK | Gdk.ModifierType.CONTROL_MASK
            | Gdk.ModifierType.MOD1_MASK | Gdk.ModifierType.SUPER_MASK
            | Gdk.ModifierType.META_MASK | Gdk.ModifierType.HYPER_MASK)
        return not (self.closed or self.editing_text() or self.more.get_visible()
            or (event is not None and event.state & modifiers))

    def hold_focus_lost(self, *_):
        self.task_keys.reset()
        self.hold_to_talk.cancel(reset_key=True)
        return False

    def hold_focus_changed(self, _window, widget):
        if self.editing_text(widget):
            self.hold_to_talk.cancel()

    def start_hold_recording(self):
        if not self.space_recording_allowed() or self.voice_phase != 'idle':
            return False
        self.microphone()
        if not self.space_recording_allowed():
            self.stop_voice(quiet=True)
            return False
        self.hold_voice_id = self.voice_id if self.voice_phase == 'starting' else None
        return bool(self.hold_voice_id)

    def finish_hold_recording(self):
        request_id, self.hold_voice_id = self.hold_voice_id, None
        if request_id and request_id == self.voice_id:
            self.finish_recording()

    def finish_recording(self):
        if self.voice_phase == 'starting':
            # A released key cannot open a microphone when begin returns late.
            self.voice_finish_pending = True
        elif self.voice_phase == 'recording':
            self.voice_phase = 'transcribing'
            self.mic_status('正在转写…')
            self.mic_button.set_sensitive(False)
            self.recorder.finish()
            self.render_controls()

    def command(self, path, body, done=None, quiet=False, failed=None):
        if path in ('task/start', 'task/refresh', 'task/shortcut', 'task/message', 'task/progress', 'task/open', 'goal',
                    'guide', 'clarification', 'execution/start', 'pause', 'desktop/close'):
            self.stop_voice(quiet=True)
        def work():
            try:
                result = api(path, body)
                if done:
                    GLib.idle_add(done, result)
            except RuntimeError as error:
                if failed:
                    GLib.idle_add(failed, str(error))
                elif not quiet:
                    GLib.idle_add(self.show_error, str(error))
                if path == 'browser/overview':
                    GLib.idle_add(self.sent)
            finally:
                if path in ('guide', 'clarification', 'execution/resume') or path.startswith('task/'):
                    GLib.idle_add(self.sent)
        threading.Thread(target=work, daemon=True).start()
        return False

    def poll(self):
        self.poll_count += 1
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
                GLib.idle_add(self.show_error, str(error))
            finally:
                self.polling = False
        threading.Thread(target=work, daemon=True).start()
        return True

    def show_error(self, text):
        self.local_error = text
        self.error_until = time.monotonic() + 8
        self.alert.set_text(text)
        self.alert.show()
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
        task = state.get('taskFlow') or {}
        step = task.get('current') or {}
        turn = task.get('turn') or {}
        turn_held = turn.get('phase') in ('interpreting', 'needs_clarification', 'error')
        review = (task.get('review') or {}).get('notice') if not turn_held and not task.get('stopped') else None
        guidance = state.get('guidance') or {}
        question = (state.get('userState') or {}).get('pending')
        self.question_id = question.get('id') if question else None
        execution = state.get('execution') or {}
        if execution.get('id') and execution['id'] != self.execution_id:
            self.execution_id = execution['id']
            self.show_execution = True
        pending = execution.get('pending')
        self.pending_id = pending.get('id') if pending else None
        notice_key = (self.question_id, self.pending_id, turn.get('question') if turn.get('phase') == 'needs_clarification' else None)
        if any(notice_key) and notice_key != self.notice_key:
            self.set_expanded(True)
        self.notice_key = notice_key
        if step.get('id') != self.last_step_id:
            self.last_step_id = step.get('id')
            self.unseen_step = bool(step) and not self.expanded
            self.details.set_expanded(False)
        self.question_box.set_visible(bool(question) and not turn_held and not self.show_execution and not state.get('paused'))
        for index, button in enumerate(self.choice_buttons):
            option = question['options'][index] if question and index < len(question.get('options', [])) else None
            button.set_visible(bool(option))
            if option:
                button.set_label(option['label'])
                button.set_tooltip_text(option.get('outcome', ''))
            button.set_sensitive(not self.sending and not task.get('busy') and not state.get('paused'))
        self.skip_question.set_sensitive(not self.sending and not state.get('paused'))
        detail_lines = []
        current = step if task.get('active') else (guidance.get('nextStep') or {})
        if current.get('expectedObservation'):
            detail_lines.append('完成后应看到：' + current['expectedObservation'])
        if guidance.get('clarification') and question:
            detail_lines.append('为什么问：' + guidance['clarification']['neededFor'])
        for ref in (step.get('references', []) if task.get('active') else guidance.get('references', [])):
            detail_lines.append('依据：' + ref['label'] + ('\n' + ref['url'] if ref.get('url') else ''))
            if ref.get('excerpt'):
                detail_lines.append(ref['excerpt'])
        if review:
            detail_lines = [i.get('text', '') for i in review.get('items', [])]
        self.details_text.set_text('\n\n'.join(detail_lines))
        self.details.set_visible(bool(detail_lines) and not turn_held and not self.show_execution)
        self.approval.set_visible(bool(pending))
        if pending:
            text = '确认：' + pending.get('label', '')
            if pending.get('value'):
                text += '\n填写：' + pending['value']
            self.approval_label.set_text(text[:280])
        if self.show_execution:
            self.reply.set_text(execution.get('summary') or execution.get('note') or '正在准备操作…')
            self.source.set_text('操作：' + execution.get('task', '')[:110])
        elif question and not turn_held:
            self.reply.set_text(((state.get('reply') or '') + '\n\n' if turn.get('action') == 'answer_only' and turn.get('phase') == 'resolved' else '') + (question.get('question') or '请补充下面的信息。'))
            self.source.set_text(task.get('goal', '')[:110])
        elif task.get('active'):
            self.reply.set_text(state.get('reply') or '')
            self.source.set_text(task.get('goal', '')[:110])
        else:
            self.reply.set_text(state.get('reply') or '')
            self.source.set_text('')
        self.source.set_tooltip_text(task.get('goal') or execution.get('task') or '')
        browser = state.get('browser') or {}
        try:
            domain = urlsplit(browser.get('url', '')).hostname or ''
        except ValueError:
            domain = ''
        page = browser.get('pageTitle') or browser.get('title') or domain
        connection = ('网页已连接' + (' · ' + page if page else '')) if browser.get('connected') else '网页未连接'
        loaded = '任务已载入' if task.get('active') else '任务未载入'
        self.page_label.set_text(loaded + ' · ' + connection)
        self.page_label.set_tooltip_text(browser.get('error') or domain or connection)
        self.page_label.set_visible(True)
        self.entry.set_placeholder_text('新目标…' if turn_held else '回答…' if question or (self.show_execution and execution.get('phase') == 'needs_user') else '发消息…')
        busy = bool(execution.get('busy') or task.get('busy') or state.get('phase') == 'thinking')
        self.return_button.set_visible(self.show_execution and not execution.get('busy'))
        for button in (self.help_button, self.goal_button, self.progress_button, self.vision_button, self.browser_button, self.execute_button):
            button.set_sensitive(not busy and not self.sending and self.voice_phase == 'idle')
        self.help_button.set_sensitive(not busy and not turn_held and not question and not pending and not self.show_execution and not self.sending and self.voice_phase == 'idle' and not state.get('paused'))
        self.review_button.set_sensitive(bool(task.get('active')) and not task.get('stopped') and not busy and not turn_held and not question and self.voice_phase == 'idle' and not state.get('paused'))
        self.locate_button.set_sensitive(bool(step.get('targetId')) and not task.get('stopped') and not busy and not state.get('paused'))
        self.blocked_button.set_sensitive(bool(step) and not task.get('stopped') and not busy and not state.get('paused'))
        self.dismiss_button.set_sensitive(bool(task.get('active')))
        self.heatmap_button.set_sensitive(self.review_button.get_sensitive())
        vision = state.get('vision') or {}
        self.vision_source.set_text('视觉：' + ('注视辅助复查' if (task.get('review') or {}).get('gazeAvailable') else '页面检查' if task.get('active') else '未启用注视'))
        self.vision_source.set_tooltip_text(vision.get('note', ''))
        self.pause_button.set_label('继续指导' if state.get('paused') else '暂停指导')
        if self.auto_button.get_active() != state.get('automatic', True):
            self.auto_button.set_active(state.get('automatic', True))
        note = turn.get('notice') if not busy and not turn_held else ''
        self.status.set_text(note or '')
        self.status.set_visible(bool(note))
        self.task_instruction.set_text(task_instruction(state, sending=self.sending))
        rows = workflow_rows(task)
        self.workflow_button.set_visible(bool(rows))
        self.workflow_button.set_sensitive(not busy and not self.sending)
        self.workflow_button.set_label('查看任务进度 · ' + str(len(rows)) + ' 项')
        materials = [m['label'] for m in step.get('materials', [])]
        missing = [m['field'] for m in step.get('missing', [])]
        extra = ('需要准备  ' + '、'.join(materials)) if materials else ''
        if missing:
            extra += ('\n' if extra else '') + '尚需补充  ' + '、'.join(missing)
        self.task_materials.set_text(extra)
        self.task_materials.set_visible(bool(extra) and not busy and not self.sending and not review and not turn_held and not task.get('stopped'))
        error = self.local_error if time.monotonic() < self.error_until else '' if review or busy or self.sending else task.get('error') or state.get('error') or ''
        self.alert.set_text(error)
        self.alert.set_visible(bool(error))
        self.update_voice(state)
        self.render_controls()
        return False

    def render_controls(self):
        view = presentation(self.state, sending=self.sending, voice_phase=self.voice_phase, execution_view=self.show_execution)
        self.primary_button.set_label(view['primary_label'])
        self.primary_button.set_visible(view['primary'] is not None)
        self.primary_button.set_sensitive(view['primary_enabled'])
        self.completed_button.set_visible(view['complete'])
        self.completed_button.set_sensitive(view['complete_enabled'])
        self.completed_button.set_label('暂不提醒' if view['review'] else '下一步')
        self.completed_button.set_tooltip_text('保留任务，关闭这次提醒' if view['review'] else '确认已完成并继续 · Enter')
        self.task_card.set_visible(view['task_card'])
        self.reply_scroll.set_visible(view['reply'])
        self.send_button.set_sensitive(view['send_enabled'] and bool(self.entry.get_text().strip()))
        self.stop_button.set_visible(view['stop'])
        self.stop_button.set_sensitive(True)
        badge = '有新步骤' if self.unseen_step and not self.expanded and not view['badge'] else view['badge']
        self.badge.set_tooltip_text(badge)
        if not self.expanded:
            badge = {'正在准备下一步': '准备中',
                     '有操作需要确认': '待确认', '有一个问题': '待回答',
                     '语音处理中': '转写中'}.get(badge, badge)
            if self.pending_transcript or (self.entry.get_text() and time.monotonic() < self.voice_notice_until):
                badge = '有语音草稿'
        self.badge.set_text(badge)
        self.badge.set_visible(bool(badge))
        self.body.set_visible(self.expanded)
        if self.expanded:
            height = self.content.get_preferred_height_for_width(340)[1]
            self.content_scroll.set_min_content_height(max(32, min(height, self.content_scroll.get_max_content_height())))

    def primary(self, *_):
        view = presentation(self.state, sending=self.sending, voice_phase=self.voice_phase, execution_view=self.show_execution)
        if not view['primary_enabled']:
            return
        action = view['primary']
        if action == 'start':
            self.start_task()
        elif action == 'resume':
            self.pause()
        elif action == 'refresh':
            self.help()
        elif action in ('open', 'locate'):
            self.task_action(action)
        elif action == 'review-locate':
            notice = ((self.state.get('taskFlow') or {}).get('review') or {}).get('notice') or {}
            self.command('task/review/locate', {'id': notice.get('id')})
        elif action == 'review-dismiss':
            self.dismiss_current()

    def dismiss_current(self, *_):
        notice = ((self.state.get('taskFlow') or {}).get('review') or {}).get('notice')
        self.command('task/review/dismiss', {'id': notice['id']}) if notice else self.command('task/dismiss', {})

    def complete_or_dismiss(self, *_):
        notice = ((self.state.get('taskFlow') or {}).get('review') or {}).get('notice')
        self.dismiss_current() if notice else self.task_action('progress', 'completed')

    def composer_focus(self, focused):
        self.command('compose', {'active': focused or self.voice_phase != 'idle'}, quiet=True)
        return False

    def draft_changed(self, *_):
        self.entry_revision += 1
        if hasattr(self, 'send_button'):
            self.render_controls()

    def voice_context(self):
        return (self.state.get('goal'), (self.state.get('taskFlow') or {}).get('id'),
                (self.state.get('browser') or {}).get('url'), self.question_id)

    def voice_message(self, text):
        self.voice_notice = text
        self.voice_notice_until = time.monotonic() + 8 if text else 0
        self.voice_label.set_text(text)
        self.voice_label.set_visible(bool(text))
        self.render_controls()
        return False

    def prepare_voice(self, *_):
        self.set_expanded(True)
        self.voice_message('正在准备本地语音…首次使用需要下载模型。')
        def done(result):
            if result.get('needsRestart'):
                self.voice_message('官方语音已启用，请重启 Harness 后准备模型。')
            return False
        self.command('speech/prepare', {}, done)

    def microphone(self, *_):
        if self.voice_phase == 'recording':
            self.finish_recording()
            return
        if self.voice_phase != 'idle':
            return
        if self.state.get('paused') or self.sending:
            return
        self.set_expanded(True)
        speech = self.state.get('speech') or {}
        if speech.get('preparation', {}).get('phase') not in ('ready', 'standby'):
            self.prepare_voice()
            return
        self.stop_voice(quiet=True)
        self.voice_notice_until = 0
        self.voice_label.set_text('')
        request_id = str(uuid.uuid4())
        self.voice_id = request_id
        body = {'id': request_id}
        tts = speech.get('tts') or {}
        if self.reference_enroll.get_active() and tts.get('cloneAvailable') and not self.reference_clearing:
            self.reference_enroll.set_active(False)
            self.reference_request_id = request_id
            body['useAsReference'] = True
        self.voice_phase = 'starting'
        self.voice_finish_pending = False
        self.mic_status('打开麦克风…')
        self.render_controls()
        self.voice_draft = (self.entry_revision, self.voice_context(), self.entry.get_text())
        self.mic_button.set_sensitive(False)
        self.send_button.set_sensitive(False)
        self.command('compose', {'active': True}, quiet=True)
        def begin():
            try:
                api('speech/begin', body)
                GLib.idle_add(start_capture)
            except RuntimeError as exc:
                GLib.idle_add(self.voice_failed, request_id, str(exc))
        def start_capture():
            if self.closed or self.voice_id != request_id:
                self.command('speech/stop', {'id': request_id}, quiet=True)
                return False
            if self.voice_finish_pending:
                self.stop_voice(quiet=True)
                return False
            self.voice_phase = 'recording'
            self.recorder = Recorder(
                lambda data, error, cancelled: GLib.idle_add(self.recorded, request_id, data, error, cancelled),
                lambda seconds, level: GLib.idle_add(self.recording_level, request_id, seconds, level))
            self.recorder.start()
            self.voice_level.show()
            self.mic_status('完成录音')
            self.mic_button.set_sensitive(True)
            self.render_controls()
            return False
        threading.Thread(target=begin, daemon=True).start()

    def recording_level(self, request_id, seconds, level):
        if self.voice_id == request_id and self.voice_phase == 'recording':
            self.voice_level.set_fraction(level)
            device = self.recorder.device_name if self.recorder else ''
            self.voice_label.set_text('%.1f / 30 s' % seconds)
            self.voice_label.set_tooltip_text(device or '麦克风')
            self.voice_label.show()
        return False

    def recorded(self, request_id, data, error, cancelled):
        if self.closed or self.voice_id != request_id:
            return False
        self.recorder = None
        self.voice_level.hide()
        if cancelled or error:
            self.voice_failed(request_id, error or '录音已取消。')
            return False
        self.voice_phase = 'transcribing'
        self.mic_status('正在转写…')
        self.render_controls()
        self.voice_label.set_text('')
        self.voice_label.hide()
        def work():
            try:
                result = api('speech/transcribe', {'id': request_id, 'audioBase64': base64.b64encode(data).decode('ascii')})
                GLib.idle_add(self.transcribed, request_id, result)
            except RuntimeError as exc:
                GLib.idle_add(self.voice_failed, request_id, str(exc))
        threading.Thread(target=work, daemon=True).start()
        return False

    def voice_failed(self, request_id, error):
        if self.voice_id == request_id:
            self.stop_voice(quiet=True)
            self.voice_message(error)
        return False

    def transcribed(self, request_id, result):
        if self.closed or self.voice_id != request_id:
            return False
        draft = self.voice_draft
        enrolled = self.reference_request_id == request_id
        self.reference_request_id = None
        self.voice_id = None
        self.voice_phase = 'idle'
        self.mic_status('录音')
        self.render_controls()
        self.command('compose', {'active': self.entry.has_focus()}, quiet=True)
        text = result.get('text', '').strip()
        reference_notice = ''
        if enrolled and 'referenceSaved' in result and not self.reference_clearing:
            reference_notice = ('声音参考已设定。' if result['referenceSaved'] else
                                '未保存新的声音参考，请至少录 3 秒并确保转写有文字。')
            if result['referenceSaved']:
                speech = self.state.get('speech') or {}
                self.state = {**self.state, 'speech': {
                    **speech, 'tts': {**(speech.get('tts') or {}), 'referenceReady': True}}}
        if not text:
            self.voice_message(reference_notice or '没有识别到语音，可以重录或直接输入。')
            return False
        self.pending_transcript = text
        if draft and draft[:2] == (self.entry_revision, self.voice_context()):
            try:
                self.entry.set_text(merge_transcript(draft[2], text))
                self.entry.set_position(-1)
                self.pending_transcript = ''
                self.voice_message(reference_notice + transcript_notice(text))
            except ValueError:
                pass
        if self.pending_transcript:
            self.transcript_label.set_text(text)
            self.transcript_box.show_all()
            self.voice_message(reference_notice + '转写保留在下方，尚未插入或发送。')
        return False

    def insert_transcript(self, *_):
        try:
            self.entry.set_text(merge_transcript(self.entry.get_text(), self.pending_transcript))
            self.entry.set_position(-1)
            self.discard_transcript()
        except ValueError as exc:
            self.voice_message(str(exc))

    def discard_transcript(self, *_):
        self.pending_transcript = ''
        self.transcript_label.set_text('')
        self.transcript_box.hide()

    def stop_voice(self, *_, quiet=False):
        self.hold_to_talk.cancel(notify=False)
        self.hold_voice_id = None
        self.voice_finish_pending = False
        ids = [self.voice_id, self.tts_id]
        self.voice_id = self.tts_id = None
        self.reference_request_id = None
        if self.recorder:
            self.recorder.cancel()
            self.recorder = None
        self.voice_phase = 'idle'
        self.voice_level.hide()
        self.mic_status('录音')
        self.mic_button.set_sensitive(True)
        for request_id in filter(None, ids):
            self.command('speech/stop', {'id': request_id}, quiet=True)
        if any(ids):
            self.command('compose', {'active': self.entry.has_focus()}, quiet=True)
        if not quiet:
            self.command('speech/stop', {}, quiet=True)
            self.voice_message('语音已停止。')
        self.render_controls()
        return False

    def stop_all(self, *_):
        if self.draft_dialog is not None:
            self.draft_dialog.destroy()
        self.stop_voice()
        self.command('execution/stop', {})

    def tts_toggled(self, button):
        if not button.get_active():
            self.stop_voice(quiet=True)
        else:
            self.last_spoken_step = None

    def tts_voice_changed(self, *_):
        tts = (self.state.get('speech') or {}).get('tts') or {}
        if self.voice_phase == 'idle' and (self.tts_id or tts.get('phase') in ('synthesizing', 'playing')):
            self.stop_voice(quiet=True)
        self.update_voice(self.state)

    def clear_voice_reference(self, *_):
        if self.reference_clearing:
            return
        self.reference_enroll.set_active(False)
        tts = (self.state.get('speech') or {}).get('tts') or {}
        if not tts.get('referenceReady') and not self.reference_request_id:
            self.voice_message('已取消下次录音的声音参考设置。')
            return
        self.reference_clearing = True
        if (self.reference_request_id and self.voice_phase == 'starting') or (
                self.tts_voice.get_active_id() == 'own' and (self.tts_id or tts.get('phase') in ('synthesizing', 'playing'))):
            self.stop_voice(quiet=True)
        self.update_voice(self.state)

        def cleared(result):
            self.reference_clearing = False
            self.reference_request_id = None
            if not self.closed:
                self.state = {**self.state, 'speech': result}
                self.update_voice(self.state)
                self.voice_message('声音参考已删除。')
            return False

        def failed(error):
            self.reference_clearing = False
            if not self.closed:
                self.update_voice(self.state)
                self.voice_message(error)
            return False

        self.command('speech/reference/clear', {}, cleared, failed=failed)

    def read_step(self, *_):
        task = self.state.get('taskFlow') or {}
        step = (task.get('review') or {}).get('notice') or task.get('current') or {}
        if not step.get('id') or self.voice_phase != 'idle':
            return
        self.stop_voice(quiet=True)
        self.tts_id = request_id = str(uuid.uuid4())
        self.last_spoken_step = step['id']
        self.voice_notice_until = 0
        def failed(error):
            if not self.closed and self.tts_id == request_id:
                self.tts_id = None
                self.voice_message(error)
            return False
        self.command('speech/speak', {'id': request_id, 'stepId': step['id'],
                                      'voice': self.tts_voice.get_active_id()}, failed=failed)
        self.render_controls()

    def mic_status(self, label):
        icon = 'emblem-ok-symbolic' if self.voice_phase == 'recording' else 'audio-input-microphone-symbolic'
        self.mic_button.set_image(Gtk.Image.new_from_icon_name(icon, Gtk.IconSize.BUTTON))
        self.mic_button.set_tooltip_text(label + (' · 按住 Space 说话' if label == '录音' else ''))
        self.mic_button.get_accessible().set_name(label)
        context = self.mic_button.get_style_context()
        if self.voice_phase == 'recording':
            context.add_class('stop')
        else:
            context.remove_class('stop')

    def update_voice(self, state):
        speech = state.get('speech') or {}
        preparation = speech.get('preparation') or {}
        tts = speech.get('tts') or {}
        if tts.get('phase') in ('idle', 'failed') and tts.get('requestId') == self.tts_id:
            self.tts_id = None
        phase = preparation.get('phase', 'disabled')
        if self.voice_id and self.voice_draft and self.voice_draft[1] != self.voice_context():
            self.stop_voice(quiet=True)
            self.voice_message('任务已变化，旧录音和转写已取消。')
        if state.get('paused') and self.voice_phase != 'idle':
            self.stop_voice(quiet=True)
        self.mic_button.set_sensitive(self.voice_phase in ('idle', 'recording') and not self.sending and not state.get('paused'))
        self.mic_status({'recording': '完成录音', 'transcribing': '正在转写…', 'starting': '打开麦克风…'}.get(self.voice_phase,
            '录音' if phase in ('ready', 'standby') else '准备语音'))
        self.voice_level.set_visible(self.voice_phase == 'recording')
        task = state.get('taskFlow') or {}
        notice = (task.get('review') or {}).get('notice')
        step = notice or task.get('current') or {}
        own_voice = self.tts_voice.get_active_id() == 'own'
        clone_available = bool(tts.get('cloneAvailable'))
        reference_ready = bool(tts.get('referenceReady'))
        self.reference_enroll.set_sensitive(clone_available and not self.reference_clearing and self.voice_phase == 'idle')
        self.reference_clear.set_sensitive(not self.reference_clearing and (
            reference_ready or bool(self.reference_request_id) or self.reference_enroll.get_active()))
        if self.reference_clearing:
            reference_status = '正在删除声音参考…'
        elif reference_ready:
            reference_status = '已设置声音参考。'
        elif clone_available:
            reference_status = '勾选后录制至少 3 秒。参考录音和转写仅保留在本次运行的内存中。'
        elif own_voice:
            reference_status = '请先配置本地声音生成组件，或选择在线音色。'
        else:
            reference_status = ''
        self.reference_status.set_text(reference_status)
        self.reference_status.set_visible(bool(reference_status))
        voice_ready = (clone_available and reference_ready and not self.reference_clearing
                       if own_voice else bool(tts.get('available')))
        can_read = (bool(step) and not self.show_execution and not (state.get('userState') or {}).get('pending')
                    and task.get('turn', {}).get('phase') not in ('interpreting', 'needs_clarification', 'error')
                    and not task.get('stopped') and not task.get('busy') and voice_ready and not state.get('paused')
                    and state.get('phase') != 'thinking' and self.voice_phase == 'idle')
        speaking = bool(self.tts_id) or tts.get('phase') in ('synthesizing', 'playing')
        self.read_button.set_sensitive(can_read or speaking)
        self.read_button.set_visible(can_read or speaking)
        self.source.set_visible(bool(self.source.get_text()))
        self.context_row.set_visible(bool(self.source.get_text()) or can_read or speaking)
        self.read_button.set_label('停止播报' if speaking else '朗读提醒' if notice else '朗读步骤')
        channel = '本地' if own_voice else '在线'
        self.read_button.set_tooltip_text('停止播报，继续当前任务' if speaking else
                                          channel + ('朗读当前提醒' if notice else '朗读任务卡中的当前步骤'))
        self.voice_stop_button.set_sensitive(self.voice_phase != 'idle' or bool(self.tts_id) or tts.get('phase') in ('synthesizing', 'playing'))
        if self.voice_phase != 'idle':
            self.send_button.set_sensitive(False)
        if self.voice_phase == 'idle':
            note = {'disabled':'', 'unprepared':'',
                'checking':'正在检查语音模型…', 'downloading':'正在下载本地语音模型…', 'loading':'正在加载本地语音…',
                'waking':'正在唤醒本地语音…', 'failed':'本地语音准备失败，点击“准备语音”重试。',
                'ready':'', 'standby':''}.get(phase, '本地语音准备中…')
            if note and preparation.get('totalBytes'):
                note += ' %.0f / %.0f MB' % (preparation.get('completedBytes', 0) / 1e6, preparation['totalBytes'] / 1e6)
            if tts.get('error'):
                note = tts['error']
            self.voice_label.set_text(self.voice_notice if time.monotonic() < self.voice_notice_until else note)
        self.voice_label.set_visible(bool(self.voice_label.get_text()) and (self.voice_phase != 'idle' or bool(tts.get('error')) or time.monotonic() < self.voice_notice_until or phase not in ('disabled', 'unprepared', 'ready', 'standby')))
        if can_read and self.tts_auto.get_active() and not self.entry.has_focus() and not state.get('composing') and step['id'] != self.last_spoken_step:
            self.read_step()

    def sent(self):
        self.sending = False
        self.render_controls()
        return False

    def send(self, *_):
        try:
            text = validate_question(self.entry.get_text())
        except ValueError as error:
            self.show_error(str(error))
            return
        if not text or not presentation(self.state, sending=self.sending, voice_phase=self.voice_phase, execution_view=self.show_execution)['send_enabled']:
            return
        submitted_revision = self.entry_revision
        def clear_submitted(_result):
            if self.entry_revision == submitted_revision:
                self.entry.set_text('')
            return False
        execution = self.state.get('execution') or {}
        if self.show_execution and execution.get('phase') == 'needs_user':
            self.sending = True
            self.command('execution/resume', {'id': execution['id'], 'answer': text}, clear_submitted)
            return
        task = self.state.get('taskFlow') or {}
        if task.get('active'):
            self.show_execution = False
            self.sending = True
            self.command('task/message', {'text': text, 'taskId': task.get('id'),
                'revision': task.get('revision'), 'questionId': self.question_id}, clear_submitted)
            return
        if self.question_id and not self.show_execution:
            self.sending = True
            self.command('clarification', {'id': self.question_id, 'answer': text}, clear_submitted)
            return
        self.show_execution = False
        self.sending = True
        def submit(_result=None):
            self.command('guide', {'question': text, 'followup': bool(self.state.get('canFollowUp')), 'currentPage': True}, clear_submitted)
            return False
        if not self.state.get('ready') and not self.state.get('canFollowUp'):
            self.command('browser/overview', {}, submit)
        else:
            submit()

    def help(self, *_):
        if self.sending:
            return
        try:
            question = validate_question(self.entry.get_text())
        except ValueError as error:
            self.show_error(str(error))
            return
        if (self.state.get('taskFlow') or {}).get('active'):
            if self.entry.get_text().strip():
                return self.send()
            self.sending = True
            self.command('task/refresh', {'question': question})
            return
        self.show_execution = False
        self.sending = True
        def submit(_result=None):
            self.command('guide', {'question': question, 'pin': True})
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
        rows = workflow_rows(self.state.get('taskFlow') or {})
        if rows:
            self.label(box, '本轮办理进度', 'reply')
            self.label(box, '\n'.join(rows), 'reply')
            self.label(box, '已填写只表示页面状态；内容准确性仍由你核对。仅预览项仍需实际完成。', 'muted')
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
        if (self.state.get('taskFlow') or {}).get('stopped') or self.question_id:
            return
        if not presentation(self.state, sending=self.sending, voice_phase=self.voice_phase)['complete_enabled']:
            return
        step = (self.state.get('taskFlow') or {}).get('current') or {}
        if not step.get('id'):
            return
        body = {'stepId': step['id']}
        if status:
            body['status'] = status
        self.sending = True
        self.render_controls()
        self.command('task/' + action, body)

    def bind_draft_dialog(self, dialog, path, build_body, before_send=None):
        """Keep widgets until success; a hidden pending dialog never blocks Stop."""
        self.draft_dialog = dialog
        pending = False
        alive = True
        error_label = self.label(dialog.get_content_area(), '', 'alert')
        error_label.set_no_show_all(True)

        def destroyed(*_):
            nonlocal alive
            alive = False
            if self.draft_dialog is dialog:
                self.draft_dialog = None
                self.command('compose', {'active': False}, quiet=True)

        def completed(_result):
            if alive:
                dialog.destroy()
            return False

        def failed(message):
            nonlocal pending
            pending = False
            if not alive or self.closed:
                return False
            error_label.set_text(message)
            dialog.show_all()
            error_label.show()
            dialog.present()
            self.command('compose', {'active': True}, quiet=True)
            return False

        def response(_dialog, response_id):
            nonlocal pending
            if response_id != Gtk.ResponseType.OK:
                dialog.destroy()
                return
            if pending:
                return
            try:
                body = build_body()
            except ValueError as error:
                error_label.set_text(str(error))
                error_label.show()
                return
            pending = True
            error_label.hide()
            dialog.hide()
            self.command('compose', {'active': False}, quiet=True)
            if before_send:
                before_send()
            self.command(path, body, completed, failed=failed)

        dialog.connect('destroy', destroyed)
        dialog.connect('response', response)
        dialog.show_all()

    def start_task(self, *_):
        if self.draft_dialog is not None:
            if self.draft_dialog.get_visible():
                self.draft_dialog.present()
            return
        self.command('compose', {'active': True}, quiet=True)
        task = self.state.get('taskFlow') or {}
        dialog = Gtk.Dialog(title='开始任务', transient_for=self, modal=True)
        dialog.get_style_context().add_class('task-dialog')
        dialog.add_button('取消', Gtk.ResponseType.CANCEL)
        open_task_button = dialog.add_button('开始', Gtk.ResponseType.OK)
        open_task_button.set_tooltip_text('目标、指南和当前页面将交给已配置的模型。')
        box = dialog.get_content_area()
        entries = []
        for label, initial in [
            ('任务目标（最多 1000 个字符）', self.entry.get_text().strip() or self.state.get('goal', '')),
            ('网站地址', (self.state.get('browser') or {}).get('url', '')),
            ('指南标题（可选）', task.get('guideTitle', ''))]:
            self.label(box, label, 'muted')
            entry = Gtk.Entry()
            entry.set_size_request(480, -1)
            entry.set_text(initial)
            box.pack_start(entry, False, False, 5)
            entries.append(entry)
        self.label(box, '指南（可选）', 'context')
        scroll = Gtk.ScrolledWindow()
        scroll.set_size_request(480, 160)
        notes = Gtk.TextView()
        notes.set_wrap_mode(Gtk.WrapMode.WORD_CHAR)
        notes.get_buffer().set_text(task.get('guideText', ''))
        scroll.add(notes)
        box.pack_start(scroll, True, True, 5)
        notes.set_tooltip_text('最多 3000 字，保留章节标题。')
        pack_summary = self.label(box, '', 'context')
        pack_summary.set_selectable(True)
        pack_summary.set_no_show_all(True)
        import_button = Gtk.Button(label='导入任务包…')
        box.pack_start(import_button, False, False, 4)

        def choose_pack(*_):
            picker = Gtk.FileChooserDialog(title='选择任务包 ZIP 或 manifest.json',
                transient_for=dialog, action=Gtk.FileChooserAction.OPEN)
            picker.add_buttons('取消', Gtk.ResponseType.CANCEL, '导入', Gtk.ResponseType.OK)
            allowed = Gtk.FileFilter()
            allowed.set_name('SAGE 任务包')
            allowed.add_pattern('*.[zZ][iI][pP]')
            allowed.add_pattern('manifest.json')
            picker.add_filter(allowed)
            selected = picker.get_filename() if picker.run() == Gtk.ResponseType.OK else None
            picker.destroy()
            if not selected:
                return
            try:
                pack = load_task_pack(selected)
            except ValueError as exc:
                pack_summary.set_text(str(exc))
                pack_summary.show()
                return
            for entry, value in zip(entries, [pack['goal'], pack['url'], pack['guide']['title']]):
                entry.set_text(value)
            notes.get_buffer().set_text(pack['guide']['text'])
            names = '、'.join(Path(n).name for n in pack['materials'])
            pack_summary.set_text(('材料 · ' + names + '\n' if names else '') + '可以说：“' + pack['speechPrompt'] + '”')
            pack_summary.show()

        import_button.connect('clicked', choose_pack)
        def build_body():
            goal = validate_goal(entries[0].get_text(), required=True)
            buf = notes.get_buffer()
            text = buf.get_text(buf.get_start_iter(), buf.get_end_iter(), True)
            return {'goal': goal, 'url': entries[1].get_text().strip(),
                'guide': {'title': entries[2].get_text().strip(), 'text': text}}
        def before_send():
            self.set_expanded(True)
            self.show_execution = False
            self.sending = True
            self.render_controls()
        self.bind_draft_dialog(dialog, 'task/start', build_body, before_send)

    def goal(self, *_):
        if self.draft_dialog is not None:
            if self.draft_dialog.get_visible():
                self.draft_dialog.present()
            return
        self.command('compose', {'active': True}, quiet=True)
        dialog = Gtk.Dialog(title='当前目标（留空可清除）', transient_for=self, modal=True)
        dialog.get_style_context().add_class('task-dialog')
        dialog.add_button('取消', Gtk.ResponseType.CANCEL)
        dialog.add_button('保存目标', Gtk.ResponseType.OK)
        self.label(dialog.get_content_area(), '最多 1000 个字符；表情可能计作 2 个。', 'muted')
        entry = Gtk.Entry()
        entry.set_size_request(480, -1)
        entry.set_text(self.state.get('goal', ''))
        entry.set_activates_default(True)
        dialog.get_content_area().pack_start(entry, True, True, 12)
        dialog.set_default_response(Gtk.ResponseType.OK)
        self.bind_draft_dialog(dialog, 'goal',
            lambda: {'goal': validate_goal(entry.get_text())})

    def open_browser(self, *_):
        url = self.prompt('连接任务网页', (self.state.get('browser') or {}).get('url') or 'https://myportal.hkust-gz.edu.cn/', '网页地址（优先使用已打开的页面）')
        if url:
            self.status.set_text('正在连接任务网页…')
            self.command('browser/open', {'url': url, 'newTab': True, 'reuseExisting': True})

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
        (RUNTIME / 'native-ui-private.json').write_text(json.dumps({
            'pid': os.getpid(), 'pollCount': self.poll_count, 'polling': self.polling,
            'closed': self.closed, 'stateLoaded': bool(self.state),
            'taskActive': bool((self.state.get('taskFlow') or {}).get('active')),
            'taskCardVisible': self.task_card.get_visible(), 'expanded': self.expanded,
            'stopVisible': self.stop_button.get_visible(), 'primaryAction': presentation(self.state)['primary']}))
        # Render just this window after GTK has processed pending layout and damage.
        self.present()
        self.queue_draw()
        def save():
            width, height = self.get_size()
            pixbuf = Gdk.pixbuf_get_from_window(self.get_window(), 0, 0, width, height)
            if pixbuf:
                pixbuf.savev(str(RUNTIME / 'linux-character.png'), 'png', [], [])
            return False
        GLib.timeout_add(160, save)
        return False

    def end(self, *_):
        self.task_keys.reset()
        self.stop_voice(quiet=True)
        self.closed = True
        if self.draft_dialog is not None:
            self.draft_dialog.destroy()
        self.command('desktop/close', {}, quiet=True)
        GLib.timeout_add(150, Gtk.main_quit)
        return True


def main():
    lock_path = Path(os.environ.get('XDG_RUNTIME_DIR', '/tmp')) / ('sage-character-%s.lock' % os.getuid())
    lock = open(lock_path, 'a')
    os.chmod(lock_path, 0o600)
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        print(json.dumps({'error': 'another_character_is_running'}), flush=True)
        raise SystemExit(73)
    window = Companion()
    signal.signal(signal.SIGUSR1, lambda *_: GLib.idle_add(window.capture))
    signal.signal(signal.SIGTERM, lambda *_: GLib.idle_add(window.end))
    Gtk.main()
    try:
        (RUNTIME / 'linux-character.pid').unlink(missing_ok=True)
    finally:
        lock.close()


if __name__ == '__main__':
    main()
