# Next development tasks

Updated 1 November 2026. Follow the [task-completion decision](decisions/2026-11-01-task-completion.md) and the revised four GitHub issues. Correct task completion time and effort are the main outcome.

## Current increment

SAGE 0.8.0 introduces unified task intake, bounded titled guide excerpts, separate document/page evidence, a compact current-step card, attributed user confirmations, fresh top-level target rectangles and ordinary-link opening followed by guidance. The avatar can be shown/hidden independently. See [verification](../prototypes/aoi-companion/verification/TASK_FLOW.md) for the tested scope.

The desktop 0.9.0 increment adds official local SenseVoice, editable drafts and interruptible short Edge TTS. See [speech verification](../prototypes/aoi-companion/verification/SPEECH.md). This does not establish human speech quality or efficiency improvement.

The 0.10.0 UI increment adds a collapsible draggable task HUD, one contextual primary action, a persistent voice entry and on-demand secondary controls. Read the [HUD decision](decisions/2026-11-01-task-hud.md) and [verification](../prototypes/aoi-companion/verification/HUD.md). This increment is published with its source and verification documents.

The published 0.11.0 desktop increment adds a bounded task-change interpreter and separates task follow-ups, answer-only questions, literal goal replacement, change clarification and Stop. See the [decision](decisions/2026-11-01-task-intention.md) and [verification](../prototypes/aoi-companion/verification/INTENTION.md). Single-fact edits/deletion are delivered by the following 0.12.0 release, alongside the existing history controls.

The 0.12.0 release adds local intent routes, one-fact corrections/deletion, fresh-evidence guidance reuse, call counters and bounded cancellation. See [verification](../prototypes/aoi-companion/verification/EFFICIENCY.md). The [computational report](../experiments/task-efficiency-20261101/REPORT.md) records the frozen routing, target-selection and guidance comparisons, including VLX-Seek. See the [basic-capability scope](decisions/2026-11-01-llm-intention-scope.md) for the LLM/Intention checkpoint and its limits.

## Further task research beyond the basic-capability checkpoint

- Expand independent review of guide-to-field/material mappings and missing/conflicting rules. The 24-case computational track and implementing-agent review do not establish general semantic support.
- Extend the evaluated synthetic guide/page cases to independent portals and participant tasks; retain the tested no-guide and conflicting-rule cases.
- Extend the tested correction/deletion, Stop and pending-question contracts to long sessions and independent user workflows.
- Add independently observed completion only for explicitly supported fields and permitted data. The existing guidance observer does not read input values; a user confirmation is not verified completion.
- Add longer-document ingestion and retrieval only with real source/section locators and version/applicability checks. The current 3,000-character excerpt is a bounded first path.
- Extend custom controls and embedded frames when a selected task needs them. Current task rectangles resolve unambiguous top-level DOM targets.

## P0 — Speech quality and recovery

- After the microphone is connected, run physical microphone/speaker checks and representative Chinese, English and mixed field-name dictation with the user. Do not start real voice tests before that.
- Measure recognition errors, correction effort, first playback latency and interruption latency across repeated runs, including network failures and long sessions.
- Keep the shipped official recognizer and current-step TTS adapters replaceable. The editable draft, explicit Send, stale-result guards and text fallback are implemented in 0.9.0.
- Voice cloning, automatic always-listening barge-in, streaming partial transcripts and gaze/utterance alignment remain later options.

## P1 — Evidence of efficiency

- Compare website + guide with SAGE text + target cues; add a matched voice condition when usable.
- Measure correct completion, failures, total time including model waits, errors/rework, page/document switches and unnecessary questions.
- Use balanced order and fresh reviewed tasks. Report initial failures and corrections rather than only selected successful trajectories.
- Compare the old panel and new HUD on the same tasks, including time spent finding hidden controls. A lower button count is not itself an efficiency result.
- Treat position-based cross-window context as a separate future feature; HUD dragging currently preserves the task/browser binding.
- Confirm independent setup and interruption recovery on the declared desktop/browser configuration.

## Optional camera and model work

- Preserve WebEyeTrack and pointer/manual input. Measure actual camera preprocessing, frame rate, calibration and held-out AOI accuracy when hardware is available.
- Explore gaze/facial-motion signals only with consent and task/self-report comparison. They are not emotion or intention ground truth.
- Keep DeepSeek API and conservative local routing as the baseline. The pinned VLX-Seek NF4 deployment is an evaluated optional visual selector, with measured latency, accuracy and hardware requirements in the report. Further model work should use harder independent cases because this controlled target set has an accuracy ceiling.

Live forms remain preview-only: no saving/submission, unknown/default values preserved. Financial actions remain human-operated. Keep private guides, raw participant records, runtime endpoints and credentials outside Git.
