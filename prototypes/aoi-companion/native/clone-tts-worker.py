#!/usr/bin/env python3
"""Render one short instruction from local Qwen3-TTS weights and an in-memory reference."""
import argparse
import base64
from contextlib import redirect_stdout
import io
import json
import os
from pathlib import Path
import struct
import subprocess
import sys
import wave


REFERENCE_RATE = 16000
MODEL_RATE = 24000
MAX_AUDIO_BYTES = REFERENCE_RATE * 2 * 30 + 44
MAX_BASE64_BYTES = 4 * ((MAX_AUDIO_BYTES + 2) // 3)
MAX_REQUEST_BYTES = MAX_BASE64_BYTES + 8192
MAX_TOKENS = 512


def read_request(stream):
    data = stream.read(MAX_REQUEST_BYTES + 1)
    if len(data) > MAX_REQUEST_BYTES:
        raise ValueError('Voice clone request is too large.')
    request = json.loads(data.decode('utf-8'))
    if not isinstance(request, dict):
        raise ValueError('Invalid voice clone request.')
    text = request.get('text')
    transcript = request.get('referenceText')
    encoded = request.get('referenceAudioBase64')
    if not isinstance(text, str) or not text.strip() or len(text) > 140:
        raise ValueError('Invalid utterance.')
    if not isinstance(transcript, str) or not transcript.strip() or len(transcript) > 1200:
        raise ValueError('Invalid reference transcript.')
    if not isinstance(encoded, str) or len(encoded) > MAX_BASE64_BYTES:
        raise ValueError('Invalid reference recording.')
    recording = base64.b64decode(encoded, validate=True)
    pcm_bytes = len(recording) - 44
    if not REFERENCE_RATE * 2 * 3 <= pcm_bytes <= MAX_AUDIO_BYTES - 44 or pcm_bytes % 2:
        raise ValueError('The reference recording must be 3–30 seconds.')
    header = struct.pack('<4sI8sIHHIIHH4sI', b'RIFF', pcm_bytes + 36, b'WAVEfmt ',
                         16, 1, 1, REFERENCE_RATE, REFERENCE_RATE * 2, 2, 16, b'data', pcm_bytes)
    if recording[:44] != header:
        raise ValueError('The reference must be mono PCM16 WAV at 16 kHz.')
    return ' '.join(text.splitlines()).strip(), recording[44:], transcript


def model_directory():
    path = Path(os.environ.get('SAGE_CLONE_MODEL', ''))
    if not path.is_absolute() or not (path / 'config.json').is_file():
        raise ValueError('Set SAGE_CLONE_MODEL to a local model directory.')
    return path


def synthesize(model_path, text, reference_pcm, transcript):
    os.environ['HF_HUB_OFFLINE'] = '1'
    os.environ['TRANSFORMERS_OFFLINE'] = '1'
    import numpy as np

    reference = np.frombuffer(reference_pcm, dtype='<i2').astype(np.float32) / 32768.0
    if sys.platform == 'darwin':
        import mlx.core as mx
        from mlx_audio.tts.utils import load_model
        from scipy.signal import resample_poly

        model = load_model(model_path)
        if not model.speech_tokenizer.has_encoder:
            raise ValueError('The model must include the Qwen3-TTS reference encoder.')
        audio = mx.array(resample_poly(reference, 3, 2))
        results = list(model.generate(text=text, lang_code='auto', ref_audio=audio,
                                      ref_text=transcript, max_tokens=MAX_TOKENS))
        if len(results) != 1:
            raise ValueError('Expected one synthesized utterance.')
        waveform = np.asarray(results[0].audio.astype(mx.float32))
        rate = results[0].sample_rate
    elif sys.platform == 'linux':
        import torch
        from qwen_tts import Qwen3TTSModel

        device = 'cuda:0' if torch.cuda.is_available() else 'cpu'
        dtype = torch.bfloat16 if device != 'cpu' and torch.cuda.is_bf16_supported() else torch.float32
        model = Qwen3TTSModel.from_pretrained(str(model_path), device_map=device,
                                             dtype=dtype, attn_implementation='sdpa',
                                             local_files_only=True)
        waveforms, rate = model.generate_voice_clone(text=text, language='Auto',
                                                     ref_audio=(reference, REFERENCE_RATE),
                                                     ref_text=transcript, max_new_tokens=MAX_TOKENS)
        if len(waveforms) != 1:
            raise ValueError('Expected one synthesized utterance.')
        waveform = np.asarray(waveforms[0])
    else:
        raise ValueError('Local voice cloning supports macOS and Linux.')

    if rate != MODEL_RATE or waveform.ndim != 1 or not waveform.size or not np.isfinite(waveform).all():
        raise ValueError('Invalid synthesized audio.')
    return np.rint(np.clip(waveform, -1, 1) * 32767).astype('<i2').tobytes()


def announce_playing():
    print(json.dumps({'phase': 'playing'}), flush=True)


def play(pcm):
    block_bytes = MODEL_RATE * 2 // 50
    if sys.platform == 'darwin':
        import sounddevice as sd

        with sd.RawOutputStream(samplerate=MODEL_RATE, channels=1, dtype='int16') as output:
            for start in range(0, len(pcm), block_bytes):
                output.write(pcm[start:start + block_bytes])
                if start == 0:
                    announce_playing()
        return

    with subprocess.Popen(['paplay', '--raw', '--format=s16le', '--rate=24000', '--channels=1',
                           '--latency-msec=30', '--client-name=SAGE', '--stream-name=SAGE short guidance'],
                          stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL) as player:
        for start in range(0, len(pcm), block_bytes):
            player.stdin.write(pcm[start:start + block_bytes])
            player.stdin.flush()
            if start == 0:
                announce_playing()
        player.stdin.close()
        if player.wait() != 0:
            raise RuntimeError('Playback failed.')


def write_wav(pcm, stream):
    with wave.open(stream, 'wb') as wav:
        wav.setparams((1, 2, MODEL_RATE, 0, 'NONE', 'not compressed'))
        wav.writeframes(pcm)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--wav-stdout', action='store_true', help='Emit WAV to stdout instead of playing.')
    args = parser.parse_args()
    text, reference, transcript = read_request(sys.stdin.buffer)
    with redirect_stdout(sys.stderr):
        pcm = synthesize(model_directory(), text, reference, transcript)
    if args.wav_stdout:
        output = io.BytesIO()
        write_wav(pcm, output)
        sys.stdout.buffer.write(output.getbuffer())
    else:
        play(pcm)


if __name__ == '__main__':
    main()
