#!/usr/bin/env python3
"""One short Edge TTS utterance; MP3/PCM are piped in memory and never saved."""
import asyncio
import json
import subprocess
import sys

import edge_tts


async def main():
    request = json.loads(sys.stdin.read(4096))
    text = request['text']
    if not isinstance(text, str) or not 1 <= len(text) <= 140:
        raise ValueError('Invalid utterance')
    decoder = subprocess.Popen(['ffmpeg', '-nostdin', '-hide_banner', '-loglevel', 'error',
        '-i', 'pipe:0', '-f', 's16le', '-ar', '24000', '-ac', '1', 'pipe:1'],
        stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL)
    player = subprocess.Popen(['paplay', '--raw', '--format=s16le', '--rate=24000', '--channels=1',
        '--latency-msec=30', '--client-name=SAGE', '--stream-name=SAGE short guidance'],
        stdin=decoder.stdout, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    decoder.stdout.close()
    try:
        # API credentials are not needed by edge-tts. Only the bounded utterance is sent.
        voice = 'zh-CN-XiaoxiaoNeural' if any('\u4e00' <= c <= '\u9fff' for c in text) else 'en-US-JennyNeural'
        first = True
        async for chunk in edge_tts.Communicate(text, voice, rate='+8%', connect_timeout=8, receive_timeout=12).stream():
            if chunk['type'] == 'audio':
                decoder.stdin.write(chunk['data'])
                decoder.stdin.flush()
                if first:
                    print(json.dumps({'phase': 'playing'}), flush=True)
                    first = False
        decoder.stdin.close()
        if decoder.wait(timeout=20) != 0 or player.wait(timeout=20) != 0:
            raise RuntimeError('Playback failed')
    finally:
        for child in [decoder, player]:
            if child.poll() is None:
                child.kill()
            child.wait()


if __name__ == '__main__':
    asyncio.run(main())
