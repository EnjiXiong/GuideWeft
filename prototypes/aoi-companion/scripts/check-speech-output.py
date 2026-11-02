#!/usr/bin/env python3
"""Measure synthetic TTS on the current output monitor; never open a microphone.

Plays three short invented utterances through the existing default output. Refuses
to start over an existing audio stream, preserves volume/default devices, and
keeps no audio. Monitor timing is software evidence, not acoustic ear latency.
Run with system Python; --tts-python selects the private edge-tts environment.
"""
import argparse
import array
import json
import os
from pathlib import Path
import signal
import subprocess
import threading
import time

ROOT = Path(__file__).resolve().parents[1]


def measure(worker, python, sink, label, text, interrupt):
    monitor = subprocess.Popen(['parec', '--record', '--raw', '--format=s16le',
        '--rate=24000', '--channels=1', '--latency-msec=10', '--device=' + sink + '.monitor'],
        stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    activity, phases = [], []
    worker_process = None

    def listen():
        while True:
            raw = monitor.stdout.read(960)
            if not raw:
                break
            samples = array.array('h', raw)
            if max((abs(x) for x in samples), default=0) > 100:
                activity.append(time.monotonic())

    reader = threading.Thread(target=listen, daemon=True)
    reader.start()
    stop = None
    try:
        time.sleep(.3)
        started = time.monotonic()
        worker_process = subprocess.Popen([python, str(worker)], stdin=subprocess.PIPE,
            stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, start_new_session=True, text=True)
        worker_process.stdin.write(json.dumps({'text': text}))
        worker_process.stdin.close()

        def watch_phase():
            for line in worker_process.stdout:
                try:
                    if json.loads(line).get('phase') == 'playing':
                        phases.append(time.monotonic())
                except ValueError:
                    pass

        phase_reader = threading.Thread(target=watch_phase, daemon=True)
        phase_reader.start()
        deadline = time.monotonic() + 35
        while worker_process.poll() is None:
            if time.monotonic() > deadline:
                raise TimeoutError('TTS did not settle within the test budget')
            if interrupt and activity and time.monotonic() - activity[0] > .6:
                stop = time.monotonic()
                os.killpg(worker_process.pid, signal.SIGTERM)
                break
            time.sleep(.005)
        worker_process.wait(timeout=3)
        ended = time.monotonic()
        time.sleep(.35)
        phase_reader.join(timeout=1)
        return {
            'case': label,
            'passed': bool(activity and phases) and (worker_process.returncode == 0 if not interrupt else stop is not None),
            'exit': worker_process.returncode,
            'announcedPlayingMs': round((phases[0] - started) * 1000, 1) if phases else None,
            'firstSignalAtOutputMonitorMs': round((activity[0] - started) * 1000, 1) if activity else None,
            'totalMs': round((ended - started) * 1000, 1),
            'stopToLastObservedSignalMs': round(max(0, activity[-1] - stop) * 1000, 1) if stop and activity else None,
            'stopToWorkerExitMs': round((ended - stop) * 1000, 1) if stop else None,
            'scope': 'software output-monitor timing, not acoustic ear latency',
            'audioSaved': False,
        }
    finally:
        if worker_process:
            # The whole test-owned process group is cleaned even after a timeout.
            try:
                os.killpg(worker_process.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            worker_process.wait()
            worker_process.stdout.close()
        monitor.terminate()
        try:
            monitor.wait(timeout=1)
        except subprocess.TimeoutExpired:
            monitor.kill()
            monitor.wait()
        reader.join(timeout=1)
        monitor.stdout.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--tts-python', required=True)
    parser.add_argument('--worker', type=Path, default=ROOT / 'native/tts-worker.py')
    parser.add_argument('--report', type=Path, required=True)
    args = parser.parse_args()
    streams = json.loads(subprocess.check_output(['pactl', '--format=json', 'list', 'sink-inputs'], text=True))
    if streams:
        raise RuntimeError('Another audio stream is active; this check requires an idle output')
    sink = subprocess.check_output(['pactl', 'get-default-sink'], text=True).strip()
    cases = [
        ('zh-complete', '请先检查申请材料，再填写课程名称。', False),
        ('en-complete', 'Check the required documents before filling in the course name.', False),
        ('zh-stop', '请先检查申请材料，再填写课程名称，确认日期和项目编号，最后检查当前页面。', True),
    ]
    results = []
    for label, text, interrupt in cases:
        result = measure(args.worker, args.tts_python, sink, label, text, interrupt)
        results.append(result)
        print(json.dumps(result), flush=True)
        # Retain every completed attempt if a subsequent check fails.
        args.report.parent.mkdir(parents=True, exist_ok=True)
        args.report.write_text(json.dumps(results, indent=2) + '\n')
        time.sleep(.3)
    if not all(row['passed'] for row in results):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
