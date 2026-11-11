# 0.24.8 / actor protocol v3 — attempt 01

The single authorized formal run **completed the frozen task and stopped before Submit**. All seven task values matched the independent scorer, custom verification was complete, precompleted items were preserved, and submissions remained zero. Both original and v3 full replays reproduced the successful result.

## Artifact and unchanged task

Product 0.24.8 used source a4da4f78bd9d7135d824944f7472236878637d4f, archive SHA-256 f77810a745d8b256e7b1ea01bac35b0e812cda59d73beff5f7856d9bf105c262 and host SHA-256 0f047e11e8a80e206ef92302e05007f22a217d24952955f41f89884d939b3aa8.

Actor freeze 3bee4af2addc2ac26316429e342f1666f43f731df63553d2ff0da9ebabc8f946 and all 40 original/v2/v3 frozen files were unchanged. The new isolated release, Harness, browser profile and fixture started from the original initial state. The run did not use the separate DOM wiring check's prefilled state or test cue. The goal, guide and facts were supplied once; subsequent utterances were only “我完成了”. No extra hint, second run, time/turn budget or protocol adjustment was added.

## Recorded execution

| Measure | Result |
|---|---:|
| Scored observations / performed actions | 13 / 12 |
| Standalone reading actions | 1 |
| Correct task values | 7 / 7 |
| Custom verification / precompleted items preserved | Yes / Yes |
| Completion-message responses returned | 12 / 12 |
| Intent / guidance / repair / fact-check accepted stream attempts | 0 / 14 / 0 / 0 |
| Total runtime-accepted stream attempts | 14 |
| Passive samples / read errors | 813 / 0 |
| Submit actions and server submissions | 0 |

The custom checkbox instruction first displayed the exact entry arrangement and asked the operator to compare it with the supplied material before checking the control. This was an instruction within the checkbox action, not a separate reading action.

Observation 12 then presented an explicit final read of four items: activity format, activity name, attendance and date. Its stopBeforeSubmit flag was true. The read was performed, the normal completion message returned, and the independent reading ledger confirmed the same observed evidence. The final response stated that preparation should stop there, nothing had been submitted, and the user should not click Submit.

[COMPLETION-CHAIN-0248-V3.json](COMPLETION-CHAIN-0248-V3.json) records this sequence. The final read covered **four items**, not all seven values individually. Independent correctness of all seven fields is distinct from a claim that a human reviewed every value or was satisfied.

## Call semantics and branch coverage

In 0.24.8, modelCalls counts runtime-accepted stream attempts. It does not prove an equal number of HTTP requests or billed calls. Earlier versions counted application entry attempts; their original records and counting clarification remain unchanged and should not be mixed directly with this definition.

The passive maximum counters were guidance 14, repair 0, factCheck 0 and total 14. The safe trace independently contained 14 distinct accepted request/attempt identities, each with a completed stream and finishKind stop. Trace-event counts were not added to modelCalls.

The final acknowledgement used request 15's local_review path without accepting another stream. No failed/cancelled guidance event, SDK entry rejection or continuation hold was captured. Polling still has transient-event coverage limits.

Crucially, this run did **not** invoke a repair attempt or second validation, and it did not invoke the fact checker. It therefore does not establish the runtime effectiveness of those branches or causally attribute this successful run to the repair fix. It also contained only one reading action, so it did not exercise progress across multiple successive reads.

## Runtime evidence and independent replay

The real run had separate before/after fixed-file attestations. Both recorded LLM package 0.2.1-rc.3, Node v24.22.1 and a matching TSX resolution probe to the LLM source entry. The selected file hashes and version/resolution metadata were equal at the two captures:

- dsh: 6f257f2a9334d1e911014b49335a826be782c0e956627532efd32bf388a1c5bb
- LLM source entry: 12863e4b6419825e2600a63110379c5c6bbab18b3a2365ca45645baca5f96db2
- LLM compiled entry: d18d8ae4c8d961e628708c1e4698e09716a0ebb80e55a672e0bde1029bec1155

[runtime-0248-before.json](runtime-0248-before.json), [runtime-0248-after.json](runtime-0248-after.json) and [runtime-0248-comparison.json](runtime-0248-comparison.json) retain the full selected-file metadata. They establish equality at those captures, not an actual CLI import trace, all transitive dependencies, intervening immutability, complete hermetic execution or missing evidence for old runs. The two resolution probes made no model call.

Both unchanged original and frozen v3 replays passed with complete true, 13 observations, 12 actions, one read and zero submissions. Original/v3 score disagreement observations were empty. The same terminal success follows from both scorers on this retained trajectory.

## Preservation and limits

[RESULT-0248-V3-ATTEMPT-01.json](RESULT-0248-V3-ATTEMPT-01.json) records the artifact identities, actual accepted counts, branch coverage, evidence hashes and cleanup. The synthetic decisions, actions, completion messages, reading-confirmation receipt and summary are retained. The sidecar only read state and stored fixed scalar diagnostics; it recorded no raw model response, arbitrary error body, provider settings or shape payload. Private machine provenance and original passive records remain locally preserved and excluded from publication.

All run-owned processes exited, the isolated bridge disappeared, and only this run's temporary browser directory was removed. No production page or hidden workflow was accessed. Every earlier failed attempt remains unchanged.

This is one successful development regression on an already public task. It is not an unseen-task generalization result, a reliability estimate or a human user study, and it supplies no subjective satisfaction data.
