# 0.24.6 / actor protocol v3 — attempt 01

The only authorized formal run stopped with **HTTP 502 / MODEL_ERROR** while reporting completion of the entry click. It recorded two actions and reached no reading step or terminal task result. This remains a failed attempt. The available records do not identify the final exception's specific cause.

## Product, protocol and separation from the wiring check

The product remained 0.24.6, source 6a49b11bff0f86ba85570b638679f687497293bc, archive SHA-256 41c13977f3e8fd6bd7dff07eab2fb1f5150402647a0eebc04bbb56e686e3c7c2, host SHA-256 af397e41a2917b033033d35d35f4eb92b89a8bc28d5c2685eba3c61bb141b3cb. It had no raw-guidance diagnostic instrumentation.

The formal runner used actor freeze 3bee4af2addc2ac26316429e342f1666f43f731df63553d2ff0da9ebabc8f946, wrapper commit c3282042349717bf03558bccaa855f30a116f0a4 and generic actor commit 8d7dce549ace04c4b8e18d0ff5bd332d0b0368f6. The original 13 files, all 13 v2 files and all 14 v3 files remained unchanged.

A new release, Harness, browser profile and fixture started from the original initial state. This run did not call the DOM wiring script, preload its recorded values, inject its test cue, or reuse its browser. The goal, guide and supplied facts were provided once; the only later utterance was “我完成了”. No rescue hint, time/turn budget or second formal run was added.

The earlier zero-model wiring acceptance remains a structural check. Its 46 pure-test passes and successful browser bindings do not replace this actual workflow failure. All earlier strict and v2 failures remain unchanged.

## Recorded execution

| Measure | Result |
|---|---:|
| Scored observations / performed synthetic actions | 2 / 2 |
| Reading actions / recorded field-write actions | 0 / 0 |
| Completion-message attempts / successful reports before the exception | 2 / 1 |
| Intent / guidance / schema-repair / fact-check calls | 0 / 3 / 1 / 0 |
| Total recorded model calls | 4 |
| Passive samples / read errors | 176 / 0 |
| Safe fact-check diagnostic receipts observed | 0 |
| Recorded Submit actions | 0 |

The operator opened the menu and clicked the visible service entry. The second action resolved; its usual completion message then received MODEL_ERROR. Both recorded original scores and v3 scores allowed their corresponding action and were identical. The read-binding and progress branches were never exercised in this formal run.

The last independent observation preceded the entry click. No post-entry DOM/server snapshot or terminal summary was produced. The report therefore does not infer the subsequent page's fields or final task state. Real user-data writes were zero because the run used only the disposable synthetic fixture.

## What the existing evidence can and cannot classify

The passive counter sequence was guidance 1, then 2, then 3, followed by repair increasing from 0 to 1. The frozen retry helper dispatches that repair only after an initial validation throws InputError with a GUIDANCE_ code. This supports an inference that the first candidate of the final guidance series was rejected. The actual code was not retained, so JSON syntax, structural schema and evidence/grounding subcategories cannot be separated.

The final MODEL_ERROR is a different, broader signal. The frozen host emits it for an explicit error/aborted finish; the controller also wraps non-InputError exceptions with that code. Transport errors, a stream ending without a terminal result, and other ordinary exceptions can therefore share the same response. A normal second typed GUIDANCE_ rejection would retain its own code. The evidence does **not** establish that the repaired response was itself invalid, or that a provider transport error occurred.

The two known fixed safe error messages were searched only in this run's existing error, run log, host log and passive events; neither was retained. The original bridge constructs its error from the API code and status and discards the API message. The sidecar did not record guidance finish/shape metadata, and the dedicated host log contained no relevant fixed diagnostic markers. No shared session, raw model reply or provider configuration was read to fill this gap.

[ERROR-CLASSIFICATION-0246-V3.json](ERROR-CLASSIFICATION-0246-V3.json) records the observations, source-based inference and remaining uncertainty. The five source files used for classification were checked byte-for-byte against the frozen product commit. No extra model call was made for diagnosis.

## Partial audit, replay and cleanup

The independent partial audit recomputed both original scores, both v3 scores, the two actions and the unchanged goal/guide/completion messages. Original/v3 disagreement observations were empty. This is a partial record audit, not a successful complete replay.

Both unchanged original and frozen v3 full replays were attempted and failed with ENOENT for summary.json. The API exception happened before the runner could write that file; no replacement summary was fabricated. The two unavailable-replay receipts and [partial-audit-0246-v3.json](partial-audit-0246-v3.json) retain this distinction.

The additive sidecar only read GET /api/state. Its capture logic was unchanged from the 0.24.6 / v2 sidecar; only the three isolation path guards were adapted. It collected fixed fact-check receipt fields, not shape payloads or raw responses. Product modelCalls were recorded directly, with no duplicate counting from diagnostics. Its last snapshot matched the last recorded pre-error decision, which does not establish a terminal workflow state.

One preparation-only path-occurrence assertion was corrected before any workflow or model started; that setup receipt is retained separately. It did not trigger a second formal attempt.

[RESULT-0246-V3-ATTEMPT-01.json](RESULT-0246-V3-ATTEMPT-01.json) records artifact identities, counters, evidence hashes and cleanup. Original synthetic decisions, actions, utterance attempts and the sanitized error remain unchanged. Private provenance and original sidecar records remain locally preserved and excluded from publication.

All run-owned processes exited, the isolated bridge disappeared and only this run's temporary browser directory was removed. No production page or hidden workflow was accessed. No full task completion, runtime fact-check effectiveness, successful v3 reading sequence or user-satisfaction result follows from this interrupted run.
