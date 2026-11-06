#!/usr/bin/env python3
"""Exercise the same GTK import, preview and Start buttons used on the desktop."""
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import sys
import tempfile
from zipfile import ZipFile

root = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(root / 'native'))
os.environ.update(SAGE_AOI_ROOT=str(root), SAGE_AOI_ORIGIN='http://127.0.0.1:1', SAGE_AOI_TOKEN='test')
from task_pack import load_task_pack
spec = importlib.util.spec_from_file_location('sage_pack_hud', root / 'native/companion-linux.py')
hud = importlib.util.module_from_spec(spec)
spec.loader.exec_module(hud)
Gtk, GLib = hud.Gtk, hud.GLib
calls = []


class Probe(hud.Companion):
    def command(self, path, body, done=None, quiet=False):
        calls.append((path, body))

    def allocated(self, *_):
        pass


def descendants(widget):
    yield widget
    if isinstance(widget, Gtk.Container):
        for child in widget.get_children():
            yield from descendants(child)


def exercise(path, accept):
    errors = []
    def choose():
        try:
            dlg = next(w for w in Gtk.Window.list_toplevels() if w.get_title() == '开始任务' and w.get_visible())
            picker_button = next(w for w in descendants(dlg) if isinstance(w, Gtk.Button) and w.get_label() == '导入任务包…')
            def select_file():
                picker = next(w for w in Gtk.Window.list_toplevels() if isinstance(w, Gtk.FileChooserDialog))
                picker.set_filename(str(path))
                GLib.timeout_add(240, lambda: picker.response(Gtk.ResponseType.OK))
                return False
            GLib.idle_add(select_file)
            picker_button.clicked()
            expected = load_task_pack(path)
            shown = [w.get_text() for w in descendants(dlg) if isinstance(w, Gtk.Label) and w.get_visible()]
            assert any(expected['speechPrompt'] in text and 'receipt.txt' in text for text in shown)
            assert not any(name == 'task/start' for name, _ in calls)
            dlg.response(Gtk.ResponseType.OK if accept else Gtk.ResponseType.CANCEL)
        except Exception as exc:
            errors.append(exc)
            dlg.response(Gtk.ResponseType.CANCEL)
        return False
    calls.clear()
    GLib.idle_add(choose)
    window.start_task()
    if errors:
        raise errors[0]
    starts = [body for name, body in calls if name == 'task/start']
    expected = load_task_pack(path)
    assert starts == ([{k: expected[k] for k in ('goal', 'url', 'guide')}] if accept else [])


with tempfile.TemporaryDirectory() as temp:
    folder = Path(temp)
    files = {'guide.txt': '打开练习页面。', 'facts.txt': '编号 X-02', 'receipt.txt': '虚构材料'}
    manifest = {'sageTask': {'version': 1, 'goal': '核对练习材料', 'speechPrompt': '请带我核对本次练习材料。',
        'url': 'https://example.org/', 'guide': {'title': '练习指南', 'path': 'guide.txt'}, 'facts': 'facts.txt',
        'materials': ['receipt.txt']}, 'sha256': {n: hashlib.sha256(t.encode()).hexdigest() for n, t in files.items()}}
    files['manifest.json'] = json.dumps(manifest, ensure_ascii=False)
    for n, content in files.items():
        (folder / n).write_text(content)
    packed = folder / 'exercise.zip'
    with ZipFile(packed, 'w') as archive:
        for n in files:
            archive.write(folder / n, 'exercise/' + n)
    expected = load_task_pack(folder / 'manifest.json')
    assert load_task_pack(packed) == expected
    assert all(part in expected['guide']['text'] for part in ['打开练习页面。', '编号 X-02', 'receipt.txt'])
    window = Probe(start_services=False, preferences=False)
    exercise(packed, False)
    exercise(folder / 'manifest.json', True)
    exercise(packed, True)
    window.destroy()
    (folder / 'guide.txt').write_text('changed')
    try:
        load_task_pack(folder / 'manifest.json')
        raise AssertionError('Modified file accepted')
    except ValueError:
        pass
    with ZipFile(packed, 'a') as archive:
        archive.writestr('../outside', 'invalid')
    try:
        load_task_pack(packed)
        raise AssertionError('Traversal accepted')
    except ValueError:
        pass
print('GTK import passed: ZIP, manifest, preview, cancel, confirmed context, checksum and path checks')
