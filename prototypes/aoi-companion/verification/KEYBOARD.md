# Window-local task keys and menu check — 4 November 2026

SAGE **0.17.0**, bridge protocol **9**, Host
`host-runtime-52afc774572c.mjs`.

## Delivered behavior

Enter (including keypad Enter) records the user's confirmation that the current
step is complete and asks for the next supported instruction. R refreshes
guidance with fresh page observation and the existing reuse checks. Neither key
sends an unsent text draft, fills a field, clicks Submit or saves a webpage.

The keys act inside SAGE with focus on the title/non-action surface. Title click,
Tab navigation and collapsing the card can establish that focus. Focused entry
fields, text views, buttons, popovers and modal dialogs retain their native key
behavior. Modified keys are excluded. There is no global listener and the work
webpage receives its normal keys.

The first menu level contains re-guidance, omission review and a new task;
settings and occasional tools are collapsed. The secondary current-step button
is labeled “下一步”, with “确认已完成并继续 · Enter” in its tooltip. No additional
standing instructional footer was added. Space hold-to-talk is preserved.

## Verification

| Check | Evidence |
| --- | --- |
| Complete companion suite | 131 tests passed, including task/revision/step/stopped-state shortcut checks, pending question/operation guards and existing task review/attention paths. |
| Vision suite | 42 tests passed; no gaze threshold, model or mapping changes in the keyboard increment. |
| Shortcut GTK check | 12 groups passed through actual GTK callbacks with invented state and mocked dispatch. Includes Enter/R, editing/control exclusions, repetition/release, focus loss, pending work and preserved draft behavior. |
| HUD regression | 26 groups passed for current card, review, collapsed behavior and revised menu. |
| Space regression | 9 groups passed; recorder uses fake audio for this check. |
| Browser review/heatmap | 20 omission checks plus 8 heatmap behavior groups passed in isolated Chromium using synthetic input. |
| Build | Vision plugin assets and immutable Host rebuilt; affected Python files compile. |
| Installed model/media smoke | Passed with real local model loading and synthetic media only: missing camera, cancellation, release, target paint, CSS coordinates and no-face fallback. |
| Installation | Official Harness plugin add succeeded; owned idle service restarted; 0.17.0 bridge and native surface reopened. |

The shortcut carries task ID, revision, step ID and stopped state. Stale requests
are rejected before stopping newer speech or altering progress. Enter is blocked
while a review notice is current; it cannot silently dismiss that notice. R can
request re-guidance without treating draft text as a new question. The backend
shares the existing progress/reuse paths rather than adding a model classifier.

These are software and installed-runtime checks. They do not constitute a new
human keyboard usability, speech accuracy or task-efficiency measurement. No
physical microphone or camera was opened for this increment. Historical human
speech acceptance and gaze observations remain in their separate reports.

## Reproduction

From the companion directory, run `npm test`, then run
`scripts/check-shortcuts-native.py`, `scripts/check-hud-native.py` and
`scripts/check-hold-native.py` with the configured GTK display/Cairo environment.
The shortcut check creates its own GTK surface and mocks dispatch; it does not
call the bridge, model, browser or microphone. Run the vision suite from
`../vision-lab`, and `scripts/check-review-browser.mjs` with an isolated Chrome
binary. Keep generated captures/logs in private runtime storage.

The [release record](../../../docs/releases/0.17.0.md) links the full previously
unpublished review, model-input and live region development evidence.
