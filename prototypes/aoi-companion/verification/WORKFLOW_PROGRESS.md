# Task progress and continuation

Version 0.29.3 addresses collaborator reports of stale shortage messages during processing, repeated modal work after saving/returning, and alternating attachment instructions. The implementation is shared task-flow logic; it does not name a PBMS route, form field, or account.

## Representation

A task keeps requirement nodes and attributed action events. Requirements have stable keys, object instances when supplied, source references, prerequisite edges (`dependsOn`), and inspection edges (`verifies`). Inspecting a deferred attachment can be deferred in preview, while an independent later check remains actionable. Native input presence is separate from a concrete comparison confirmed by the user. Opening or locating a control does not fill its underlying business fields.

The model proposes an incremental plan and a current requirement key. Validation checks source identities, object-identity reuse, current target references, dependency cycles and unknown keys. The host derives statuses; the model cannot assign completed status. Transitions retain user reports, current native observations, and scoped review evidence. Closing a dialog makes its fields unobserved, not empty. Later contradictions reopen the affected recorded requirement and dependents. The short action context remains bounded, while requirement state is retained for the active task.

The statuses distinguish pending/in-progress work, user-reported actions awaiting result checks, observed native readiness, user-confirmed concrete checks, and unfinished requirements deferred for preview. Procedural Save/Return/Next operations belong to navigation; saving accuracy is inspected through the returned data. Substantive declarations and signatures remain separate outcomes.

## Continuation and preview

A fresh completion report is reconciled before another instruction is chosen. A concrete result check can inspect a reported prerequisite; otherwise confirmation would be required before the very inspection intended to establish it. Inspection links allow one user-confirmed comparison to update its explicitly inspected requirements. Native emptiness/invalidity and file-selection-only evidence still prevent those updates.

An explicit hypothetical continuation preserves deferred requirements as unfinished. It can leave a materials dialog and continue accessible later fields. It cannot certify an actual upload, signature, or submission. Preview ends only after the known non-deferred requirements are handled; returning to actual progress reopens deferred work. The graph distinguishes checking an attachment from merely following it in procedural order. A mixed review can retain an outstanding deferred portion after its independent visible subjects have been checked. A plan's current inspection links must take precedence over historical links in that same validation round.

An unchanged repeated operation triggers reconciliation rather than an indefinite A–B–A cycle. Navigation acknowledgements and newly discovered menus do not count as business progress. This is an evidence-based repeat guard, not a duration, task-step or retry quota.

## Presentation

While a request is being processed, the native HUD shows a processing message instead of a previous evidence-shortage conclusion. Old secondary replies and material warnings are hidden during that request. A compact progress entry opens the active task list with attributed statuses; it does not display internal graph identifiers. Real missing information is still shown after processing finishes.

For normal continuation, the user reports completion of the displayed step. To preview beyond unfinished attachments, an explicit request such as “假装附件都已上传完成，先预览后续” marks them deferred. “返回实际进度” exits preview. Neither phrase uploads files or authorizes submission.

## Validation and limits

470 JavaScript tests and 47 Python checks passed on the Ubuntu desktop. The affected native files compiled. The saved-dialog/attachment regression reached its preview endpoint in 11 actions, with one save, correct later data and no Submit. Deferred files remained actually missing.

The candidate was then frozen before a new equipment-loan workflow was authored and frozen. Its first model run completed 13 user actions; all 8 business values matched the independent DOM oracle, all 13 target cues covered the actual proposed controls, the dialog was opened/saved once, precompleted fields were unchanged, and Submit count remained zero. A concrete final review preceded the preparation boundary. This task was authored by the implementer after product freeze, not by an independent human evaluator.

The exact accepted package was installed as 0.29.3, retaining the existing broker/provider/browser connection. The first real PBMS read encountered an expired login; real saved-dialog and attachment continuation have not yet been reaccepted on this version. No real form was saved, signed, uploaded or submitted in this repair. The prior creation-stage check is retained.

The graph persists for the active task, including page/modal transitions and Stop/continue. Automatic restoration across application or machine restarts is outside this change. Plan discovery and semantic requirement identity still depend on model interpretation; validation is not proof that every applicable requirement was found. A single new synthetic workflow does not establish general success rates, user satisfaction or reduced human task time. Development failures, evaluator limitations, hashes and synthetic traces are preserved in the [experiment report](../../../experiments/progress-repair-20261111/REPORT.md).


## Connection follow-up

Installed 0.29.4 keeps this progress implementation unchanged and adds closed-tab cue cleanup plus explicit original-address recovery. 474 JavaScript checks passed. A disposable-browser replacement-tab test retained the same task/goal/guide and correct target. The equipment-loan case was replayed successfully on 0.29.4; this is a known regression, not a second unseen case. Real re-login exposed a connection protection state, so the broker was restarted and a new Chrome authorization was requested and received. Real PBMS continuation is being rechecked. See the experiment report for the retained failure and scope of the recovery change.


## Existing read-only results and comparison deduplication (0.29.6)

A saved/returned result may be a semantic HTML table row instead of a native input. The fixed reader proves rectangular header alignment, ignores header action columns, reports the actual column captions with presence only, and locates the existing row for a concrete user comparison. Presence is neither requiredness nor correctness. A row cannot authorize click/fill/upload. Duplicate tables, missing headers, merged alignment and editable rows remain excluded or ambiguous.

A document-local revision preserves identical visible contents across framework rerendering and changes on altered contents/structural identity. Record values remain in the page. Changed revisions invalidate stale cues and review evidence, including requirements whose proof came from the changed review. A record is not a server-save receipt; different business objects still require distinct identities.

A read of one native field can be routed to its uniquely declared comparison node when that check verifies only the same field and has only that current field plus task as sources. No status is granted by routing. Only the actual subsequent concrete user confirmation updates the check and inspected field. Multiple comparisons or additional policy/other sources are not merged. This prevents a redundant pending comparison from blocking a field that the user has just checked.

480 JavaScript checks passed. The 11-action saved-dialog/attachment regression passed again. A product-frozen new volunteer-registration run passed 15 actions/cues, all 7 business values, one save, unchanged prefilled entries and zero Submit. A previous fresh workshop failure and later regression failures remain in the experiment report. These engineering observations do not establish arbitrary-site reliability or subjective satisfaction. The final desktop package is 0.29.6; production task restoration and connection/cue evidence are separately recorded without private business values.
