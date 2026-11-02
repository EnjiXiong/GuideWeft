#!/usr/bin/env python3
"""Synthetic TTS -> virtual microphone -> official ASR. Never opens a real mic.

Run with the private TTS virtualenv Python and pass the installed private
bridge.json path. Module IDs are removed in finally; system defaults are unchanged.
"""
import asyncio
import base64
import json
from pathlib import Path
import subprocess
import sys
import threading
import time
import urllib.request
import uuid

import edge_tts

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'native'))
from speech_audio import Recorder


async def main():
    marker = Path(sys.argv[1])
    def api(route, data=None):
        bridge = json.loads(marker.read_text())
        request = urllib.request.Request(bridge['origin'] + '/api/' + route,
            data=None if data is None else json.dumps(data).encode(),
            headers={'X-Sage-Token': bridge['token'], 'Content-Type': 'application/json'})
        with urllib.request.urlopen(request, timeout=90) as response:
            return json.load(response)

    # Wait for the explicitly started official preparation, never record while downloading.
    deadline = time.monotonic() + 900
    last = None
    while True:
        preparation = api('state')['speech']['preparation']
        phase = preparation['phase']
        if phase in ('ready', 'standby'):
            break
        if phase in ('failed', 'disabled', 'cancelled', 'unprepared') or time.monotonic() > deadline:
            raise RuntimeError('Official voice is not ready: ' + phase)
        bucket = (phase, preparation.get('completedBytes', 0) // 20000000)
        if bucket != last:
            print(json.dumps({'preparation': phase, 'downloadedMB': round(preparation.get('completedBytes', 0) / 1e6)}), flush=True)
            last = bucket
        await asyncio.sleep(10)

    mp3 = bytearray()
    synthesis_start = time.monotonic()
    async for chunk in edge_tts.Communicate('请打开申请页面，填写课程名称。', 'zh-CN-XiaoxiaoNeural',
            connect_timeout=8, receive_timeout=12).stream():
        if chunk['type'] == 'audio':
            mp3.extend(chunk['data'])
    synthesis_seconds = time.monotonic() - synthesis_start
    pcm = subprocess.run(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-i', 'pipe:0',
        '-f', 's16le', '-ar', '16000', '-ac', '1', 'pipe:1'], input=mp3, capture_output=True, check=True).stdout
    modules = []
    name = 'sage_test_' + uuid.uuid4().hex[:8]
    source = name + '_input'
    recorder = None
    request_id = None
    def pactl(*args):
        return subprocess.run(['pactl', *args], capture_output=True, text=True, check=True, timeout=5).stdout.strip()
    try:
        modules.append(pactl('load-module', 'module-null-sink', 'sink_name=' + name))
        modules.append(pactl('load-module', 'module-remap-source', 'master=' + name + '.monitor', 'source_name=' + source))
        result = []
        finished = threading.Event()
        peaks = []
        def complete(*items):
            result.append(items)
            finished.set()
        # Only override device discovery, so capture exercises the production parec path.
        def discover(args, **kwargs):
            if args == ['pactl', 'get-default-source']:
                return subprocess.CompletedProcess(args, 0, stdout=source)
            return subprocess.run(args, **kwargs)
        before = api('state')
        if before['speech']['busy'] or before['speech']['recording'] or before['speech']['tts']['phase'] in ('playing', 'synthesizing'):
            raise RuntimeError('Use an idle speech session for this check')
        # Match the actual app: begin/prewarm before capture, not after finishing.
        request_id = 'synthetic-' + uuid.uuid4().hex
        begin = api('speech/begin', {'id': request_id})
        recorder = Recorder(complete, lambda seconds, level: peaks.append(level), run=discover)
        recorder.start()
        for _ in range(50):
            if recorder.process is not None:
                break
            await asyncio.sleep(.02)
        await asyncio.sleep(.2)
        subprocess.run(['paplay', '--raw', '--format=s16le', '--rate=16000', '--channels=1', '--device=' + name], input=pcm, check=True, timeout=20)
        await asyncio.sleep(.25)
        recorder.finish()
        if not finished.wait(2):
            raise RuntimeError('Capture did not settle')
        wav, error, cancelled = result[0]
        if error or cancelled or not wav or max(peaks, default=0) < .01:
            raise RuntimeError('Virtual microphone capture failed: ' + str(error))
        phase_after_capture = api('state')['speech']['preparation']['phase']
        start = time.monotonic()
        transcript = api('speech/transcribe', {'id': request_id, 'audioBase64': base64.b64encode(wav).decode('ascii')})
        after = api('state')
        if any(before.get(key) != after.get(key) for key in ['goal', 'reply', 'guidance', 'taskFlow', 'paused', 'usage']):
            raise RuntimeError('Transcription unexpectedly changed task guidance')
        print(json.dumps({'test': 'synthetic virtual microphone, no real recording',
            'noAutomaticSubmission': True,
            'prewarming': begin.get('prewarming', False), 'providerPhaseAfterCapture': phase_after_capture,
            'ttsSeconds': round(synthesis_seconds, 3), 'capturePeak': round(max(peaks), 3),
            'asrRoundTripSeconds': round(time.monotonic() - start, 3), **transcript}, ensure_ascii=False), flush=True)
        if not all(word in transcript['text'] for word in ['申请', '课程']):
            raise RuntimeError('Synthetic recognition lost expected task terms')
    finally:
        if recorder:
            recorder.cancel()
        if request_id:
            api('speech/stop', {'id': request_id})
        for module in reversed(modules):
            pactl('unload-module', module)


if __name__ == '__main__':
    asyncio.run(main())
