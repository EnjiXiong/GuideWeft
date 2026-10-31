# Next development tasks

Updated 1 November 2026. Follow the [task-completion decision](decisions/2026-11-01-task-completion.md) and the revised four GitHub issues. Correct task completion time and effort are the main outcome.

## Current increment

SAGE 0.8.0 introduces unified task intake, bounded titled guide excerpts, separate document/page evidence, a compact current-step card, attributed user confirmations, fresh top-level target rectangles and ordinary-link opening followed by guidance. The avatar can be shown/hidden independently. See [verification](../prototypes/aoi-companion/verification/TASK_FLOW.md) for the tested scope.

## P0 — Complete and harden a useful task journey

- Review fresh guide-to-field/material mappings and missing/conflicting rules. Citation IDs alone do not prove semantic support.
- Expand the invented guide/portal pair with alternative routes and matched tasks; add a no-guide case.
- Validate task correction/deletion, Stop, pending questions across navigation and active typing.
- Add independently observed completion only for explicitly supported fields and permitted data. The existing guidance observer does not read input values; a user confirmation is not verified completion.
- Add longer-document ingestion and retrieval only with real source/section locators and version/applicability checks. The current 3,000-character excerpt is a bounded first path.
- Extend custom controls and embedded frames when a selected task needs them. Current task rectangles resolve unambiguous top-level DOM targets.

## P0 — Speech within the same task

- Inspect and reuse the installed-version official Harness Voice Input / SenseVoice STT interfaces.
- Add push-to-talk, an editable final transcript, mixed-language field names and text fallback.
- Add short TTS synchronized with the current instruction, repeat and local Stop. Keep model generation and queued audio cancellation coordinated.
- Keep provider interfaces replaceable. Voice cloning, automatic barge-in and local-model benchmarks are later options.

## P1 — Evidence of efficiency

- Compare website + guide with SAGE text + target cues; add a matched voice condition when usable.
- Measure correct completion, failures, total time including model waits, errors/rework, page/document switches and unnecessary questions.
- Use balanced order and fresh reviewed tasks. Report initial failures and corrections rather than only selected successful trajectories.
- Confirm independent setup and interruption recovery on the declared desktop/browser configuration.

## Optional camera and model work

- Preserve WebEyeTrack and pointer/manual input. Measure actual camera preprocessing, frame rate, calibration and held-out AOI accuracy when hardware is available.
- Explore gaze/facial-motion signals only with consent and task/self-report comparison. They are not emotion or intention ground truth.
- Keep DeepSeek API as the baseline. Local/small-model exploration must not become a user hardware requirement; evaluate reliability, latency and deployment effort. A visual locator is a separate component from task reasoning.

Live forms remain preview-only: no saving/submission, unknown/default values preserved. Financial actions remain human-operated. Keep private guides, raw participant records, runtime endpoints and credentials outside Git.
