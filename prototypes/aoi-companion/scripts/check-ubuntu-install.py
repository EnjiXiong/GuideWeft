#!/usr/bin/env python3
"""Smoke-test the .deb payload on an Ubuntu GUI, without using a personal profile."""
import http.server
import importlib.util
import json
import os
from pathlib import Path
import signal
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request


class Fixture(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.end_headers()
        self.wfile.write(b'<title>SAGE fixture</title><main><button>Review</button></main>')

    def log_message(self, *_):
        pass


with tempfile.TemporaryDirectory(prefix='sage-ubuntu-check-') as scratch:
    trial = Path(scratch)
    install = trial / 'install'
    subprocess.run(['dpkg-deb', '-x', sys.argv[1], install], check=True)
    for name in ['HOME', 'XDG_CONFIG_HOME', 'XDG_RUNTIME_DIR', 'XDG_DATA_HOME', 'XDG_CACHE_HOME']:
        folder = trial / name
        folder.mkdir(mode=0o700)
        os.environ[name] = str(folder)
    for name in list(os.environ):
        if name.endswith('_API_KEY') or name.startswith('DSH_'):
            del os.environ[name]
    spec = importlib.util.spec_from_file_location('sage_launcher', install / 'opt/sage-companion/launcher.py')
    app = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(app)
    assert app.browser_program() and not app.chrome_ready()
    with http.server.ThreadingHTTPServer(('127.0.0.1', 0), Fixture) as server:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        url = f'http://127.0.0.1:{server.server_port}/request'
        # Chrome's CLI debugging port requires a non-default profile for this
        # disposable browser. The shipped launcher always uses the opt-in UI.
        chrome_env = dict(os.environ, XDG_CONFIG_HOME=str(trial / 'browser-test-config'))
        chrome = subprocess.Popen([app.browser_program(), '--headless', '--no-first-run', '--no-default-browser-check',
            '--disable-dev-shm-usage', '--remote-debugging-port=0', '--user-data-dir=' + str(app.CHROME_DIR), url],
            env=chrome_env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        bridge = None
        try:
            for _ in range(100):
                if app.chrome_ready():
                    break
                time.sleep(.1)
            assert app.chrome_ready(), 'Disposable Chrome did not start'
            app.launch()
            bridge_path = app.PLUGIN / '.runtime/bridge.json'
            bridge = json.loads(bridge_path.read_text())
            def call(name, body=None):
                data = None if body is None else json.dumps(body).encode()
                req = urllib.request.Request(bridge['origin'] + '/api/' + name, data=data,
                    headers={'Content-Type': 'application/json', 'X-Sage-Token': bridge['token']})
                with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(req, timeout=60) as response:
                    return json.load(response)
            state = call('state')
            assert not state['taskFlow']['active'] and not state['browser']['connected']
            assert app.settings_url() and app.open_desktop(app.PLUGIN)
            app.launch()
            assert json.loads(bridge_path.read_text())['pid'] == bridge['pid']
            call('browser/open', {'url': url, 'reuseExisting': True, 'newTab': True})
            connected = call('state')['browser']
            assert connected['connected'] and connected['url'] == url
            print('Packaged GTK, fresh profile, settings, launch reuse, and read-only Chrome fixture connection passed.')
        finally:
            if bridge:
                try:
                    call('desktop/close', {})
                finally:
                    os.kill(bridge['pid'], signal.SIGTERM)
            chrome.terminate()
            chrome.wait(timeout=10)
            server.shutdown()
