"""Explicit microphone capture and revision-safe drafts, independent of GTK."""
import array
import io
import json
import subprocess
import threading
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


def merge_transcript(original, text, maximum=600):
    combined = (original.rstrip() + (' ' if original.strip() else '') + text.strip())
    if len(combined) > maximum:
        raise ValueError('转写加上现有输入超过 600 字，请先编辑。')
    return combined


class Recorder:
    """A click starts this object. Finish keeps audio; cancel always discards it."""
    def __init__(self, complete, progress=lambda *_: None, popen=subprocess.Popen, run=subprocess.run):
        self.complete, self.progress, self.popen, self.run = complete, progress, popen, run
        self.lock = threading.Lock()
        self.process = None
        self.stopping = False
        self.cancelled = False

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

    def _capture(self):
        pcm = bytearray()
        error = None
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
            while len(pcm) < MAX_SECONDS * SAMPLE_RATE * 2:
                chunk = self.process.stdout.read(min(3200, MAX_SECONDS * SAMPLE_RATE * 2 - len(pcm)))
                if not chunk:
                    break
                pcm.extend(chunk)
                samples = array.array('h', chunk[:len(chunk) - len(chunk) % 2])
                level = min(1.0, max((abs(x) for x in samples), default=0) / 32768)
                self.progress(len(pcm) / (SAMPLE_RATE * 2), level)
            if not self.stopping and len(pcm) < MAX_SECONDS * SAMPLE_RATE * 2:
                raise ValueError('麦克风未提供音频，请检查系统输入设备。')
        except (OSError, ValueError, subprocess.SubprocessError) as exc:
            error = str(exc) if isinstance(exc, ValueError) else '无法打开麦克风，请检查系统输入设备。'
        finally:
            if self.process:
                self.finish()
                try:
                    self.process.wait(timeout=0.3)
                except subprocess.TimeoutExpired:
                    self.process.kill()
                    self.process.wait()
                self.process.stdout.close()
            data = None
            if not self.cancelled and not error:
                try:
                    data = encode_wave(pcm)
                except ValueError as exc:
                    error = str(exc)
            pcm.clear()
            self.complete(data, error, self.cancelled)
