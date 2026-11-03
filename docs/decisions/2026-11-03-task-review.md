# Task omission checks and timely reminders — 3 November 2026

SAGE optimizes correct task completion with less waiting, omission and rework. Vision supplies background page checks and optional attention coverage. The user need not look at a target before speaking. This supersedes any earlier proposal to make deliberate gaze pointing the primary interaction.

## 0.15.0 scope

The supported baseline reads an unambiguous native HTML form in the page's main/article region, or the form containing the current evidenced field. It checks enabled, editable, labeled native controls for declared requiredness, empty/present status, native validity and aria-invalid. Native file selection is separate from successful upload. Radio groups are checked as groups. Credentials, field values, file names and validation messages are excluded from returned data. Checks never call checkValidity/reportValidity or dispatch input/change/submit events. Disabled/read-only controls are excluded; custom controls and ambiguous/unsupported form scope remain unknown.

Current cited documentary materials remain review candidates; the local checker does not independently validate guide applicability or infer that an unmatched material is missing. Broader guide-to-field semantics, business-rule validation, embedded frames and arbitrary upload widgets remain future work. A clear structural check does not certify readiness for submission.

Task item identity survives scrolling while live geometry is reacquired. Removed/replaced controls, changed scope/page, relevant edits and invalid geometry invalidate old notices/targets. The reader is fixed browser code behind the existing scoped Harness carrier; no new model-facing browser tool exists.

## Reminder policy and UI

An exact local request such as “帮我检查一下”, “检查遗漏” or “Please check the form” runs a fresh review without classification/guidance calls. Negation, compound instructions and other queries retain existing routing. More → 检查遗漏 provides the same action.

Automatic checks collect state quietly. A reminder requires leaving an edited field group, at least 1.8 seconds since input and a 20-second cooldown, with typing/clarification/recording/playback/execution suppression. Only concrete problems in that group are eligible. A new task does not announce all initially empty fields. These timings are engineering defaults, not an experimentally optimized policy.

Same-item signatures are deduplicated even when not dismissed. Dismissed items stay suppressed until a relevant edit or an explicit review. Explicit review can show all unresolved supported items and cited material-review candidates. Stop, task/fact changes and stale observations cancel obsolete output. Ordinary checks continue without the camera.

The existing task card temporarily shows the consolidated result. The existing contextual button locates the first target; the adjacent action becomes 暂不提醒 rather than completion. A target-free result offers 返回步骤. The usual task card returns after dismissal; no permanent dashboard, badge tutorial or new main button group is added. At most one click-through box is shown. Automatic cues do not scroll, switch tabs or steal focus. Explicit Locate may use the existing scoped page activation and scrolling path.

朗读提醒 uses the same bounded, interruptible online TTS adapter and identity checks as current-step speech. Only the first short problem is spoken; the full list remains readable. Playback is not forced, and the existing optional auto-speech setting stays opt-in. A cleared/changed review identity stops obsolete playback.

## Optional gaze integration

**Acceptance update:** the later [attention-heatmap decision](2026-11-03-attention-heatmap.md) makes retrospective region coverage plus observed form progress the target use case. The following describes the currently installed point-gated observer, not a requirement that the heatmap pass the same dot-localization gate. Its temporal thresholds are provisional implementation defaults, not validated heatmap acceptance criteria. The aggregate heatmap and its joint review policy still need implementation and task-level checking.

The existing explicit camera activation and work-page calibration are preserved. During an active task, valid calibrated samples go to a passive review observer instead of replacing the guidance referent. It checks current page/window/layout and calibration quality and aggregates exposed and hit time for task-linked coarse AOIs. No raw image enters the Host or LLM.

Only unresolved review candidates may be reordered when recent valid coverage exists. Confirmed page problems always retain priority regardless of gaze. Unavailable data are unknown, not inattention; signal loss cannot generate a reminder. The provisional coverage thresholds (1.5 seconds exposed, less than 250 ms hit, bounded inter-sample contributions) are engineering choices. They do not estimate reading, understanding, emotion or true omission probability. The initial integration was verified synthetically. The subsequent [live pilot](../../prototypes/aoi-companion/verification/VISION_LIVE.md) did not pass its localization gate; drift and task efficiency remain unmeasured.

## Evaluation still required

Freeze reviewed tasks/scoring and balance condition order for A: existing SAGE; B: same SAGE with page checks/reminders; C: same checks with optional aggregate gaze coverage/heatmap and its review policy. Compare B/C to isolate gaze benefit. Include correct completion, omission and false-reminder rates, total time including calibration and waits, rework and interruption burden. Keep initial failures and uncertainty. No new human-efficiency or gaze-accuracy result is claimed by the implementation.

See [verification](../../prototypes/aoi-companion/verification/TASK_REVIEW.md) and [Vision issue #1](https://github.com/EnjiXiong/sage/issues/1). Live forms keep the existing no-save/no-submit boundary. Private runtime, credentials and user recordings remain outside Git.
