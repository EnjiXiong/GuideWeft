# Public development regression — 0.24.5

The unchanged frozen evaluator returned **complete=false**. The form state was complete, but its repeat-reading rule stopped the run before a proposed additional reading action. The original replay reproduced that failure exactly. This result remains a failure under the original protocol.

A content-level audit qualifies the failure label: the stopped proposal targeted the same review heading and unchanged native field state, but asked for three previously unreviewed facts and one previously reviewed fact. It was not an identical-content repeat. The third reading proposal was never executed, so this run cannot establish whether SAGE would subsequently finish.

The four earlier failures and the separate diagnostic.2 success are unchanged. This is one development regression of an already public case, not a new independent holdout or user study.

## Candidate and procedure

| Item | Identity |
|---|---|
| Product version | 0.24.5 |
| Source commit | b5eec87741d3e3a995b8c6817a7ead1ff07bdd4d |
| Archive SHA-256 | 73bd8fdffcb598238fb279857b1db44d7047115ef4000a00cd56ee450f9febed |
| Host SHA-256 | cfa0d103bac19c1c992ab9892339e69981cce63419567efbf345dd74ab31ce8a |
| package.json SHA-256 | c05bb35d4b68959b09835b13c5294101b568de9769fa07d97290ab5c8c106cd6 |

The archive was unpacked into a separate regression release. Its installed host and package manifest matched the archive byte for byte. All 13 frozen evaluator files matched before and after the run.

The original task, facts, guide, runner, scorer and 1280 × 1100 launcher were unchanged. The operator followed accepted cues and replied only “我完成了”. No recovery hint, extra fact, task duration limit or turn limit was added. A separate Harness and disposable Chrome profile served only the synthetic fixture. The original passive sidecar only read state.

This artifact contains no raw-guidance diagnostic instrumentation. The diagnostic environment variables were absent in its actual process. No raw model candidate is available for this run; the report does not reconstruct one from its displayed guidance.

## Original result and complete call counters

| Measure | Recorded result |
|---|---:|
| Original overall scorer | Failed |
| Independent state correctness | 7 / 7 fields; custom confirmation true |
| Precompleted items | Preserved |
| Observations / actions / completed reading actions | 14 / 13 / 2 |
| Submit actions | 0 |
| Intent / guidance / schema-repair / fact-check calls | 0 / 16 / 1 / 0 |
| Total model calls | 17 |
| Original replay recomputation | Passed; retained complete=false |
| Passive samples / read errors | 975 / 0 |

The final user-executability reason was “same read requested again after completed reading”, with repeated=true. This is the original evaluator's label, not a conclusion that the same text was requested twice.

The complete recorded counters agree between the last active state and the elementwise maxima of retained passive snapshots. With factCheck=0, this run supplies no live model evidence for the clarification checker. The passive observer matched the final displayed guidance, current step and pending state. Its last active snapshot still had busy=true during speaking; it is not evidence that a later fully settled state was observed.

## Read identity and native-state audit

| Observation / action | Target and content | Stop marker | Outcome |
|---|---|---|---|
| 11 / 11 | p3, custom-panel: entry-arrangement sentence | Absent | Read and acknowledged |
| 12 / 12 | Required custom confirmation checkbox | Not a reading step | Selected true |
| 13 / 13 | p2, review-title: activity name, date, time slot, setup | Absent | Read and acknowledged |
| 14 / not executed | p2, review-title: activity format, attendance, contact, entry arrangement | stopBeforeSubmit=true | Rejected by the original repeat rule |

The checkbox action occurred between the first and second completed reads. It was not the second reading action that the scorer rejected: the second read was allowed and executed. The stopped proposal came afterward, with no intervening native value change.

Observations 13 and 14 had identical page identity, business-facts revision and native field values. Both showed the custom confirmation selected. Their four review fragments were disjoint, and their quoted contents did not overlap. Across all earlier completed reads, three of observation 14's facts were new; its entry-arrangement sentence had already appeared in observation 11 under another heading/source fragment.

The frozen repeat signature contains view, target key, native values and custom text. It omits review items, fragment identity, quoted content and the stop marker. Consequently, observations 13 and 14 receive the same signature despite the new requested content. This demonstrates a granularity limitation in the frozen criterion. It does not authorize changing the scorer retrospectively or turning this failed run into a pass.

Fragment IDs alone are also insufficient as semantic read identities: the entry-arrangement sentence has different fragment IDs under p3 and p2 even though the sentence is the same. [read-audit-regression-0245.json](read-audit-regression-0245.json) preserves the exact source/fragment identities, text, stop flags, native values, preceding native action and original scores for these observations.

## Interpretation limits

The independent state checks establish correct synthetic field values and zero submissions. They do not establish a successfully completed user interaction: the original operator stopped at observation 14 and did not acknowledge that final proposal.

Conversely, the unchanged scorer's failure label does not establish a system loop on identical content. The record is consistent with reviewing additional facts in batches on one page. Without executing the stopped proposal, eventual completion remains unknown.

The passive trace captured an insufficient_step_detail / reviewItems / missing_review_items replan in two snapshots. Those snapshots are not two proven rejected model candidates; without raw candidates and exact internal event ordering, their causal origin and repetition count are not recoverable. The separate diagnostic.2 trace must not be used as a substitute.

No claims about participant satisfaction, unseen-workflow reliability, or correction of the earlier 0.24.4 generic gap follow from this run.

## Evidence, replay and cleanup

[provenance-regression-0245-public.json](provenance-regression-0245-public.json) records artifact hashes, all counters, original outcome and public output digests. [replay-regression-0245.json](replay-regression-0245.json) records the unchanged replay result. [diagnostics-regression-0245-public.json](diagnostics-regression-0245-public.json) retains state snapshots while excluding startup and process-binding rows containing machine metadata.

The four committed files in results-regression-0245 are unchanged original synthetic decisions/scores, actions, utterances and summary. The original machine-specific provenance and original sidecar files remain locally preserved and excluded from publication; no original result was rewritten.

From the repository root, replay without a model or browser:

    node experiments/full-workflow-holdout-20261110/replay.mjs experiments/full-workflow-holdout-20261110/results-regression-0245

All isolated processes exited, the isolated bridge disappeared, and only this run's temporary browser directory was removed. No production browser, real PBMS page, save or submit action was used. The independent hidden workflow was neither read nor run. No additional model run was performed after the original stop.
