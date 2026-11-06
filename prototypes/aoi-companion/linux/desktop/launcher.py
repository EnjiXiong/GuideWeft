#!/usr/bin/python3
"""Launch the packaged Ubuntu app using a private Harness profile."""
import fcntl
import json
import os
from pathlib import Path
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parent
DATA = Path(os.environ.get('XDG_DATA_HOME') or Path.home() / '.local/share') / 'sage-companion'
PROFILE = DATA / 'harness'
# The prepared research desktop already owns a Harness service and a signed-in profile.
# Reuse it when its locally installed shortcut supplies these paths.
EXISTING = len(sys.argv) >= 4 and sys.argv[1] == '--existing'
PLUGIN = Path(sys.argv[2]).resolve() if EXISTING else DATA / 'plugins' / json.loads((ROOT / 'plugin/package.json').read_text())['version']
LOG = DATA / 'harness-private.log'
DEBUG_URL = 'chrome://inspect/#remote-debugging'
CHROME_DIR = Path(os.environ.get('XDG_CONFIG_HOME') or Path.home() / '.config') / 'google-chrome'


def browser_program():
    return shutil.which('google-chrome') or shutil.which('google-chrome-stable')


def chrome_ready():
    try:
        marker = (CHROME_DIR / 'DevToolsActivePort').read_text().splitlines()
        if len(marker) < 2 or not re.fullmatch(r'/devtools/browser/[\w-]+', marker[1]):
            return False
        port = int(marker[0])
        if not 0 < port < 65536:
            return False
        with socket.create_connection(('127.0.0.1', port), timeout=0.3):
            return True
    except (OSError, ValueError):
        return False


def open_desktop(plugin):
    try:
        bridge = json.loads((plugin / '.runtime/bridge.json').read_text())
        if not re.fullmatch(r'http://127\.0\.0\.1:\d+', bridge['origin']):
            return False
        req = urllib.request.Request(bridge['origin'] + '/api/desktop', data=b'{}',
            headers={'Content-Type': 'application/json', 'X-Sage-Token': bridge['token']})
        # A bridge token must never go to a configured HTTP proxy.
        client = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        with client.open(req, timeout=15) as response:
            return bool(json.load(response).get('opened'))
    except urllib.error.HTTPError as exc:
        if exc.code in (409, 500, 503):
            raise RuntimeError('SAGE 服务正在运行，但桌面助手暂时无法打开。请解锁桌面并重试。') from exc
        return False
    except TimeoutError as exc:
        raise RuntimeError('SAGE 正在响应上一项操作。请稍后再打开。') from exc
    except (OSError, ValueError, KeyError):
        return False


def prepare(env):
    if not PLUGIN.exists():
        PLUGIN.parent.mkdir(exist_ok=True, parents=True)
        with tempfile.TemporaryDirectory(dir=PLUGIN.parent) as staging:
            copy = Path(staging) / 'plugin'
            shutil.copytree(ROOT / 'plugin', copy)
            (copy / 'node_modules').symlink_to(ROOT / 'harness/node_modules', target_is_directory=True)
            copy.rename(PLUGIN)
    config = DATA / 'chrome.json'
    config.write_text(json.dumps({'userDataDir': str(CHROME_DIR),
        'cli': str(ROOT / 'harness/node_modules/chrome-devtools-mcp/build/src/bin/chrome-devtools-mcp.js')}))
    env.update(PATH=str(ROOT / 'bin') + ':' + env['PATH'], DSH_HOME=str(PROFILE),
        DSH_TELEMETRY_MODE='DISABLED', SAGE_BROWSER_ATTACHED='1', SAGE_CHROME_CONFIG=str(config))
    dsh = str(ROOT / 'harness/node_modules/.bin/dsh')
    # Let Harness own its profile, version checks and Cordis module resolution.
    with (DATA / 'install-private.log').open('w') as log:
        result = subprocess.run([dsh, 'plugin', '--profile', 'web', 'add', 'link:' + str(PLUGIN),
            'link:' + str(ROOT / 'harness/node_modules/@deepseek-ai/dsh-browser-use')],
            cwd=DATA, env=env, stdout=log, stderr=subprocess.STDOUT)
    if result.returncode:
        raise RuntimeError('任务组件安装失败。请重新打开 SAGE 重试。')
    return dsh


def settings_url():
    # Harness prints its per-process login URL to a mode-0600 file.
    if LOG.exists():
        with LOG.open(errors='replace') as stream:
            for line in stream:
                match = re.fullmatch(r'dsh web: (http://127\.0\.0\.1:\d+/\?token=[A-Za-z0-9_%.~-]+)\s*', line)
                if match:
                    return match[1]
    raise RuntimeError('模型设置暂时不可用，请重新打开 SAGE。')


def launch():
    os.umask(0o077)
    if EXISTING:
        subprocess.run(['systemctl', '--user', 'start', 'sage-harness.service'], check=True)
        for _ in range(100):
            if open_desktop(PLUGIN):
                return
            time.sleep(0.4)
        raise RuntimeError('已启动 Harness，桌面窗口尚未就绪。请解锁桌面并重试。')
    DATA.mkdir(parents=True, exist_ok=True, mode=0o700)
    with (DATA / 'launch.lock').open('a') as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        if open_desktop(PLUGIN):
            return
        # A package update must not launch a second host over an active profile.
        for old in (DATA / 'plugins').glob('*/.runtime/bridge.json'):
            if old.parent.parent != PLUGIN and open_desktop(old.parent.parent):
                raise RuntimeError('旧版 SAGE 正在运行。请保存工作并注销桌面会话，重新登录后打开新版。')
        env = os.environ.copy()
        dsh = prepare(env)
        voice = ROOT / 'harness/node_modules/@deepseek-ai/dsh-experimental-voice-input-bundle/cordis.patch.yml'
        command = [dsh, 'web', '--patch', str(PLUGIN / 'linux/browser-attached.yml'),
                   '--patch', str(voice), '--host', '127.0.0.1', '--port', '0', '--no-open']
        with LOG.open('w') as log:
            child = subprocess.Popen(command, cwd=DATA, env=env, stdin=subprocess.DEVNULL,
                                     stdout=log, stderr=subprocess.STDOUT, start_new_session=True)
        try:
            for _ in range(180):
                if child.poll() is not None:
                    break
                if open_desktop(PLUGIN):
                    return
                time.sleep(0.4)
        except BaseException:
            child.terminate()
            raise
        if child.poll() is None:
            child.terminate()
        raise RuntimeError('SAGE 未能打开桌面窗口。请从已登录的 Ubuntu 桌面重试，并检查软件安装是否完整。')


def main():
    import gi
    gi.require_version('Gtk', '3.0')
    from gi.repository import Gio, GLib, Gtk

    panel = Gtk.Window(title='SAGE')
    panel.set_border_width(20)
    panel.set_default_size(440, -1)
    box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=10)
    panel.add(box)

    def label(content):
        item = Gtk.Label(label=content, xalign=0)
        item.set_line_wrap(True)
        box.pack_start(item, False, False, 0)
        return item

    def button(caption, action):
        item = Gtk.Button(label=caption)
        item.connect('clicked', action)
        box.pack_start(item, False, False, 0)
        return item

    def open_uri(url):
        Gio.AppInfo.launch_default_for_uri(url, None)

    def chrome_settings(_):
        program = browser_program()
        if program:
            subprocess.Popen([program, DEBUG_URL], start_new_session=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        else:
            open_uri('https://www.google.com/chrome/')

    program = browser_program()
    chrome_status = label('')
    def check_chrome(*_):
        if chrome_ready():
            chrome_status.set_text('检测到 Chrome 连接端口。请打开并登录任务网页，Chrome 询问是否允许连接时选择允许。')
        else:
            chrome_status.set_text('Chrome 连接端口未就绪。请打开 Chrome，在远程调试设置中启用连接，然后回到这里。')
        return False
    check_chrome()
    panel.connect('focus-in-event', check_chrome)
    button('打开 Chrome 连接设置' if program else '获取 Google Chrome', chrome_settings)
    label('首次使用请在 Harness 设置中配置自己的模型。使用语音时，选好麦克风，按住空格录音，松开后核对并发送。')
    model = button('打开模型设置', lambda _: start(True))
    label('在 SAGE 的“新任务”里选择“导入任务包”，核对网址和材料后点击“开始”。')
    run = button('启动 SAGE', lambda _: start(False))
    status = label('')
    active = False

    def finished(error, settings):
        nonlocal active
        active = False
        model.set_sensitive(True)
        run.set_sensitive(True)
        if error:
            status.set_text(error)
        elif settings:
            try:
                if EXISTING:
                    subprocess.Popen(['/usr/bin/python3', sys.argv[3]], start_new_session=True)
                else:
                    open_uri(settings_url())
                status.set_text('配置模型后，可回到 SAGE 导入任务。')
            except (RuntimeError, GLib.Error) as exc:
                status.set_text(str(exc))
        else:
            panel.destroy()
        return False

    def start(settings):
        nonlocal active
        if active:
            return
        active = True
        run.set_sensitive(False)
        model.set_sensitive(False)
        status.set_text('正在启动 SAGE…')
        def work():
            try:
                launch()
                error = None
            except (OSError, RuntimeError, subprocess.SubprocessError) as exc:
                error = str(exc)
            GLib.idle_add(finished, error, settings)
        threading.Thread(target=work).start()

    panel.connect('delete-event', lambda *_: active)
    panel.connect('destroy', Gtk.main_quit)
    panel.show_all()
    if (EXISTING or (PLUGIN / '.runtime/bridge.json').is_file()) and '--setup' not in sys.argv:
        GLib.idle_add(start, False)
    Gtk.main()


if __name__ == '__main__':
    main()
