# 0.24.5 / actor protocol v2 — attempt 01

The only authorized run stopped with **HTTP 502 / FACT_CHECK_SCHEMA** from the product's completion-message API. No terminal scorer outcome was reached. This is a retained failed attempt, not a pass, and it occurred before any reading-progress decision.

The prospectively frozen protocol had already passed 32 no-model checks, including a constructed offline replay. Its freeze SHA-256 is 2704cea9462f24348c964d7d41e811153376de4a2cc8db3ab68723ebbd192856. Those mechanical checks are distinct from this actual workflow result.

## Artifact and scope

The product was unchanged 0.24.5, source b5eec87741d3e3a995b8c6817a7ead1ff07bdd4d, archive SHA-256 73bd8fdffcb598238fb279857b1db44d7047115ef4000a00cd56ee450f9febed, host SHA-256 cfa0d103bac19c1c992ab9892339e69981cce63419567efbf345dd74ab31ce8a. It contained no raw-guidance diagnostic instrumentation.

The original 13 files, task, guide, facts, action implementation and scorer were unchanged. The separate protocol-v2 runner used a fresh isolated release, Harness, disposable browser profile and synthetic page. The sidecar only read state. No extra facts or recovery hints were supplied.

All older strict failures and the separate diagnostic.2 success remain unchanged. No hidden workflow or production page was used.

## Recorded execution

| Measure | Result |
|---|---:|
| Scored observations / performed actions | 3 / 3 |
| Reading actions | 0 |
| Completion-message attempts / successful reports before the exception | 3 / 2 |
| Intent / guidance / schema-repair / fact-check calls | 0 / 4 / 0 / 1 |
| Total recorded model calls | 5 |
| Passive samples / read errors | 265 / 0 |
| Published fact-check receipts | 0 |

The three performed actions opened the menu, entered the service, and selected the requested activity format. The third action completed before the operator sent its usual “我完成了” message. That message returned FACT_CHECK_SCHEMA from POST /api/task/message.

The inherited bridge raised the product's error response. No actor or DOM-observer exception was recorded. The error does not establish a provider transport problem, and the retained records do not identify which schema constraint failed. The sidecar has no raw response, finish metadata or response-structure record.

The last independent decision was captured before the selection action. Although the action call succeeded, no subsequent independent DOM/server score was recorded. The report therefore does not invent post-selection field correctness or later progress. The write was confined to the synthetic fixture; real user-data writes were zero.

## Score and replay evidence

A separate partial audit recomputed all three recorded original scores and all three v2 scores. Every pair was identical and all three planned actions matched their accepted scores. The new read-progress branch was never entered. This attempt consequently supplies no actual end-to-end evidence for the new reading criterion.

The frozen v2 replay was attempted and failed because summary.json does not exist: the API exception occurred before the runner could write a terminal summary. No replacement summary was fabricated. [replay-0245-v2-unavailable.json](replay-0245-v2-unavailable.json) records that limitation; [partial-audit-0245-v2.json](partial-audit-0245-v2.json) is explicitly a partial record audit, not a successful full replay.

[RESULT-0245-V2-ATTEMPT-01.json](RESULT-0245-V2-ATTEMPT-01.json) records the product/protocol identities, complete counters, error classification, evidence hashes and cleanup. The public state trace excludes machine-specific startup and process-binding information. Original decisions, actions, utterance attempts and the sanitized error code remain unchanged.

The single unsuccessful fact-check call proves that the checker path was invoked; it does not validate its semantic effectiveness. No raw model output or provider settings are published, and the missing response is not reconstructed from the displayed state.

## Cleanup and limits

All run-owned processes exited, the isolated bridge disappeared, and only this run's temporary browser directory was removed. Private original provenance and sidecar records remain locally preserved and excluded from publication. No real PBMS save, submit or browser authorization was used.

The product API failure was retained without another model run, extra hint or freeze change. No successful task completion or user-satisfaction result follows from this interrupted attempt.
