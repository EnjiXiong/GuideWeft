Read-only audit of frozen 0.24.4 (`51542c721c2b7fd78f93c909e55845a2b381614d`). The table lists source-proven branches, not a claim that any one of them caused the public failure. The original run's final raw candidate is still unavailable to this author.

`formGap` normalizes several different conditions to the same `insufficient_evidence`, null step and generic inability-to-locate message. Some conditions represent actual page uncertainty; others represent a structured action/citation problem while the target is already present. They are not currently distinguished in the public result.

| Original form-guidance.mjs line | Trigger | What is known without the lost raw candidate |
|---|---|---|
| 238 | Raw `uiGap` is unseen/ambiguous | The model itself declared a gap; this is not proof of a validator mismatch. |
| 241 | Action wording in summary with no step | A grounded step was omitted, or the model truly lacks a supported target. |
| 245 | Insufficient-evidence status plus actionable summary/target | The candidate's status and action structure conflict. |
| 253 | Target absent, disabled, or omitted from step source IDs | This combines page availability with citation metadata; replay can distinguish them. |
| 254 | Target is marked ambiguous | The observed target's identity is not unique. |
| 256 | Open action on an already selected/expanded target | The target exists, but the requested state is already present. |
| 265 | Invalid/inapplicable menuMatch | The candidate's navigation metadata is inconsistent with current evidence. |
| 303 | Action unsupported for the current widget | The target can exist; the requested action is unsupported or misspecified. |

The diagnostic copy records the original line and predicate plus the contemporaneous raw input and selected evidence. All eight original branch predicates are preserved; no catch-all fallback or new replan is installed. Host target revalidation failure is recorded separately from these grounding branches. The schema-repair pass remains separately counted and recorded.

A minimal correction should be chosen only after actual raw evidence identifies the branch. If a witnessed failure is an unsupported action or omitted citation on a uniquely observed valid target, a specific validation/replan issue could request a fresh grounded candidate through the existing same-state no-progress guard; it should not coerce an ambiguous verb or execute anything. If a witnessed branch is an already-open target, the existing already-satisfied continuation mechanism may be appropriate. A model-declared gap, missing/disabled/ambiguous target or uncertain browser dispatch must not be treated as a successful manual step. No such product correction has been made here.

Reading a confirmation checkbox is not evidence that it was selected. Fragment selection does not establish semantic correctness or a final stop. Any later correction must retain the original goal, concrete final read, user completion, fresh page identity, coverage, native-field and unresolved-business guards. An added diagnostic run would be development evidence only and cannot replace the original failure or serve as independent generalization evidence.
