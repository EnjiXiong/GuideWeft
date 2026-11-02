# SAGE 0.14.0 — minimal UI and Space recording

This increment follows [0.13.0 hardware checks](SPEECH_HARDWARE.md). It changes
native presentation and recording initiation; the official ASR, TTS adapter,
protocol, model prompts and browser-operation scope are unchanged. Read the
[interaction decision](../../../docs/decisions/minimal-ui-hold-speech.md).

## Implemented behavior

The idle card no longer displays ready slogans, a welcome paragraph, recording
instructions or an instructional footer. The current task/page, actual replies,
materials and error/working states remain available. The ordinary successful
transcript appears in the input field without a redundant banner. Technical-term
and number review cues remain short. Input-device details and the Space shortcut
are available on hover rather than as persistent explanatory text.

Inside SAGE, holding bare Space outside text editing starts recording after
180 ms. Releasing it ends capture, with a 35 ms debounce for repeat-key sequences.
The transcript stays editable and is not sent automatically. Text fields,
modifier combinations and the More popover retain ordinary keyboard handling.
Click recording remains available. No global keyboard hook or new dependency is
installed. Stop, focus loss and release-before-start invalidate pending recording.

## Verification

- **32 Python tests:** existing draft/device/timeout/player checks plus timed
  hold/release, quick taps, X11 repeat pairs, cancellation and restart ownership.
- **20 native GTK scenarios:** existing task actions, answer visibility, draft
  preservation and layout limits pass with the simplified widgets. Additional
  assertions check quiet idle presentation and prevent unrelated step playback
  while clarification or operation UI is shown.
- **9 native keyboard scenarios:** actual GTK signal callbacks with fake capture
  and recognition cover short taps, single final transcription, text/modifier/menu
  exclusions, release before begin, entering a text field during pending begin,
  focus loss, Escape and repeat, concurrent draft edits, and the retained click
  path. No real microphone or model is used by this script.
- The previously verified **104 Node tests** belong to the unchanged Host/backend
  code. They were not rerun for native-only presentation and key-event changes.
- The native candidate was installed on the desktop after these checks. The
  running window's accessibility tree confirmed the redundant idle text was
  absent; its draft was preserved across reload (empty at that point). No model
  request was needed for installation. Physical Space-key acceptance subsequently
  passed by user report, as recorded below; it is separate from automated passes.
- The final package dry run contained **121 files**, including the gesture module,
  native check and this record, with no private/runtime/cache paths. **339**
  source/document candidates had no common API/GitHub key-pattern matches.
  Documentation links and `git diff --check` passed; this is a bounded candidate
  audit, not a guarantee about every possible secret format.

The synthetic GTK renders use the actual widget tree. At the same 376 px width,
the idle expanded card measured **182 px** high versus **345 px** in the 0.13.0
check. The response-plus-step case measured **481 px** versus **579 px**. These
are layout measurements, not human efficiency findings. Image previews contain
only invented task states and stay in the private review output.

## Physical Space-key acceptance

On **3 November 2026**, the user confirmed the installed desktop sequence:
holding Space outside the input field starts dictation, releasing it produces
transcribed text, and ordinary spaces still work inside the input field. This
is functional acceptance reported by the user, not an instrumented latency or
recognition-accuracy measurement. No test utterance or recording is included in
this record. The broader speech evaluations below remain open.

## Reproduce

Use the configured GTK desktop environment and Python bindings:

```sh
python3 -m unittest discover -s test -p '*_test.py'
python3 -m py_compile native/companion-linux.py native/hold_to_talk.py
python3 scripts/check-hud-native.py --output /path/to/private/hud-review
python3 scripts/check-hold-native.py
```

The last two checks instantiate an isolated GTK window with synthetic state and
mocked calls; they do not read desktop screenshots, start microphones or submit
tasks. They validate callback behavior, not hardware keyboard delivery or speech
quality. A physical Space-key acceptance in the installed UI is tracked separately.

## Limits and remaining work

Space works only while the SAGE window has focus outside editing, as chosen by
the user. This does not provide hands-free operation while another application
has focus. Capture timestamps are still not utterance onset/offset estimates.
Existing three-utterance recognition observations do not establish mixed-term
accuracy, robustness or task-efficiency gains. Repeated latency/correction tests,
recovery cases and a controlled text-versus-voice task comparison remain open.

No API key, bridge metadata, private draft, recording or camera image belongs in
the package or source changes. Code and documentation are a desktop checkpoint;
publication is separate.
