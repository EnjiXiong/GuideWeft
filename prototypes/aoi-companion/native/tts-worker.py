#!/usr/bin/env python3
"""One short Edge TTS utterance; MP3/PCM are piped in memory and never saved."""
import asyncio
import json
import subprocess
import sys
import threading

import edge_tts


async def main():
    request = json.loads(sys.stdin.read(4096))
    text = request['text']
    if not isinstance(text, str) or not 1 <= len(text) <= 140:
        raise ValueError('Invalid utterance')
    voice = request.get('voice', 'auto')
    if voice == 'auto':
        voice = 'xiaoxiao' if any('\u4e00' <= c <= '\u9fff' for c in text) else 'jenny'
    voices = {'xiaoxiao': 'zh-CN-XiaoxiaoNeural', 'jenny': 'en-US-JennyNeural'}
    if voice not in voices:
        raise ValueError('Invalid voice')
    decoder = subprocess.Popen(['ffmpeg', '-nostdin', '-hide_banner', '-loglevel', 'error',
        '-f', 'mp3', '-probesize', '32', '-analyzeduration', '0', '-i', 'pipe:0',
        '-f', 's16le', '-ar', '24000', '-ac', '1', 'pipe:1'],
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    try:
        player = subprocess.Popen(['paplay', '--raw', '--format=s16le', '--rate=24000', '--channels=1',
            '--latency-msec=30', '--client-name=SAGE', '--stream-name=SAGE short guidance'],
            stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    except OSError:
        decoder.kill()
        decoder.wait()
        decoder.stdin.close()
        decoder.stdout.close()
        raise
    pump_errors = []
    def feed_player():
        first = True
        try:
            while True:
                # At most 20 ms of mono PCM per write. "playing" means PCM was
                # handed to playback, not merely that an MP3 network chunk arrived.
                pcm = decoder.stdout.read1(960)
                if not pcm:
                    break
                player.stdin.write(pcm)
                player.stdin.flush()
                if first:
                    print(json.dumps({'phase': 'playing'}), flush=True)
                    first = False
        except (OSError, ValueError) as error:
            pump_errors.append(error)
            if decoder.poll() is None:
                decoder.kill()
        finally:
            try:
                player.stdin.close()
            except OSError:
                pass
    pump = threading.Thread(target=feed_player, daemon=True)
    pump.start()
    try:
        # API credentials are not needed by edge-tts. Only the bounded utterance is sent.
        async for chunk in edge_tts.Communicate(text, voices[voice], rate='+8%', connect_timeout=8, receive_timeout=12).stream():
            if chunk['type'] == 'audio':
                decoder.stdin.write(chunk['data'])
                decoder.stdin.flush()
        decoder.stdin.close()
        decoder_code = decoder.wait(timeout=20)
        pump.join(timeout=20)
        if pump.is_alive() or pump_errors or decoder_code != 0 or player.wait(timeout=20) != 0:
            raise RuntimeError('Playback failed')
    finally:
        for child in [decoder, player]:
            if child.poll() is None:
                child.kill()
            child.wait()
        pump.join(timeout=1)
        if not decoder.stdin.closed:
            decoder.stdin.close()
        decoder.stdout.close()


if __name__ == '__main__':
    asyncio.run(main())
