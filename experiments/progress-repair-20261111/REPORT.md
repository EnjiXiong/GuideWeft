# Requirement progress and continuation: desktop validation

Recorded 11 November 2026 (Asia/Singapore). Progress candidate: **0.29.3**. Latest validated/installed candidate: **0.29.6**. Earlier versions and failures are retained below.

The collaborator reported stale shortage messages during processing, repeated work after saving a dialog, and alternating attachment instructions. The repair introduces a task-local requirement graph and attributed events. This report separates software checks, development regressions, a new complete synthetic workflow, and production deployment. These are engineering observations, not participant-study results or a success-rate estimate.

## Method and implementation

The model proposes requirements with stable keys, sources, prerequisites and inspection links. The host validates the plan and derives progress from current native state, user action reports and concrete content comparisons. Closing a dialog does not erase its requirements. A navigation acknowledgement does not certify that the underlying business work was saved. A current contradiction reopens affected requirements. The bounded recent-action context is separate from the retained requirement state.

Explicit hypothetical continuation marks unfinished materials as deferred. It permits accessible later work while preserving the distinction between a preview and a completed application. Inspection links distinguish attachment checks from later independent checks. Mixed final checks retain their deferred portion after the visible portion has been checked. Repeated operations with unchanged business progress trigger reconciliation; this adds no task duration, step or retry quota.

The native HUD presents a processing message while busy and exposes an attributed progress list. It does not present a stale evidence-shortage conclusion as ongoing reasoning. Native presence, user-reported action and user-confirmed content checks have different labels.

Implementation details and boundaries are in [WORKFLOW_PROGRESS.md](../../prototypes/aoi-companion/verification/WORKFLOW_PROGRESS.md).

## Software checks

- 470 JavaScript tests passed, with zero failures or skips. This includes one nested test, hence 469 top-level entries in the TAP log.
- 47 Python checks passed. The affected native files also compiled successfully.
- The immutable host build and packed candidate were used for the browser runs. The [candidate freeze](results/accepted-candidate-freeze.json) records package, host and source hashes.

The [software receipt](results/software-checks.json) records counts and private raw-log hashes. These checks cover absent versus empty fields, retained progress beyond the short action history, dependency invalidation, different object instances, action/result separation, prefilled controls, concrete saved-result checks, file-selection-only evidence, hypothetical preview and unchanged A–B–A suggestions. They do not establish semantic correctness on arbitrary websites.

## Development regression

The known regression is a training application with a saved dialog, two attachment requirements, a later acceptance date and a final review. A separate DOM actor enters the supplied values and reports “我完成了”. At the first upload instruction it explicitly asks to pretend both attachments are complete and preview later steps. It never uploads a file or clicks Submit.

On 0.29.3 the run reached the preview endpoint after **11 actions** (10 DOM/read operations plus the explicit preview request). Purpose, participant count and acceptance date matched the independent business state. The dialog was saved **once**. Both attachments remained actually unuploaded and deferred. Submit count was **zero**. See the [result](results/save-return-preview-0293/summary.json), [decisions](results/save-return-preview-0293/decisions.jsonl) and [actor](save-return-preview.mjs).

Earlier development failures were retained. They exposed source validation, prefilled-state reconciliation, saved-result dependency deadlocks, premature preview termination, attachment inspection links, procedural versus substantive confirmation, and stale plan fields overwriting a same-turn update. One early fixture had invalid JavaScript; another run encountered an actor that did not support a valid locate action. Those two outcomes are evaluator limitations, not product failures. The [index](results/index.json) preserves all 14 development-run summaries, including the passing run; retries of these cases are not held-out evidence.

## New complete workflow after freezing the product

After the accepted regression, the product was frozen. A new equipment-loan application, task, actor and criteria were then authored and frozen before their first model call. A zero-model preflight checked fixture transitions and reset the page before evaluation. The same implementer authored this task: it is a new workflow after product freeze, not an independently authored benchmark. No product change was made in response to this workflow.

The application includes two precompleted items, a device/quantity/purpose dialog, a saved summary, pickup arrangements, two dates and a final review. The actor follows SAGE's grounded instructions and sends only the original task plus ordinary completion reports. It uses DOM business keys and values rather than SAGE evidence IDs or graph statuses to score fields. It also checks that each visible cue covers the proposed actual control. Neither the model nor the task graph can set the independent business-state counters.

The **first model run passed**:

| Criterion | Observation |
|---|---|
| Final business values | All 8 matched the task oracle |
| Consecutive user actions | 13, followed by the preparation boundary |
| Visible target cues | 13/13 covered the proposed control |
| Device dialog | Opened once; saved once |
| Precompleted items | Zero modification events |
| Final review | Concrete read acknowledged before ending |
| Submit | Zero clicks |

The [task and criteria](loan-holdout/task.json), [fixture](loan-holdout/fixture.html), [actor and scoring rules](loan-holdout/run.mjs), [evaluator freeze](loan-holdout/freeze.json), [result](results/loan-holdout-0293/summary.json) and [full synthetic decisions](results/loan-holdout-0293/decisions.jsonl) are retained. The result supports continuation on this additional workflow; it does not demonstrate unrestricted generalization, faster human performance or user satisfaction.

## Production desktop

The exact accepted package was installed on Ubuntu as 0.29.3. The old task and guide were backed up and restored. The broker, provider and browser connection identities remained unchanged across application replacement; no new Allow was requested. This is an application-restart observation, not a promise about browser or machine restarts.

The first production read found PBMS requesting re-login and correctly located its current login control. Authentication is user-owned. This is not a live acceptance of the saved-dialog or attachment sequence. Real PBMS was not filled, saved, signed, uploaded to or submitted during this repair. The prior creation-stage check remains valid and is not classified as skipped.

The requirement graph is retained within the active task and survives page/modal transitions and Stop/continue. It is not yet an automatic durable checkpoint across whole application or computer restarts. Raw production state and page records remain private on the desktop; only synthetic trajectories and sanitized deployment observations belong in this repository.

## Remaining evaluation

The later sections record the completed login and read-only existing-record check. Collaborator testing is still needed to establish whether the new labels and continuation feel clearer, particularly when a real upload receipt or signature is inaccessible. Actual file content and handwritten confirmation remain user-owned. A stable-version comparison should measure correct task completion, unnecessary repeated work, elapsed human task time and a short satisfaction measure. No numerical effect or subjective improvement is claimed here.


## Login/tab recovery follow-up: 0.29.4

After the user logged back into real PBMS, the original page binding was missing and recovery encountered the broker's uncertain-operation guard. This real failure is retained. Code inspection identified a relevant path: old cue cleanup could dispatch JavaScript to a closed page. The failure message alone does not identify the exact upstream request that originally set the guard.

0.29.4 lists live pages before cue removal and sends no cleanup when the old document is gone. An explicit re-observation can adopt the unique originally requested URL after login replaces its tab; a redirect observed along the way does not replace that original address. It does not navigate to recreate a missing page or choose a different record. Passive polling still reports missing ownership rather than silently adopting another tab. Uncertain dispatched operations remain protected; the patch does not disable or clear that guard.

Four added carrier checks pass, and the full suite passes **474 tests**. An initial variant that silently rebound during ordinary selection violated an existing test and was rejected before installation. In the corrected version, an actual disposable-browser check closed the old cued tab, created a replacement, and recovered the same task ID, goal, guide and target through an explicit refresh, without form writes or submission. See the [recovery result](results/closed-tab-recovery-0294/summary.json) and [driver](closed-tab-recovery.mjs).

Only package metadata and lib/chrome-carrier.mjs differ among the frozen product sources from 0.29.3; the requirement graph, guidance and native UI are unchanged. The already disclosed equipment-loan task was replayed on 0.29.4 and again passed all 8 values, 13 cues, one save and zero submissions. This second run is a **regression replay**, not another unseen task or independent sample. Its [result](results/loan-regression-0294/summary.json), [trace](results/loan-regression-0294/decisions.jsonl), [candidate manifest](results/candidate-0294.json) and [software receipt](results/software-checks-0294.json) are retained.

The already-protected production connection required a broker restart. This ended the earlier retained connection and required a new Chrome authorization request; it must not be counted as another application-only connection reuse success. 0.29.4 is installed with the original task, guide and five user-origin statement/answer spans restored. The user authorized the new Chrome connection; the read-only recheck subsequently exposed an additional observation gap, described below. No production form was saved, signed, uploaded or submitted.


## Existing records and comparison identity: 0.29.5–0.29.6

The real BR already contained a populated expense row, but SAGE observed only its surrounding controls and proposed Add again. This is a retained production failure: a requirement graph cannot recover data that its page reader omits. The new reader recognizes rectangular read-only records under semantic table headers, including action columns in a header. It exports column captions and presence states and supplies a row-level cue. It does not infer business correctness, server persistence, attachment receipt or approval. Unaligned/ambiguous tables and input grids are excluded.

A document-local random revision changes when the observed record contents or structural identity changes. The values used for that comparison stay in the page; the reader exports only the revision, captions and presence. An identical framework rerender preserves the revision. Changed results invalidate their old cues, review fragments and affected progress proofs. Read-only rows cannot become write/click actions. This is a DOM observation method, not a backend save acknowledgment.

The first new workshop task on 0.29.5 failed after one action. The model had declared a field and its separate comparison but attached the read to the field, leaving the comparison pending as a dependency. 0.29.6 routes that read to a uniquely declared check of the same native field, so the eventual user confirmation updates both through the inspection edge. Routing itself completes nothing. The rule excludes ambiguous checks, different objects, multi-field reads and checks with additional sources. Rule discrepancies and policy confirmation retain their own gates.

The workshop first attempt is therefore **failed held-out evidence**, subsequently used for debugging; later workshop runs are known regressions. An unchanged 0.29.6 replay reached all supplied values, one save and zero duplicate creations, but stopped at outstanding uploads: its initial one-way fixture had no return route after independently reachable later work. The revised fixture adds a return route and preserves the old fixture and result. Its first run failed model-output validation before any action. Rejection prevented execution but reduced availability. These outcomes are not removed from the record or converted into passes.

The original saved-dialog/two-attachment development regression passed again on **0.29.6**: 11 actions, one save, correct later date, a hypothetical endpoint and zero submissions. Both actual uploads remained missing. See [result](results/save-return-preview-0296/summary.json).

## Second fresh complete workflow: volunteer registration

The 0.29.6 product was frozen before a new volunteer-registration task, fixture and actor were authored. That evaluator was separately frozen before its first model call. It uses a precompleted group and declaration, a name/role dialog, a returned read-only table, three scheduling fields and a final table. The independent actor checks actual DOM controls and cue geometry; final scoring uses the fixture's separate business state, not SAGE's completion labels.

The **first run passed**: all **7** supplied/precompleted values matched, **15/15** visible cues covered the proposed actual controls, the dialog opened/saved **once**, precompleted modifications and Submit clicks were **zero**, and both the returned saved row and final contents received concrete reads before the preparation boundary. See [task](volunteer-holdout/task.json), [fixture](volunteer-holdout/fixture.html), [actor](volunteer-holdout/run.mjs), [evaluator freeze](volunteer-holdout/freeze.json), [product freeze](results/accepted-comparison-freeze.json) and [result](results/volunteer-holdout-0296/summary.json).

This is one additional successful synthetic transfer case after a product repair. Across development we also retained a failed fresh workshop case. Tasks were authored by the implementer, models are stochastic, and the cases are not an independent random sample; no general success rate or human usability effect can be inferred. The requested short user study remains a separate activity after stability.

The 0.29.6 suite passed **480 JavaScript checks** with zero failures/skips. The **47** previously run Python checks apply to unchanged native files; they were not counted as newly executed on every patch. [Software receipt](results/software-checks-0296.json).

The production row reader on 0.29.5 restored the original task, 2,832-character original-guide excerpt and five actual user-origin statements, then proposed a concrete read of the existing expense row rather than Add. The actual original record was not modified. Application updates to 0.29.5 and 0.29.6 retained the same broker, provider and browser socket; neither update required another Allow. This does not erase the earlier 0.29.4 broker-restart authorization. Final 0.29.6 restored the same context, proposed the existing-row read, and returned shown:true from the actual cue operation. The native task card was loaded and expanded. The [sanitized deployment receipt](results/deployment-0296.json) records these observations. Actual file uploads, handwritten confirmation and final Submit remain user-owned. No real form was saved, signed, uploaded or submitted during this repair.

The second workshop replay with the return route was stopped by the evaluator because it omitted H1 headings from its observed-control list, while SAGE proposed a grounded read of the visible H1. The original result remains. The next evaluator revision includes H1 and H2; this is an actor correction, not another product change or an unseen case.

With that actor correction, the known workshop regression passed on unchanged 0.29.6: all 9 business values matched, 14/14 cues covered their targets, one dialog open/save, zero duplicate additions or precompleted modifications, and zero Submit. The flow returned from later work to the attachment branch and reached the explicit preview boundary with both materials still actually unfinished. See [result](results/workshop-regression-v3-0296/summary.json), [corrected evaluator](workshop-regression-v3/run.mjs) and the [follow-up index](results/followup-index.json), which also retains every failed attempt and distinguishes product, protocol and actor failures. No additional product change followed the fresh volunteer pass.
