"""Explicit microphone capture and revision-safe drafts, independent of GTK."""
from input_limits import QUESTION_MAX, utf16_length
import array
import io
import json
import re
import subprocess
import threading
import time
import wave

MAX_SECONDS = 30
SAMPLE_RATE = 16000


def encode_wave(pcm):
    if not pcm or len(pcm) % 2 or len(pcm) > MAX_SECONDS * SAMPLE_RATE * 2:
        raise ValueError('录音为空或超过 30 秒。')
    stream = io.BytesIO()
    with wave.open(stream, 'wb') as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(SAMPLE_RATE)
        wav.writeframes(pcm)
    return stream.getvalue()


def merge_transcript(original, text, maximum=QUESTION_MAX):
    combined = (original.rstrip() + (' ' if original.strip() else '') + text.strip())
    if utf16_length(combined) > maximum:
        raise ValueError('转写加上现有输入超过 %s 字，请先编辑；原文仍保留。' % maximum)
    return combined


def transcript_notice(text):
    """A review cue, not an assertion of confidence or automatic word repair."""
    mixed = bool(re.search(r'[A-Za-z]', text) and re.search(r'[\u4e00-\u9fff]', text))
    numbers = bool(re.search(r'\d', text))
    if mixed or numbers:
        terms = '英文术语和数字' if mixed and numbers else '英文术语' if mixed else '数字'
        return '请核对%s。' % terms
    return ''


class Recorder:
    """A click starts this object. Finish keeps audio; cancel always discards it."""
    def __init__(self, complete, progress=lambda *_: None, popen=subprocess.Popen, run=subprocess.run,
                 *, max_wall_seconds=MAX_SECONDS + 2):
        self.complete, self.progress, self.popen, self.run = complete, progress, popen, run
        self.lock = threading.Lock()
        self.process = None
        self.stopping = False
        self.cancelled = False
        self.timed_out = False
        self.max_wall_seconds = max_wall_seconds
        self.device_name = ''
        # These bound capture, not speech onset/end or gaze alignment.
        self.capture_timing = {}

    def start(self):
        threading.Thread(target=self._capture, daemon=True).start()

    def finish(self):
        with self.lock:
            self.stopping = True
            if self.process and self.process.poll() is None:
                self.process.terminate()
                process = self.process
                def force_stop():
                    if process.poll() is None:
                        process.kill()
                timer = threading.Timer(0.15, force_stop)
                timer.daemon = True
                timer.start()

    def cancel(self):
        with self.lock:
            self.cancelled = True
        self.finish()

    def _expire(self):
        with self.lock:
            if self.stopping:
                return
            self.timed_out = True
        self.finish()

    def _capture(self):
        pcm = bytearray()
        error = None
        watchdog = None
        try:
            source = self.run(['pactl', 'get-default-source'], capture_output=True, text=True,
                timeout=3, check=True).stdout.strip()
            if not source or source.endswith('.monitor'):
                raise ValueError('请在系统声音设置中选择麦克风输入。')
            with self.lock:
                if self.stopping:
                    return
            sources = json.loads(self.run(['pactl', '--format=json', 'list', 'sources'],
                capture_output=True, text=True, timeout=3, check=True).stdout)
            info = next((item for item in sources if item.get('name') == source), {})
            if not info:
                raise ValueError('当前麦克风已断开，请检查系统输入设备后重录。')
            if info.get('mute'):
                raise ValueError('麦克风已静音，请在系统声音设置中取消静音。')
            volumes = list(info.get('volume', {}).values())
            if volumes and all(item.get('value') == 0 for item in volumes):
                raise ValueError('麦克风输入音量为零，请在系统声音设置中调整。')
            self.device_name = ' '.join(str(info.get('description') or '当前麦克风').split())[:80]
            port = next((item for item in info.get('ports', []) if item.get('name') == info.get('active_port')), {})
            if port.get('availability') == 'not available':
                raise ValueError('未检测到连接的麦克风，请接入后再录音。')
            with self.lock:
                if self.stopping:
                    return
                self.process = self.popen(['parec', '--record', '--raw', '--format=s16le',
                    '--rate=16000', '--channels=1', '--latency-msec=30', '--device=' + source,
                    '--client-name=SAGE', '--stream-name=SAGE microphone'],
                    stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
                self.capture_timing['startedAtMs'] = round(time.time() * 1000)
            # A stalled device may never deliver enough samples to hit the audio
            # cap. Bound wall time too, and discard incomplete timed-out capture.
            watchdog = threading.Timer(self.max_wall_seconds, self._expire)
            watchdog.daemon = True
            watchdog.start()
            while len(pcm) < MAX_SECONDS * SAMPLE_RATE * 2:
                chunk = self.process.stdout.read(min(3200, MAX_SECONDS * SAMPLE_RATE * 2 - len(pcm)))
                if not chunk:
                    break
                self.capture_timing.setdefault('firstAudioAtMs', round(time.time() * 1000))
                pcm.extend(chunk)
                samples = array.array('h', chunk[:len(chunk) - len(chunk) % 2])
                level = min(1.0, max((abs(x) for x in samples), default=0) / 32768)
                self.progress(len(pcm) / (SAMPLE_RATE * 2), level)
            if not self.stopping and len(pcm) < MAX_SECONDS * SAMPLE_RATE * 2:
                raise ValueError('麦克风未提供音频，请检查系统输入设备。')
        except (OSError, ValueError, subprocess.SubprocessError) as exc:
            error = str(exc) if isinstance(exc, ValueError) else '无法打开麦克风，请检查系统输入设备。'
        finally:
            if watchdog:
                watchdog.cancel()
            if self.process:
                self.finish()
                try:
                    self.process.wait(timeout=0.3)
                except subprocess.TimeoutExpired:
                    self.process.kill()
                    self.process.wait()
                self.process.stdout.close()
                self.capture_timing['endedAtMs'] = round(time.time() * 1000)
            self.capture_timing['audioSeconds'] = len(pcm) / (SAMPLE_RATE * 2)
            if self.timed_out and not self.cancelled:
                error = '麦克风录音等待超时，请检查连接后重录。'
            data = None
            if not self.cancelled and not error:
                try:
                    data = encode_wave(pcm)
                except ValueError as exc:
                    error = str(exc)
            pcm.clear()
            self.complete(data, error, self.cancelled)
