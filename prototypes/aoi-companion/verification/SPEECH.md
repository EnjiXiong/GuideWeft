# SAGE 0.9.0 desktop speech verification

Historical record as of 1 November. See [0.13.0 hardware verification](SPEECH_HARDWARE.md) for the subsequent physical microphone, headphone and camera checks.

Date: 1 November 2026. This record accompanies the 0.9.0 source/documentation
release, following the [0.8.0 checkpoint](https://github.com/EnjiXiong/sage/commit/840e9127eebafad4efe10c96e140075198ffb8d7).
The release includes code and verification documentation; private runtime data
and model caches are excluded.

## Implemented path

- Official Harness **0.2.1-rc.3** Voice Input bundle, `speechController`, and local
  **SenseVoiceSmall INT8** provider. SAGE enables the existing bundle through
  `pluginManager.setBundleEnabled` and prepares assets through the official API.
  No duplicate recognizer, model credentials, or live profile edits are introduced.
- GTK click-to-record / click-to-finish, at most 30 seconds of 16 kHz mono PCM16.
  PulseAudio-compatible PipeWire capture starts only after the user's recording
  action. Monitor sources are rejected. Audio is held in memory and released.
- Final transcription enters the editable draft, without sending to the LLM.
  Concurrent text edits retain the transcript separately for explicit insertion.
  Cancellation and task changes invalidate late results; oversize drafts are not
  silently truncated. A dictated draft can prefill the next Start Task goal.
- **Read current step** speaks the first complete instruction sentence, at most
  140 characters. Overlong sentences remain text. **Automatic short playback
  (online)** is optional and off initially. Text remains visible.
- TTS uses community **edge-tts 7.3.1**, with Xiaoxiao for Chinese and Jenny for
  English. It is not an official DeepSeek TTS service. Only the selected short
  instruction is sent to Edge; microphone audio stays in the official local ASR
  path. MP3 and decoded PCM are piped in memory to FFmpeg and paplay.
- Recording, Stop, Pause, End, task replacement and stale-step detection cancel
  relevant speech work. TTS has no playback queue. Process-group cancellation
  terminates synthesis, decoding and playback; a bounded hard-kill fallback
  handles unresponsive processes. Esc / Ctrl+Alt+S work while SAGE has focus.

## Completed checks

1. **80 Node tests passed** on desktop Node 24.22.1, including official-service
   routing, preparation, cancellation before arrival/during inference, provider
   unload, stale step rejection, TTS interruption, route authentication and audio
   format/size bounds. The normal bridge body limit remains 16 KiB; only the
   authenticated transcription route accepts the bounded WAV payload.
2. **5 Python tests passed**: WAV header/duration, cancellation during device
   discovery, disconnected-microphone detection, monitor-source rejection, and draft preservation without truncation.
3. Actual GTK callbacks with synthetic text verified concurrent draft preservation,
   explicit insertion, current-draft insertion, dropped cancelled results, task
   change cancellation and no automatic submission. A SAGE-only screenshot was
   reviewed; camera and real microphone capture were not used.
4. Actual Edge synthesis produced a short Chinese test utterance in **1.167 s** in
   one run. Actual TTS interruption returned in **6 ms**, with the worker, decoder
   and player process group gone. These are single-run engineering measurements,
   not median/tail latency or human listening results.

5. The official asset check completed and SenseVoice reached **ready**. Actual
   synthetic Edge speech passed through a temporary virtual microphone and the
   production recorder to the installed official ASR. It returned exactly
   “请打开申请页面，填写课程名称。” for a **4.23 s** recording; provider inference
   took **0.084 s**, bridge round trip **0.114 s**, and synthesis **1.003 s** in
   this run. Capture peak amplitude was 0.556. No real microphone was used.
   Temporary sink/source modules were removed; audio defaults were unchanged.
6. Reinstalled final runtime bytes matched the source Host and native files. After
   restart, the same synthetic phrase was recognized from **4.20 s** of virtual
   capture: **0.075 s** provider inference, **1.236 s** round trip including worker
   wake-up, **0.990 s** synthesis. The check verified that task guidance remained
   unchanged and no submission occurred.
7. The installed task fixture completed goal/guide intake, ordinary-link opening,
   material guidance and field location with actual DeepSeek calls (4.63 s and
   5.778 s; zero schema repairs, zero form writes). Current-step playback then
   started through the installed speech route. Starting a recording interrupted
   it in **6 ms** of local bridge round trip; no TTS worker/decoder/player remained.
8. Exact configured-key scanning found zero matches in source/doc candidates.
   Package inspection initially caught Python bytecode under the broad scripts
   allowlist. Restricting it to source extensions removed that cache; the final
   package audit contained **104 files**, with no private or cache paths.

## Reproduce

Run the affected suite from `prototypes/aoi-companion`:

```sh
npm test
python3 test/speech_audio_test.py
python3 -m py_compile native/companion-linux.py native/speech_audio.py native/tts-worker.py
```

After enabling/preparing official voice input, run the private TTS Python:

```sh
/path/to/private/speech-venv/bin/python scripts/check-speech-installed.py \
  /path/to/installed/plugin/.runtime/bridge.json
```

The installed check creates a temporary virtual audio sink/source, synthesizes an
invented phrase, captures it through the production `parec` path and submits it to
the official installed recognizer. It does not open a real microphone or change
system audio defaults. Temporary audio modules are unloaded in `finally`.

The final native heartbeat confirmed successful periodic bridge observations and
live widget updates. GNOME ScreenSaver reported the desktop locked during the
last visual check, which paused compositor repaint and left on-screen captures at
an older frame. This was distinguished from a polling failure; no unlock was
attempted. Native error and UI heartbeat diagnostics are bounded/private runtime
files excluded from Git and packages.

## Limits

Human voice tests are intentionally deferred until a microphone is connected.

Physical microphone quality, audible speaker output, accents, mixed-language field
names, noise, long-session recovery and measured human task efficiency remain
unverified. The desktop exposes an analog input/output, but PipeWire reports the front and
rear microphone ports as unavailable. SAGE reports the missing microphone before
starting capture. Physical dictation needs a connected input device.
Automatic always-listening barge-in, streaming partial transcripts, voice cloning,
and utterance/gaze temporal alignment are outside this increment. Voice input is
currently wired to the native task draft; the older Windows character is not updated.

No API key, private bridge token, model/cache, captured speech, personal page text
or private runtime log belongs in this verification record or Git.

Primary references: [official Voice Input architecture](https://github.com/deepseek-ai/deepseek-harness/blob/22ddee3792402c3e70ec5f86a63c3e3e895a2f60/docs/subsystems/voice-input.md),
[SenseVoice provider](https://github.com/deepseek-ai/deepseek-harness/tree/22ddee3792402c3e70ec5f86a63c3e3e895a2f60/packages/experimental/speech-to-text-sensevoice),
[edge-tts](https://github.com/rany2/edge-tts). Implementation follows the inspected
installed Harness source rather than assuming current upstream API compatibility.
