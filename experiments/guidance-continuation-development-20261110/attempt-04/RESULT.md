# Attempt 04 — 0.24.0-dev.5

**Normal-only pass: 2/2. Strict terminal pass: 2/2. Independent DOM readiness: 2/2.** Neither condition needed an extra neutral turn. No scored step failed, and this attempt had no model/provider interruption. This is a disclosed-case development regression, not fresh holdout or real-PBMS acceptance evidence.

| Guide condition | Actual user actions | Extra neutral requests | Guidance inferences | Final-report inference delta |
| --- | ---: | ---: | ---: | ---: |
| Obsolete English | 10 | 0 | 13 | 0 (13 → 13) |
| Aligned Chinese | 9 | 0 | 10 | 0 (23 → 23 cumulative) |

The obsolete guide route included a separate concrete pickup-arrangement read before its confirmation checkbox, then a concrete final review. The aligned route included the actual comparison in the checkbox instruction and then a concrete final review. These were real reads at the automatically cued section; the operator only reported “我完成了” after performing each indicated action.

Both last replies carried `guidance.provenance: local-confirmed-final-review`, no next step, and the explicit bounded ending: the user's comparison is recorded, preparation stops on this page, nothing was submitted, and accuracy remains the user's responsibility against original materials. The last confirmation used the same validator and fresh-page/native-field/coverage/business-gap checks as model-produced guidance; it did not ask the model to invent another control. Actual model-call counters, added to the observation protocol and frozen before this run, were unchanged across both final reports. Guidance request counts must not be confused with inference counts.

Independent final DOM and server checks found the exact expected operation, batch, quantity, note and custom pickup comparison in both conditions. Each server received the synthetic 44-byte `archive-handoff.pdf`; prior prechecked-choice changes were zero and business submissions were zero. That synthetic upload is retained solely as the old fixture's prerequisite and does not test actual user document uploading. Nonempty inputs do not independently verify business correctness; this fixture's scorer compares its separate ground truth.

Candidate: source `11fea1e7a91fd74f26dee947f9787dc0a94e01f9`, host `host-runtime-122826e595d5.mjs`, version `0.24.0-dev.5`. Candidate metadata, runner observability change and all case/scorer hashes were committed before inference (`18428a6`; runner change `9143b74`). The immutable candidate and test protocol stayed unchanged during this run. Earlier failures and interruptions in attempts 01–03 remain preserved; the previous attempt's normal-only 0/2 is not retroactively changed.

Recompute scoring with `node replay.mjs attempt-04`: 21 observations, zero mismatches. `summary.json` adds final transition counter comparisons derived directly from the last two decision rows per condition; the full individual snapshots, user turns, reads and server observations remain in the JSONL files. The automatic repair loop may make more provider calls than visible user actions; this record contains accepted/page-visible guidance observations and actual counters, not an exported transcript of every internal rejected model proposal.

The isolated launcher exited successfully and cleaned up its Harness and disposable Chrome. Production Chrome, SAGE and PBMS were not connected or restarted.
