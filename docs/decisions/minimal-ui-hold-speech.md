# Minimal task UI and hold-to-talk — 0.14.0

The user requested a minimal interface and explicitly selected Space recording
only inside the SAGE window, preserving ordinary spaces while editing text.

Remove empty-state slogans, the welcome paragraph, standing microphone tutorials,
routine completion reminders and the default footer. Keep the current goal and
actual page, task instructions, requested answers, required materials, missing
information, errors and meaningful progress. The 0.13.0 fix that keeps an answer
visible beside a next step remains in force. Secondary details stay under
**依据** or **···**; shortcut and input-device details use tooltips. A successful
ordinary transcript needs no explanatory banner because the draft is visible.
Mixed terms/numbers retain a concise review cue without rewriting the text.

The idle expanded surface contains task intake and the composer, beneath the
compact header. Working/recording/failure states appear only when relevant.
No extra button, model call or dependency is introduced by these UI changes.

## Space gesture

- Hold bare Space for 180 ms while SAGE has keyboard focus outside text editing.
  A short tap does not capture. Modifier combinations and the More popover retain
  their normal behavior. The existing click-to-start/click-to-finish control stays.
- The recognized hold starts the same official local recording path and stops
  current playback. Release ends capture and requests one editable transcript;
  it never sends the draft or advances the task automatically.
- A 35 ms release debounce coalesces X11 repeat release/press pairs. Repeated
  key-down events do not restart capture. Stop while held latches until release.
- Release before the asynchronous begin response prevents a late microphone open.
  Switching away from the window or into text editing cancels and discards the
  hold recording. A late ASR result still observes draft/task identities.
- The 30-second audio cap, stalled-capture watchdog, local-only ASR selection and
  explicit Send boundary remain unchanged. This is not an always-listening or
  global keyboard hook. Clicking the SAGE title gives the window a non-editing
  focus target without starting recording.

`native/hold_to_talk.py` owns only the gesture lifecycle. GTK owns focus and
connects the gesture to the existing recorder. Keyboard handling must not duplicate
capture/recognition code or submit commands from individual audio fragments.

## Next speech work

1. Build a repeated, frozen Chinese/English/mixed-term set, including negation,
   numbers and identifiers. Measure critical-term errors and correction effort;
   do not silently repair dictated identifiers with a language model.
2. Measure cold/ready release-to-usable-transcript and first-output latency
   distributions; exercise silent input, device removal, cancellation races and
   TTS network failure. Retain every scored trial and separate setup/capture/ASR/
   reasoning/playback time. Existing one-run checks are not tail-latency evidence.
3. Connect a small, explicit set of speech commands to existing local routes
   where appropriate, such as repeat/stop/next-step requests. Preserve operation
   authorization, correction and explicit completion semantics. Broader always-on
   conversation is a different design choice.
4. Run a balanced text-versus-text-plus-voice task study with matched tasks,
   counting correct completion, total elapsed time, corrections and unnecessary
   interactions. Voice benefit must be measured rather than inferred from fluency.

Offline TTS and alternative ASR adapters can follow measured bottlenecks. Voice
cloning and personalization remain lower-priority extensions. See [Speech #2](https://github.com/EnjiXiong/sage/issues/2)
for the wider scope and [verification](../../prototypes/aoi-companion/verification/HOLD_SPEECH.md)
for this increment's evidence and limits.
