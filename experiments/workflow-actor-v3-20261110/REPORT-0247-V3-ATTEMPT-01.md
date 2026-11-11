# 0.24.7 / actor protocol v3 — attempt 01

The only authorized formal run stopped with **no automatic actionable cue** after seven synthetic actions. The API error did not escape into the runner, but the workflow remained incomplete. Both original and v3 replays reproduced this same failed result.

## Artifact and protocol

Product 0.24.7 used source 9bff92885b06c95b2738cb631ad36089e1b6bc4c, archive SHA-256 7d749c13902f3c8308bb0ff88a95ec33ca997cc580a94066b384f40e6cf07455 and host SHA-256 f7b516a5997ac2dc6cb1415829c15c2d603c3f5f194b9bc0e175585468075a28.

The actor freeze remained 3bee4af2addc2ac26316429e342f1666f43f731df63553d2ff0da9ebabc8f946. The original task, guide, facts, scorer and initial fixture state were unchanged, as were all 13 original files, 13 v2 files and 14 v3 files. A fresh isolated release, Harness, bridge and disposable browser profile were used. The formal run did not preload the DOM wiring check's state or inject its test cue.

The initial task was supplied once. Subsequent utterances were only “我完成了”. No additional recovery hint, time/turn limit or second formal run was added. All older failures remain unchanged.

## Observed result

| Measure | Result |
|---|---:|
| Scored observations / performed actions | 8 / 7 |
| Reading actions | 0 |
| Task values matching the independent scorer | 5 / 7 |
| Completion-message responses returned | 7 / 7 |
| Intent / guidance / schema-repair / fact-check calls | 0 / 8 / 1 / 0 |
| Total recorded model calls | 9 |
| Passive samples / read errors | 423 / 0 |
| Submit actions and server submissions | 0 |

The final independent observation was the contact/details page. The time slot and setup description were still empty; the precompleted contact remained preserved. Custom verification had not been performed.

The retained row had no step, no pending question and status ready. Its reply was still the preceding instruction, “点击「继续填写现场安排」。” The original scorer therefore stopped for lack of an automatic actionable cue, and v3 returned the same judgment. No reading-progress decision was reached.

The frozen row and passive snapshot schemas did not retain continuationHold or a dedicated hold banner. Consequently this record cannot verify whether that field was set or which recovery message the actual UI displayed. It establishes that the runner received no API exception and had no next cue, rather than proving that a recovery UI was absent.

## New safe diagnostics identify the failure stage

The fixed scalar trace captured request 8:

1. Attempt 0 completed its stream with finishKind stop, then failed validation with GUIDANCE_MODE.
2. The existing repair prompt was prepared and attempt 1 was dispatched.
3. Attempt 1 failed in stream_end / provider_stream, with exceptionKind unknown and no finishKind or HTTP status recorded.

The last stage wraps collection of call.stream output. The failure occurred before session_response and the second validation. It therefore does not demonstrate that a repaired JSON response failed schema validation. A specific transport error, missing terminal event or other stream exception cannot be distinguished from the retained fixed metadata. The validator's internal 502 status is not an observed task-message API failure in this attempt.

[FINAL-REQUEST-0247-V3.json](FINAL-REQUEST-0247-V3.json) preserves all 24 fixed-stage receipts for the final request. They are events, not 24 model calls. The source mapping was checked against the exact frozen product commit; no raw model response, provider configuration or shared session was read.

The full model-call count is **9**. The last active snapshot stopped before repair dispatch and showed 8; the maximum observed counters and the final snapshot both show guidance 8 plus repair 1. This report uses those complete counters rather than the earlier last-active value. factCheck remained 0, so no fact-check runtime effectiveness follows from this run.

## Replay, preservation and limits

Both unchanged original and frozen v3 full replays passed their consistency checks, with eight observations, seven actions, zero reads, complete false and zero submissions. Original/v3 score disagreement observations were empty. Replay success verifies the retained failure; it is not task success.

The new sidecar addition only collected the fixed guidance fields declared by the source: host-session/request ID, attempt, dispatch flag, stage, operation, outcome, known finish/code classifications and numeric HTTP status. It preserved the previous safe fact-check fields. It collected no raw text, arbitrary error message or response shape, and made no action or model call. Two pure checks verified filtering and that multiple stage events do not inflate model-call counters. Polling can still miss transient events or events evicted from the ring; absent events alone are not proof that nothing happened.

[RESULT-0247-V3-ATTEMPT-01.json](RESULT-0247-V3-ATTEMPT-01.json) records the artifact identities, counts, final state, evidence hashes, replay and cleanup. Original synthetic decisions, actions, utterances and summary are retained. Private machine provenance and original passive records remain locally preserved and excluded from publication.

All run-owned processes exited, the isolated bridge disappeared and only this run's temporary browser directory was removed. No production page or hidden workflow was used. The incomplete task was retained without another run, extra hint or protocol change. No successful complete workflow, reading sequence or user-satisfaction result is claimed.

## Appended clarification: call-entry counts versus provider invocations

The retained modelCalls values are unchanged: guidance 8, repair 1, total 9. In this product version, these counters increment before call.stream is invoked. Likewise, the fixed trace sets dispatched:true immediately before entering that call. They therefore establish **nine application call-entry attempts**, not nine independently verified provider invocations.

The final repair entry is recorded, but the retained trace does not establish that the SDK accepted it or that the provider was invoked. This qualification also applies to the earlier wording “repair dispatch” and to repairDispatchObserved in the safe-trace summary: those refer to the application's marker, not confirmed upstream dispatch. The original counters, receipts and outcomes are preserved without alteration.

The original run attested the product archive/host/package and isolated Harness process identity, but did not retain an execution-time hash/version attestation of the Harness CLI or ctx.llm implementation. A later inspection or standalone SDK probe must be distinguished from proof of the exact implementation loaded in this past run. The observed stream-stage failure and its unknown specific cause remain the retained result pending such evidence.
