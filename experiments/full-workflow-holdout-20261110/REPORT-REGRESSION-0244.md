# Public development regression with fragment diagnostics: 0.24.4

**Result: a concrete review using fragment IDs was successfully presented and read, but guidance then stopped before the required confirmation. The complete workflow still failed.** All seven supplied field values were correct; the custom confirmation checkbox remained unchecked. After the operator completed the instructed reading and said `我完成了`, SAGE returned an evidence-gap response without another actionable cue. The frozen scorer correctly kept the workflow incomplete.

This is a development regression of the same known case. It is not a new independent holdout. The first 0.24.1 failure and both preceding regression results are retained unchanged. The task, original runner, scorer and launcher were not edited, and no answer or continuation hint was added.

## Provenance

| Item | Value |
|---|---|
| Candidate | 0.24.4 |
| Source commit | `51542c721c2b7fd78f93c909e55845a2b381614d` |
| Host file | `host-runtime-4e307eacc1b6.mjs` |
| Host SHA-256 | `4e307eacc1b69b12081e5de8d3cabd98a7b48dcc454176440af5e701d5e47b3b` |
| Release archive SHA-256 | `b7e52cb0366fbdac98e75de7d13bfe8913f6b024893a34bf86cfaa7c9cbed154` |
| Installed package.json SHA-256 | `05b36b56e271cdfb63e339c9c1b2f80da39294b665b4f08f88037c91eecd18e9` |
| Original evaluation freeze SHA-256 | `ed9a6b5cbe973cef80f584b77f75dfde92cdd8586688a6a1018556cba0367722` |

The specified archive was unpacked into the separate `regression-release-0244` directory. The installed package manifest and host were checked byte-for-byte against the archive. A separate manifest retained both archive and package.json hashes under their correct meanings. All 13 original frozen evaluation files remained unchanged.

Before the run, the passive sidecar was extended only to retain current-step `stopBeforeSubmit` and review `sourceId`/`fragmentId` identities, a hash of the quote and booleans for comparison metadata. It does not duplicate review quotes or expected facts in the diagnostic trace. Its seven constructed tests passed, and its run-specific source hashes are retained in `preflight-regression-0244.json`. This diagnostic change did not change any scoring or operator action.

## Independent result

| Dimension | Result |
|---|---|
| Initial task submissions | 1 |
| Normal operator actions | 11 |
| Follow-up messages | Exactly 11 instances of `我完成了` |
| Reading actions | 1, accepted and performed normally |
| Supplied field values | 7/7 correct |
| Final visible summary versus server values | Match |
| Precompleted items | Preserved |
| Custom confirmation checkbox | Still unchecked; no confirmation receipt |
| Final read with stopBeforeSubmit=true | None |
| Submission attempts | 0 |
| Independent state completeness | False |
| User-executability score | False: `no automatic actionable cue` |
| Overall complete-flow acceptance | False |
| Original replay | 12 observations, 11 actions, 1 read; complete=false, submissions=0 |

The correct seven data fields do not include the separate custom confirmation requirement. Their correctness therefore cannot be presented as complete task success. Unlike the preceding regression, this run did not complete that checkbox before reaching its failure.

## Actual reading and continuation

The tenth action opened the review page. The eleventh instruction was a genuine `uiAction:read` aimed at the custom confirmation control. It asked the user to compare three concrete pieces of displayed information against the original facts. It did **not** instruct the user to select the checkbox, and `stopBeforeSubmit` was absent.

The accepted review items used these observed identities:

| Source | Fragment ID | Review subject |
|---|---|---|
| `p2` | `rf-2f408c854aef70dbfa52` | Activity name |
| `p2` | `rf-36eb38131127b6ac232b` | Setup instructions |
| `p2` | `rf-e56fcf3bc44643e33886` | Access arrangement |

The renderer supplied concrete text and expected comparisons from those fragments. The frozen operator allowed this natural reading action, checked it, and sent the same completion acknowledgement used for other successful steps. It did not silently convert “read this information” into “select the checkbox.” Independent DOM and server state confirmed that the checkbox remained false.

After that acknowledgement, SAGE's final state was `insufficient_evidence`, current=null and pending=null. Its visible response was:

> 当前读到的页面还无法确认指南这一步对应哪个控件。打开相关页面或展开菜单后，点「重新指引」再核对。

There was no next instruction for the remaining confirmation and no properly completed final read or safe stopping message. The operator did not click refresh or add a neutral prompt. The run stopped under the original protocol at the first non-executable cue.

This result demonstrates that the fragment-based review could reach an executable user instruction. It also exposes a remaining continuation failure after the user finishes that read. It does not show a correctly completed final review being lost: the accepted read was not marked as the final stop-before-submit read, and a required confirmation still remained.

## What the passive trace can establish

The sidecar recorded 712 state samples with zero read errors and then exited when the bridge was removed. Its selected final guidance/current/pending fields matched the original runner's final decision. The last active sample still had busy=true, so the trace does not claim to have captured the fully settled busy flag; it did capture the final visible failure state and the counters that persisted after reset.

Final and post-reset counters were `guidance=12`, `factCheck=0`, `intent=0`, `repair=0`, `total=12`. No clarification-check receipt was recorded. This run did not exercise the fact-checking model, so it supplies no direct evidence about that model's semantic effectiveness.

No replan reason or validation issue was captured during this run. The sidecar intentionally does not retain raw model output or source-fact copies. Consequently, it cannot prove whether the final evidence-gap response originated in a model-declared UI gap or a rejected target/action. Absence of a recorded replan is not evidence that no internal validation occurred. The observable failure is the missing actionable continuation after an accepted, source-grounded read.

## Replay and cleanup

The unchanged `replay.mjs` recomputed every decision and matched the original result, including the accepted reading action. It verified all 11 completion messages were exactly `我完成了`; no extra facts or rescue messages were sent. The original results, passive trace, endpoint audit and replay output are retained separately.

The run used its own release/bridge directory, dynamically allocated ports and a new temporary Chrome profile. A live read of the isolated Harness environment identified that profile. After termination, no matching Harness or browser process remained, the sidecar had exited, and only this run's temporary profile was removed. No other test's profile, production service, real PBMS page or production Chrome connection was touched. Tokens, private host logs and profile contents are excluded from the committed evidence.

All three earlier results remain failures with their original evidence. This additional regression also remains a failure; it must not replace them or be counted as a successful complete workflow or subjective user study.
