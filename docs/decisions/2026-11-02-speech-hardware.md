# Desktop speech after connecting the hardware

The 0.13.0 desktop increment follows the [0.9.0 speech contract](2026-11-01-speech.md).
It keeps explicit recording, editable transcripts, explicit Send, short current-step
playback and text fallback. It adds no controls to the task HUD.

## Observations and resulting changes

On 2 November 2026 the USB camera microphone, camera video stream and headphone
output were accessible on the Ubuntu desktop. The analog headset microphone
ports still reported unavailable. The user chose the camera microphone and
confirmed that spoken prompts were clear and at an appropriate volume.

Three scripted utterances through the production recorder and official local
SenseVoice provider returned the Chinese and English sentences exactly. The
mixed-language sentence preserved the instruction not to click Submit, but
misrecognized two English terms. The user clarified that the spoken reference
ended with “Submit 按钮”; the additional “按钮” is part of the reference, not an
error. These observations motivate a review cue, not automatic term correction
or an additional model call.

- **Overlap model wake-up with recording.** Explicit recording begins best-effort
  preparation when the official provider is in standby. The official service owns
  its queue and cached assets. No dummy inference, background polling or new cloud
  recognizer is introduced. A ready provider needs no preparation; an unprepared
  provider still requires the existing preparation action. Cancelling capture
  does not cancel shared preparation owned by the host.
- **Explain the actual input.** Recording status shows the current input device
  description and elapsed time. Preflight rejects a missing, muted, zero-gain or
  unavailable input, and continues rejecting output monitors. There is no silent
  device switch. A 32-second wall-time watchdog bounds a stalled capture in
  addition to the existing 30-second audio cap; timeout audio is discarded.
- **Keep recognition review lightweight.** Mixed Chinese/Latin text or numbers
  trigger a short review reminder in the existing status label. The returned text
  remains unchanged and editable. The cue is a text-pattern heuristic, not an ASR
  confidence score. Negation and technical names are not repaired by an LLM.
- **Report playback honestly.** FFmpeg is given the MP3 format explicitly and
  PCM is handed to playback in small chunks. The `playing` phase now starts after
  decoded PCM has been passed to the player, rather than on the first network MP3
  chunk. It does not measure acoustic arrival at the ear. Existing process-group
  cancellation and current-step validation remain in force.

Capture timestamps describe the recording window and first received audio block.
They are not speech onset/offset estimates and must not be used as evidence of
utterance/gaze alignment. Always-listening barge-in, voice cloning, streaming
partial transcripts and local TTS comparisons remain outside this increment.

## Feedback from the real task HUD

The user confirmed that clicking the microphone while speech is playing interrupts
it, that transcription is editable and that the mixed-term reminder appears. An
initial interruption concern was clarified: the microphone had been clicked after
playback ended. No interruption failure was reproduced or attributed to the code.

The subsequent explicit Send revealed a separate presentation bug. The recognizer's
test sentence referred to fields absent from the invented resource form. The model
returned that limitation and a continuing task step, but the HUD hid the answer
whenever a step existed. The UI now retains a distinct reply to an explicit task
turn, or an insufficient-evidence explanation, above the step card. It suppresses
duplicate instruction text and stale answers during pending goal interpretation.
This is a presentation fix with no extra model call. The playback button is now
labelled **朗读步骤**, making its current-step scope explicit.

An invented fixture is suitable for a bounded component check, not a user's real
task. End the fixture task after acceptance and return to task intake. Do not leave
a fixture goal as the default context for the user's next voice request.

## Evidence and next acceptance

See the [hardware and speech verification record](../../prototypes/aoi-companion/verification/SPEECH_HARDWARE.md)
for the distinction between human speech, synthetic loopback, software output
timing and mock/native regression checks. Three utterances from one speaker do
not establish population recognition accuracy or human task-efficiency gains.
Broader accent/noise tests and a balanced text-versus-voice task study remain open.

Only aggregate engineering observations and invented test material belong in the
repository. Raw microphone/camera data, private transcripts, bridge metadata,
credentials and runtime logs remain outside source/package contents. The camera
access check does not establish gaze calibration or accuracy.
