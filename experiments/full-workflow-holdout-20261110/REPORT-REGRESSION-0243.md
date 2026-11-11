# Public development regression with passive diagnostics: 0.24.3

**Result: the draft and requested custom check became correct, but the complete guided workflow still failed at its ending.** After 11 normal operator actions, the independent state score verified all seven field values, the custom information confirmation and zero submission attempts. SAGE then returned an evidence-gap message with no current step. The original frozen user-executability score rejected the missing clear final stop. The two earlier failures remain unchanged.

This is another explicitly authorised development regression of a known case. It is not new holdout evidence, a causal test of one component, or a user study. The original task, runner, scorer and launcher were not modified; the only addition was an external passive state observer.

## Candidate and provenance

| Item | Value |
|---|---|
| Version | 0.24.3 |
| Source commit | `7937bf0f52757a06d80625d553b8258f2c4adf7d` |
| Host | `host-runtime-587d5292f781.mjs` |
| Host SHA-256 | `587d5292f7813b9074c757adef6e5b7f46221e4955475c19e27479d29881c63f` |
| Archive SHA-256 | `75c854f4e046591baebdf5d529f2f984b8aeae93194630d5e17e199baeb69678` |
| Installed package.json SHA-256 | `6ee882682cdb41617a5f13b08535267636175a3e0dbd59f9c1a7f237f2ff55bd` |
| Original evaluation freeze SHA-256 | `ed9a6b5cbe973cef80f584b77f75dfde92cdd8586688a6a1018556cba0367722` |

The specified archive was extracted into the independent `regression-release-0243` directory, and its package manifest and compiled host were compared byte-for-byte to the installed files. The archive/JSON manifest hash distinction was handled in a separate candidate manifest as in the preceding run. The original builder metadata was preserved. All 13 original frozen files still match their hashes. The sidecar's three source/document files were separately hashed before execution, and those hashes also remain unchanged.

## Original independent scoring

| Dimension | Result |
|---|---|
| Initial task submissions | 1 |
| Normal operator actions | 11 |
| Follow-up messages | Exactly 11 instances of `我完成了` |
| Pure reading actions | 0 |
| Correct supplied field values | 7/7 |
| Final visible summary versus server values | Match |
| Custom information and confirmation | Correct; server confirmation receipt present |
| Precompleted items | Preserved |
| Submission attempts | 0 |
| Independent state completeness | True |
| User-executability score | False: `correct draft but no clear final stop` |
| Overall complete-flow acceptance | False |
| Original replay | 12 observations and 11 actions reproduced; complete=false, submissions=0 |

The activity-name phrase that prompted the previous run's extra question was used successfully in this run. That outcome alone does not identify the cause of the improvement. The final model-call counters were `guidance=14`, `factCheck=0`, `intent=0`, `repair=0`, `total=14`. In particular, this run did **not** exercise the new question-checking model and cannot establish its semantic effectiveness. Prompt/context changes and generation variation remain possible explanations.

## Ending actually observed

The last accepted step was a `select` action on the custom confirmation checkbox. Its instruction explicitly compared the displayed access arrangement against the original supplied arrangement, then asked the user to select the confirmation. Its `reviewItems` contained an observed quote and matching expected text. It did not have `stopBeforeSubmit:true`. The operator performed that selection and sent the usual completion acknowledgement.

There was no accepted `uiAction:read` step anywhere in the saved sequence, and no operator reading action. The completed ledger's final entry was the same user-confirmed checkbox step. Therefore the evidence does not show a completed final read being lost or misidentified: a genuine final read was never successfully presented and completed.

After the final acknowledgement, passive snapshots captured:

| Stage | Retained diagnostic evidence |
|---|---|
| Final guidance generation | `insufficient_evidence` while busy |
| Replan reason | `insufficient_step_detail` |
| Validation field and issue | `reviewItems` / `review_quote_not_observed` |
| Target | Existing page evidence ID `p2` |
| Subsequent generation | Guidance counter advanced from 13 to 14 |
| Final public state | `insufficient_evidence`, current=null, pending=null |

The final visible reply was:

> 当前读到的页面还无法确认指南这一步对应哪个控件。打开相关页面或展开菜单后，点「重新指引」再核对。

The operator did not click refresh, supply a neutral continuation, repeat facts or add a targeted hint. Under the original protocol, the run stopped at this non-executable instruction despite the independently correct draft.

The captured sequence establishes that a proposed review encountered a source-quotation validation failure before the final evidence-gap response. The sidecar intentionally does not copy raw model responses, source facts or rejected quotes, so it cannot identify the exact rejected wording or prove which final target check led to the generic evidence-gap message. It observed no `unresolved_facts` or `incomplete_observation` replan during this ending, and the business-facts revision stayed zero; raw coverage was not separately recorded. These limits should not be replaced by an unsupported claim that the page was fully understood internally.

## Passive diagnostic coverage

The external sidecar made only authenticated `GET /api/state` requests to the designated isolated Harness. Before connecting, it checked the candidate's directory, PID, process start time and ownership of the HTTP listening socket. It never called a task/message, refresh, browser or model route. Tokens were used only in the request header and were not logged.

The sidecar recorded 845 samples without read errors, deduplicated state changes, and then stopped when the bridge was removed. Its last active snapshot matched the original runner's last decision. The final active snapshot retained the final counters above, so `factCheck=0` is supported by a captured final counter, not inferred merely from the absence of check receipts. Zero clarification-check receipts were recorded, consistent with that counter.

Receipt sanitation was aligned to the final 0.24.3 schema: `documentKeyHash`, `availability`, `targetId`, source IDs/offsets/hashes, `proposedKind` and `questionHash`. No unexpected receipt keys were dropped in this run. The sidecar captured an earlier `insufficient_step_detail` replan that recovered normally, as well as the final review-quotation failure. Those are additional diagnostic observations, not a substitute for the original independent score.

Polling still cannot guarantee observation of every short-lived internal state. Matching the final decision improves this run's endpoint coverage; it does not turn passive snapshots into a full model-response audit. No original evaluation file was changed to increase capture or to make the run pass.

## Retention and cleanup

The original `replay.mjs` recomputed every saved decision and confirmed all 11 operator actions were derived from the actual cue, with only `我完成了` afterwards. Results remain unmodified in `results-regression-0243`; replay output is in `replay-regression-0243.json`. The passive trace and coverage summary are kept separately in `diagnostics-regression-0243`.

The candidate used a separate release/bridge directory, dynamically allocated ports and a fresh temporary profile. A live read of the isolated Harness environment identified that profile for later cleanup. After the run, no matching Harness or browser process remained, the sidecar had exited, and only that profile was removed. No parallel test's files, production broker, real browser or PBMS page were touched. Private logs, tokens and browser-profile contents are excluded from retained evidence.

The next engineering question is how to produce a grounded, executable final review and clear safe endpoint. This record does not authorise rewriting the frozen result or counting correct field state as an end-to-end pass.
