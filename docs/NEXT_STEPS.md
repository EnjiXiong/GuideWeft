# Next development tasks

Updated 4 November 2026. Follow the [task-completion decision](decisions/2026-11-01-task-completion.md) and the revised four GitHub issues. Correct task completion time and effort are the main outcome.

## Current increment

**Latest direction after the 4 November course-instructor discussion:** evaluate the usable system as a whole through objective task effectiveness/efficiency and subjective satisfaction. Follow the [active system protocol](../experiments/system-study-20261104/PROTOCOL.md): one current-workflow-vs-SAGE comparison, two matched tasks per participant, maximum 25 minutes, at most about 12 recruits. Collect objective outcomes and brief subjective ratings in the same session. Add eight whole-workflow readiness scenarios with two team-run attempts each; these do not measure novice user benefit. The old four-arm/288-replay plan, three-condition user design, six tasks/person and mandatory speech/gaze sub-studies are superseded. Four module issues are implementation workstreams supporting shared system acceptance, not four required experiment tracks.

The [Word-grounded PBMS task pair](../experiments/system-study-20261104/TASKS_zh.md) now has participant cards, eight fictional supporting documents, a common guide, copyable SAGE goals, a [12-criterion endpoint rubric](../experiments/system-study-20261104/assessor/RUBRIC_zh.md), offline scoring and a timed moderator script. X uses a domestic software-service invoice; Y uses an overseas software-service receipt. Both require two budget rows and the same confirmation/approval burden. Eighteen software checks passed; task difficulty has not been empirically matched.

Task cards and agent execution have no deadline, turn limit or retry cap; multi-turn correction and continuation are allowed. The moderator controls the human study duration. Terminal correctness is independent of elapsed time; optional study-cost metadata does not control execution.

Next: use tonight's collaborator feedback for necessary application fixes, implement the complete research forms and real desktop/terminal-capture connection, independently review the rubric, check stable end-to-end operation and the ≤25-minute pilot, then freeze and run the one study. The HTML task cards display materials only; they are not working PBMS forms. Existing [replay infrastructure](../experiments/coordination-study-20261104/README.md) remains available for targeted diagnostics; its software checks and authored microtask gold do not establish system benefit. The installed desktop application is unchanged. Historical/open module investigations below are optional when they resolve an observed system failure, not mandatory experiments.

The 0.17.0 [publication](releases/0.17.0.md) includes all 0.15–0.16.1 source and aggregate experiment records. [Window-local Enter/R commands](decisions/2026-11-04-keyboard-flow.md) and the reduced menu provide direct completion/re-guidance access; their software checks are recorded separately from human efficiency. Existing open research questions below are a status inventory, not an instruction to start another development phase.

The user's latest [attention-coverage decision](decisions/2026-11-03-attention-heatmap.md) sets the next Vision objective: a retrospective heatmap over meaningful content regions, combined with actual supported filling/completion evidence. Useful region coverage and reduced omission/reminder burden are the acceptance criteria; precise per-frame pointing is not required.

The 0.15.0 increment already provides camera-free supported-form checks, local review requests and concise task-card reminders. See [design](decisions/2026-11-03-task-review.md) and [verification](../prototypes/aoi-companion/verification/TASK_REVIEW.md). These checks remain independent of gaze.

The [software input audit](../prototypes/aoi-companion/verification/VISION_INPUT_AUDIT.md) corrected verified preprocessing/timing/coordinate discrepancies. The [corrected-input human retest](../prototypes/aoi-companion/verification/VISION_INPUT_LIVE.md) completed, with all three diagnostic branches failing the old provisional point-localization gate. Preserve those measurements. They do not evaluate whether an accumulated heatmap combined with form evidence is useful. Do not request another unchanged green-dot run or make personal neural adaptation a prerequisite for this new use case.

Desktop 0.16.0 now implements the aggregate coverage path, content/scroll binding, on-demand heatmap and joint review policy. Synthetic attended/skipped/unknown cases, browser DOM, GTK and installed media-lifecycle checks passed; see [verification and the prepared content-level task check](../prototypes/aoi-companion/verification/ATTENTION_HEATMAP.md). The [first live region check](../prototypes/aoi-companion/verification/ATTENTION_REGION_LIVE.md) did not distinguish reviewed left/right sections from the unreviewed middle. The intended all-reviewed control was not completed. Desktop 0.16.1 now suppresses unsupported gaze-only suggestions while retaining measured heat. Next audit vertical mapping and serial browser-read latency before requesting more user time; future runs should end on participant-confirmed completion, not an assumed 30-second completion. Keep the current point-attribution gate separate. Required unfilled items still prompt from page evidence; filled but weakly covered content can at most invite an optional review. Missing gaze remains unknown and never blocks the task.

The earlier Vision agenda included independent requirement applicability review, unsupported widgets/frames, region coverage and an A/B/C gaze task study. Under the current system focus, pursue these only when an observed whole-task problem justifies them; the separate gaze study is not required. Preserve the prior failures and distinguish missing signal from known omissions.

The 0.14.0 native increment removes standing UI explanations and adds window-local Space hold-to-talk without automatic Send. See [verification](../prototypes/aoi-companion/verification/HOLD_SPEECH.md) and [ordered speech priorities](decisions/minimal-ui-hold-speech.md#next-speech-work).

The 0.13.0 desktop increment checks the camera microphone, headphone output and camera access, and adds explicit-recording ASR wake-up, input diagnostics, capture timeout and mixed-term review cues. Three scripted utterances are engineering evidence, not an accuracy or efficiency study. See [verification](../prototypes/aoi-companion/verification/SPEECH_HARDWARE.md).

SAGE 0.8.0 introduces unified task intake, bounded titled guide excerpts, separate document/page evidence, a compact current-step card, attributed user confirmations, fresh top-level target rectangles and ordinary-link opening followed by guidance. The avatar can be shown/hidden independently. See [verification](../prototypes/aoi-companion/verification/TASK_FLOW.md) for the tested scope.

The desktop 0.9.0 increment adds official local SenseVoice, editable drafts and interruptible short Edge TTS. See [speech verification](../prototypes/aoi-companion/verification/SPEECH.md). This does not establish human speech quality or efficiency improvement.

The 0.10.0 UI increment adds a collapsible draggable task HUD, one contextual primary action, a persistent voice entry and on-demand secondary controls. Read the [HUD decision](decisions/2026-11-01-task-hud.md) and [verification](../prototypes/aoi-companion/verification/HUD.md). This increment is published with its source and verification documents.

The published 0.11.0 desktop increment adds a bounded task-change interpreter and separates task follow-ups, answer-only questions, literal goal replacement, change clarification and Stop. See the [decision](decisions/2026-11-01-task-intention.md) and [verification](../prototypes/aoi-companion/verification/INTENTION.md). Single-fact edits/deletion are delivered by the following 0.12.0 release, alongside the existing history controls.

The 0.12.0 release adds local intent routes, one-fact corrections/deletion, fresh-evidence guidance reuse, call counters and bounded cancellation. See [verification](../prototypes/aoi-companion/verification/EFFICIENCY.md). The [computational report](../experiments/task-efficiency-20261101/REPORT.md) records the frozen routing, target-selection and guidance comparisons, including VLX-Seek. See the [basic-capability scope](decisions/2026-11-01-llm-intention-scope.md) for the LLM/Intention checkpoint and its limits.

## Independent planning and local-only reliability

The [completed controlled task experiment](../experiments/planning-control-20261101/REPORT.md) compares a visual-model-only planner with a DeepSeek image planner using the same locator/executor, plus a single-call local visual agent. Across 72 episodes, DeepSeek + VLX succeeded in 24/24 and each pure VLX arm in 0/24; the latter made zero DeepSeek calls and mostly finished prematurely. The earlier target-selection ceiling is not planning evidence. LLM/Intention issues remain open for reliable local planning and recovery.

- Evaluate a general instruction-following VLM using separate development tasks before freezing a new independent test set; do not infer all small-model capability from one grounding-specialized checkpoint.
- Address premature completion, missing fact questions and correction recovery with explicit terminal checks; declare any wrapper or retry changes as a separate system condition.
- Preserve zero-DeepSeek local controls, common observations/actions, complete failure records and separate stage/completion latency. Keep these failed cases as development/regression cases rather than presenting tuned performance on them as a new held-out result.

## Further task research beyond the basic-capability checkpoint

- Expand independent review of guide-to-field/material mappings and missing/conflicting rules. The 24-case computational track and implementing-agent review do not establish general semantic support.
- Extend the evaluated synthetic guide/page cases to independent portals and participant tasks; retain the tested no-guide and conflicting-rule cases.
- Extend the tested correction/deletion, Stop and pending-question contracts to long sessions and independent user workflows.
- Add independently observed completion only for explicitly supported fields and permitted data. The existing guidance observer does not read input values; a user confirmation is not verified completion.
- Add longer-document ingestion and retrieval only with real source/section locators and version/applicability checks. The current 3,000-character excerpt is a bounded first path.
- Extend custom controls and embedded frames when a selected task needs them. Current task rectangles resolve unambiguous top-level DOM targets.

## Existing Speech backlog — conditional on observed system failures

- Initial device access, three scripted utterances and headphone audibility are checked. Real HUD use confirmed interruption, editable text and the term reminder, and exposed a now-fixed hidden-response issue. Broaden repeated mixed-term dictation and correction-cost measurement; retain actual spoken references and all scored failures.
- Measure recognition errors, correction effort, first playback latency and interruption latency across repeated runs, including network failures and long sessions.
- Keep the shipped official recognizer and current-step TTS adapters replaceable. The editable draft, explicit Send, stale-result guards and text fallback are implemented in 0.9.0.
- Voice cloning, automatic always-listening barge-in, streaming partial transcripts and gaze/utterance alignment remain later options.

## Historical evaluation possibilities — superseded by the short system study

- Compare website + guide with SAGE text + target cues; add a matched voice condition when usable.
- Measure correct completion, failures, total time including model waits, errors/rework, page/document switches and unnecessary questions.
- Use balanced order and fresh reviewed tasks. Report initial failures and corrections rather than only selected successful trajectories.
- Compare the old panel and new HUD on the same tasks, including time spent finding hidden controls. A lower button count is not itself an efficiency result.
- Treat position-based cross-window context as a separate future feature; HUD dragging currently preserves the task/browser binding.
- Confirm independent setup and interruption recovery on the declared desktop/browser configuration.

## Optional camera and model work

- Preserve WebEyeTrack and pointer/manual input. Evaluate aggregate content-region coverage, false coverage, throughput and setup burden for the declared heatmap use case; retain point-error diagnostics without treating their provisional gate as product acceptance.
- Keep camera data optional and local. Attention coverage does not establish understanding, emotion or intention; facial-motion classification is outside this increment.
- Keep DeepSeek API and conservative local routing as the baseline. The pinned VLX-Seek NF4 deployment is an evaluated optional visual selector, with measured latency, accuracy and hardware requirements in the report. Independent planning has now been tested separately and remains a reliability gap; further studies should use independently reviewed tasks and an appropriate general VLM.

Live forms remain preview-only: no saving/submission, unknown/default values preserved. Financial actions remain human-operated. Keep private guides, raw participant records, runtime endpoints and credentials outside Git.
