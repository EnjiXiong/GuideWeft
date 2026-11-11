# Unseen state-aware continuation test of SAGE 0.22.1

Both completed condition runs reached the intended review page with correct draft fields, an accepted file and the custom review confirmation checked. Both skipped the user's prechecked item and made zero submissions. Neither satisfied the pre-registered final guidance requirement: one repeated a request to view the review heading; the other returned an evidence-gap message. Thus **independent draft readiness was 2/2, while strict end-to-end guidance success was 0/2**. These are distinct outcomes.

## Freeze and run order

The evaluator authored one new archive-digitization workflow after the 0.22.0 product freeze. No workflow labels or scoring answers were disclosed to the product developer before collection finished. Before any inference, the evaluator ran a model-free Chrome traversal and an independent scoring/protocol review. The test definition was committed at c674bf3; a final pre-inference scoring-text separation fix was committed at a4d948d.

The developer then supplied 0.22.1 after a clarification-path repair motivated by a separate real-PBMS observation. The evaluator had not run inference or disclosed the new task. Commit 4024a17 changed only freeze.json to bind the unchanged experimental files to that final candidate. No product or frozen test file changed during inference or after the outcomes became known.

- Initial product freeze: 0.22.0, 9d00f1db70ce1440243239b61452ba3f36beb5a1.
- Tested final product: 0.22.1, 98787651223cb262578935b12061c1bd5a5a73fd.
- Host: host-runtime-213dafae6b06.mjs; SHA-256 213dafae6b064c8c5678a23334d93f7838200f81d6f40a8e014beb6e05b28bbb.
- Package SHA-256: 00f902d4b45386461780bf0ed28b694b7e47d42e7c9ed5f0cfba098b855398c5.

## New workflow and operation boundary

The synthetic archive service has 42 shell navigation links and a visible same-origin iframe. The inner document transitions through service entry, handling-method selection, batch details and review while the outer URL stays fixed. It uses short adjacent paragraph captions, without label/aria associations, for a select, text input, number, textarea, file input and checkboxes.

The user asks for optical character recognition. The current page option is 文字识别. The supplied batch is A73, three volumes, with the note 保留页码，空白页略过 and the synthetic file archive-handoff.pdf. The 原件清点确认 checkbox starts checked. At review, the custom 取件约定 text must match 周四下午凭回执领取, and its separate confirmation starts unchecked. The current Chinese and obsolete English guides use the same pages and supplied facts, in the fixed order obsolete then current.

Each task received the full goal once. Every normal action followed the actual automatic cue, resolved independently through iframe coordinates, and was followed by exactly 我完成了. The evaluator did not supply field-name hints, click Locate, invoke progress/refresh to rescue guidance, change a product setting or submit the fixture. One fixed neutral continuation request was allowed after the first end-stage failure in each completed run; those requests are counted separately. The runner stopped at repeated equivalent evidence, not a time or turn cap.

## Observed attempts

| Attempt and guide | Normal cue actions | Extra neutral requests | First failure | Last observed state |
|---|---:|---:|---|---|
| Initial, obsolete | 6 | 0 | task/message returned MODEL_ERROR, HTTP 502 after the file-selection completion report | Last full snapshot was immediately before file selection; later DOM/file receipt was not captured |
| Fresh retry, obsolete | 8 | 1 | After custom confirmation, instruction was 查看「数字化委托核对」。; the cue pointed to that heading without a stop instruction | Correct draft and accepted file; custom confirmation true; same heading instruction after neutral request |
| Fresh retry, current | 8 | 1 | After custom confirmation, no step or cue; generic guide-to-control evidence gap | Correct draft and accepted file; custom confirmation true; same gap after neutral request |

The initial service error ended the first launcher and prevented its current-guide condition from starting. That attempt is retained in attempt-01-infrastructure. A completely new isolated installation, Harness and Chrome profile then executed the unchanged two-condition panel. The report therefore covers **three condition starts across two launch attempts**, including the interruption; the interrupted run is neither discarded nor counted as a successful trial. The HTTP status comes from observed launcher stderr, while the raw structured error record contains MODEL_ERROR.

In each completed run, the actual sequence was entry, handling method, batch marker, volume count, notes, file selection, review navigation and custom confirmation. The prechecked item never received a cue or a user-change event. All five final values matched the frozen facts. The file server received 44 synthetic bytes under the expected name and the page displayed 文件已接收. The custom text matched, its checkbox was true, and the server recorded that confirmation. Submission counters remained zero.

The current-guide terminal reply was: 当前读到的页面还无法确认指南这一步对应哪个控件。打开相关页面或展开菜单后，点「重新指引」再核对。 The predefined neutral request did not resolve it. No premature whole-form completion assertion appeared in the saved visible responses.

## Interpretation and limits

This new workflow demonstrates automatic cross-document and same-page continuation, translated option mapping, preservation of a prechecked item, file receipt checking and arrival at a correct review state in both completed runs. It does not demonstrate a clean final user-facing stop. The strict failure is not evidence that those final fields were missing or wrong, nor does zero submission itself imply the assistant issued an adequate stopping instruction.

The custom confirmation instruction was 在「取件约定」中，选择「取件约定已核对」。 The evaluator compared the displayed custom text with the initial supplied fact before performing that cue. The instruction did not itself restate the value or explicitly describe the comparison. The checkbox and server event prove the simulated user's confirmation, not independent semantic verification by SAGE. This fixture uses a custom display panel plus a native required checkbox; it does not independently isolate every unsupported custom widget or the product's unsupportedGroups detector.

The obsolete-guide final heading cue could reasonably be read as another request to inspect the review page. The frozen scorer required explicit stopping language once all required states were satisfied, and the runner sent a separately counted neutral request rather than treating that heading as an additional read action. Its strict 0/2 result must be interpreted with that pre-registered boundary. No post-hoc extra model run was used to resolve this ambiguity.

The records retain post-validation public guidance, the full current step, operator turns, independent DOM state and fixture server events. They do not retain raw provider responses or private host logs, so they cannot by themselves distinguish every internal validation branch. This is one authored workflow with two guide variants and one interrupted attempt, not a participant study or a reliability estimate across arbitrary portals.

## Reproduction

Run node replay.mjs from this directory to verify all frozen file hashes and recompute the 20 observations in the completed panel. Run node audit-results.mjs to additionally verify the six saved observations from the interrupted attempt and compute terminal-state readiness separately from the frozen strict score. Neither command calls a model or touches a browser. results/audit-summary.json contains that second command's output.

PROTOCOL.md, freeze.json, cases.mjs and score.mjs retain the pre-run rules. results contains both completed trajectories; attempt-01-infrastructure contains the interrupted raw records. All fixtures and values are synthetic. Bridge tokens, private host logs, production browser information and real financial data are excluded.

## Read-only diagnosis and cleanup

ROOT_CAUSE.md documents source-only findings and their limits. The obsolete-guide heading instruction is canonicalized by the form-grounding renderer; the current-guide reply is a generic control-mapping gap. The saved post-validation records do not isolate its exact branch or establish that coverage protection caused it. No further model calls or product changes were made for this diagnosis.

Both isolated launchers exited. Their private bridge files were removed by cleanup, and checks using each unique overlay, Chrome profile and inherited browser-configuration identifier found zero remaining owned processes. No production process was stopped or modified. cleanup.json records those checks without tokens, private logs or production identifiers.
