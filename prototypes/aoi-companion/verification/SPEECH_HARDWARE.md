# SAGE 0.13.0 desktop speech verification

Date: 2 November 2026. This is a desktop engineering checkpoint, following the
[0.9.0 speech record](SPEECH.md) and [0.12.0 task-efficiency checks](EFFICIENCY.md).
The new behavior is specified in the [hardware decision](../../../docs/decisions/2026-11-02-speech-hardware.md).

## Environment and physical devices

Ubuntu desktop; official Harness 0.2.1-rc.3, Node 24.22.1, Python 3.12 / GTK 3.24,
local SenseVoiceSmall INT8, private edge-tts 7.3.1 environment and PipeWire's
PulseAudio-compatible interfaces. Source-linked installation uses the official
plugin manager. Model assets and credentials stay in the private Harness home.

| Device | Observed result |
|---|---|
| USB PC CAMERA microphone | Default physical input; a 3-second capture received 2.91 seconds of PCM, with no clipped samples. The user selected this microphone for dictation. |
| Analog headset microphone | Front/rear input ports reported unavailable. A connected headphone output does not establish an accessible headset input. |
| Headphone output | Unmuted, 62% configured volume. Test tone and spoken prompts played; the user confirmed clear speech and appropriate volume. |
| USB camera video | V4L2 opened and decoded three 640 × 480 YUYV frames at a negotiated 30 fps; capture ended after the access check. No images were saved. |

## Scripted human speech

One speaker read three invented prompts. Each used the production recorder, the
installed authenticated bridge and the official local recognizer. The first
attempt occurred before the speaker had located the prompts; it is retained as
unscored connectivity evidence, not treated as recognition failure or omitted as
a failed scored trial. The following repeat is the scripted engineering check.

| Condition | Reference | Observed recognition | Provider inference | Bridge round trip |
|---|---|---|---:|---:|
| Chinese | 请打开申请页面，告诉我还需要提交哪些材料。 | Exact reference | 0.110 s | 1.325 s |
| English | Please open the application form and check the required documents. | Exact reference | 0.118 s | 0.167 s |
| Mixed | 请检查 API key 和 project ID，先不要点击 Submit 按钮。 | Two terminology errors: `project ID` → `project IDD`; `Submit` → `subme`. The negative instruction and 按钮 were retained. | 0.123 s | 0.160 s |

The final reference incorporates the speaker's clarification of what was actually
said. “按钮” is not an error. Each recording contained about 12.3 seconds of audio;
recorder stop returned in about 3 ms. Bridge times include provider wake-up and
transport, but exclude recording and later human correction. No aggregate WER,
CER, population accuracy or efficiency estimate is justified by these three
utterances. Punctuation/normalization and repeatable scoring would need a frozen
evaluation protocol.

The checks left goal, reply, guidance, task flow and pause state unchanged and
made no new LLM requests. They establish the real capture/recognition path, not
user completion of the full task HUD flow. Audio was processed in memory and
discarded. Private per-run records are excluded from Git and packages.

## Installed wake-up and output checks

After the 0.13.0 Host build and idle owned-service reload, the installed synthetic
check began a recording identity before capture. It reported `prewarming: true`
and provider `ready` after capture. A 4.2-second invented Chinese utterance passed
through a temporary virtual input and was returned exactly: provider inference
0.081 s, bridge round trip 0.121 s, synthesis 1.017 s. The test verified no automatic
submission and unchanged task/model-call state. Temporary audio modules were
removed; default devices were preserved. This verifies overlap of wake-up with
capture, not a controlled human latency improvement over the earlier 1.325 s run.

The output check plays fixed synthetic prompts and reads only the current output
monitor. It refuses to start while another output stream exists, changes no
volume/default device, saves no audio and cleans up its own processes. Each row
below is one observation; network conditions were not controlled.

| Worker | Case | Start → first signal at output monitor | Stop → last observed signal | Stop → worker exit |
|---|---|---:|---:|---:|
| Before change | Chinese complete | 1,658.5 ms | — | — |
| Before change | English complete | 1,179.2 ms | — | — |
| Before change | Chinese interrupted | 1,460.8 ms | 13.9 ms | 7.6 ms |
| 0.13.0 | Chinese complete | 1,105.5 ms | — | — |
| 0.13.0 | English complete | 1,180.2 ms | — | — |
| 0.13.0 | Chinese interrupted | 1,063.1 ms | 13.1 ms | 7.6 ms |

These are software-monitor observations, not acoustic ear latency or a causal
speedup estimate. Monitor activity uses 20 ms blocks and an amplitude threshold;
sub-block timing and buffer effects limit precision. The old `playing` event
preceded first output activity by about 0.27 s; the new event follows handing PCM
to the player and still precedes monitor activity by about 0.18–0.20 s. Its changed
meaning prevents direct comparison of event timestamps as a speed improvement.
Interruption here is a test-owned process-group signal, not measured human
reaction time or a complete mouse-click-to-audible-stop measurement.

## Automated and native regression

- **104/104 Node tests passed** on desktop Node 24.22.1, including standby warm-up,
  no dummy inference, preparation failure, header-only WAV rejection and existing
  cancellation/task/draft guards. An initial run inherited production attached-
  browser environment variables and failed one browser mock lacking `createScope`;
  removing those two variables for the test process yielded the passing run.
- **24/24 Python tests passed**, including unavailable/muted/zero-volume devices,
  a stalled capture watchdog, transcript preservation and decoder cleanup when
  the playback executable is unavailable.
- **20 native GTK scenarios passed** with synthetic state and mocked commands.
  These exercise real widget callbacks but are not microphone or user studies.
- Host build and Python compilation passed. The installed official source link
  loaded the new Host; its standby preparation result was exercised above.
- The final package dry run contained **118 files**, with no runtime, private,
  cache or bridge-metadata paths. A scan of **334 source/document candidates**
  found no common API/GitHub key patterns or exact current bridge-token matches.
  Documentation links and `git diff --check` passed. This is a bounded candidate
  scan, not a claim about every possible secret format or unrelated files.

## Reproduce without collecting participant audio

From the companion directory on the configured desktop:

```sh
env -u SAGE_BROWSER_ATTACHED -u SAGE_CHROME_CONFIG npm test
python3 -m unittest discover -s test -p '*_test.py'
python3 -m py_compile native/companion-linux.py native/speech_audio.py native/tts-worker.py
npm run build:host
/path/to/private/speech-venv/bin/python scripts/check-speech-installed.py \
  /path/to/installed/plugin/.runtime/bridge.json
python3 scripts/check-speech-output.py \
  --tts-python /path/to/private/speech-venv/bin/python \
  --report /path/to/private/runtime/tts-check.json
```

The installed input check uses synthetic audio and a virtual source; the output
check briefly plays synthetic speech through the current output. Neither starts
the real microphone. Keep reports and runtime artifacts outside Git. Real speech
capture requires the user's explicit recording action.

## Real HUD acceptance and follow-up fix

The user confirmed interruption when clicking the microphone during playback,
editable recognized text and the mixed-term reminder. The initial report of no
interruption was corrected by the user: that click happened after playback ended.
This is functional user acceptance, not instrumented interruption latency.

The user also sent the dictated sentence. The actual model response explained
that the requested fields were absent from the invented resource form and supplied
a continuing step. The answer was hidden by the task-card presentation, so the
user saw inadequate feedback. This was recorded as an acceptance failure and
fixed: a distinct request response or insufficient-evidence explanation now stays
visible above an accompanying step. New native and presentation regressions cover
this case, duplicate suppression and pending-turn visibility. The playback label
was clarified to **朗读步骤**. The prior 18-scenario native check did not cover this
coexisting-answer/step case; the expanded suite does.

The browser's saved attachment address had also become stale after Chrome
restarted. The existing configuration helper refreshed it; the user allowed the
new connection. This was a browser setup issue, not an ASR error. The initial
timeout and subsequent successful fixture connection are retained in the private
engineering record. End the fixture task after checking it, so it does not supply
the context for the next real voice request.

After the native regression passed, the installed window was reopened with the
new source. Its accessibility tree confirmed the **朗读步骤** label. The draft
was checked and preserved across reload (empty at that point), and the fixture
task was reset. Final state: no active test goal, no recording/transcription/TTS
and no SAGE microphone stream. The answer-display fix has native regression and
installation verification; a second human acceptance of that display change has
not been claimed.

## Remaining scope

Broader repeated dictation, accents/noise, end-to-end UI latency,
long-session recovery, network failure behavior and balanced task-efficiency
comparisons remain open. Camera access does not establish held-out gaze accuracy,
calibration usability, emotion inference or utterance/gaze temporal alignment.
Always-listening interruption, streaming partial text and voice cloning remain
unimplemented. No raw speech/video or private task data is included in this record.
