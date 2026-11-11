# 0.24.6 / actor protocol v2 — attempt 01

The only authorized workflow stopped at the first proposed reading step because the frozen v2 observer returned **ambiguous-mixed-text-region**. The original scorer allowed that step. The retained result is an incomplete workflow caused by the evaluator's conservative region rejection; it does not establish that SAGE's proposed reading instruction was wrong.

## Artifact and unchanged protocol

The product was 0.24.6, source 6a49b11bff0f86ba85570b638679f687497293bc, archive SHA-256 41c13977f3e8fd6bd7dff07eab2fb1f5150402647a0eebc04bbb56e686e3c7c2, host SHA-256 af397e41a2917b033033d35d35f4eb92b89a8bc28d5c2685eba3c61bb141b3cb. This package had no raw-guidance diagnostic instrumentation.

The original 13 task/evaluator files and all 13 v2 files were unchanged. The actor freeze SHA-256 remained 2704cea9462f24348c964d7d41e811153376de4a2cc8db3ab68723ebbd192856. The initial goal, guide and facts were supplied once; subsequent utterances were only “我完成了”. No time or turn cap, rescue prompt or second workflow run was added.

A fresh isolated release, Harness, disposable browser profile and synthetic page were used. All previous failures, including both 0.24.5 protocols, remain unchanged. No production page or hidden workflow was accessed.

## Recorded result

| Measure | Result |
|---|---:|
| Scored observations / performed synthetic actions | 11 / 10 |
| Reading actions / successful completion reports | 0 / 10 |
| Correct task fields | 7 / 7 |
| Precompleted controls preserved | Yes |
| Custom verification / final natural endpoint reached | No / No |
| Submit actions | 0 |
| Intent / guidance / schema-repair / fact-check calls | 0 / 11 / 0 / 0 |
| Total recorded model calls | 11 |
| Passive samples / read errors | 659 / 0 |
| Safe fact-check diagnostic receipts observed | 0 |

The independent field scorer found all seven fields correct and the precompleted controls preserved. That state is not equivalent to task completion: the custom verification and final stop-before-Submit confirmation were not reached.

No product API or provider error was recorded. The new fact-check recheck branch was never invoked, so this run supplies no evidence of its runtime effectiveness.

## Why the evaluator stopped

At observation 11, SAGE proposed reading four concrete values under the review-page heading: activity format, attendance, date and time slot. All four exact quotes were independently present in unique stable DOM objects, respectively out:f0, out:f2, out:f3 and out:f4. For example, the quote “到场人数：8” matched its observed object exactly.

The observer also scanned residual text in the heading's wider region. Its mixed-region condition sets an issue when a residual text block contains an already claimed object. That global issue was then applied to the entire read request, even though the four requested objects had been observed unambiguously.

The original scorer consequently returned an admissible reading action, while v2 rejected the action before performing or acknowledging it. This was the first read proposal, with no previously confirmed read coverage. The attempt therefore did not exercise the intended repeated-reading progress comparison.

This diagnosis describes the retained observation and frozen observer code. It does not infer that later product steps would have succeeded. Neither the observer nor the protocol was repaired during this attempt.

## Replay and passive diagnostics

The unchanged v2 replay passed: it independently recomputed every original score, v2 score, action and the terminal failure. It recorded the sole original/v2 disagreement at observation 11. A passing replay means that the failure record is internally reproducible, not that the workflow passed.

The unchanged original replay was also attempted. It failed its score equality assertion at observation 11 because it allowed a read that v2 rejected. This difference is retained explicitly in [replay-0246-original-comparison.json](replay-0246-original-comparison.json); the protocols are not presented as interchangeable.

The separately versioned sidecar only read GET /api/state. Its minimal addition recorded fixed diagnostic fields: host-session scope, check ID, attempt, dispatch flag, outcome, issue, stage and finish category. It deliberately did not collect shape metadata or raw responses. Two pure checks verified that unlisted values are discarded and separate attempts do not alter the product's model-call counters.

[SIDECAR-0246.patch](SIDECAR-0246.patch) and [SIDECAR-0246-RECEIPT.json](SIDECAR-0246-RECEIPT.json) identify that additive change. Product modelCalls were recorded directly; diagnostic receipt counts were never added to the total. The last active passive snapshot matched the terminal frozen decision. Zero receipts here is consistent with the recorded factCheck=0, rather than proof that a checker response would have been valid.

[RESULT-0246-V2-ATTEMPT-01.json](RESULT-0246-V2-ATTEMPT-01.json) records artifact identities, counters, evidence hashes and cleanup. Original synthetic decisions, actions, utterances and summary are retained. Public state traces exclude machine-specific startup and process-binding information; private originals remain locally preserved.

## Cleanup and interpretation

All run-owned processes exited, the isolated bridge disappeared, and only this run's temporary browser directory was removed. No real PBMS value, save or submit was touched.

The actual result remains incomplete. It is a development regression on an already public task, with an identified evaluator limitation. It is neither an unseen-task success nor evidence of human satisfaction, and it does not replace any earlier failed attempt.
