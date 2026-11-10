# Requirement progress and continuation: desktop validation

Recorded 11 November 2026 (Asia/Singapore). Candidate: **0.29.3**.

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

After login, check read-only continuation and the native progress panel on the real current record. Collaborator testing is still needed to establish whether the new labels and continuation feel clearer, particularly when a real upload receipt or signature is inaccessible. Actual file content and handwritten confirmation remain user-owned. A stable-version comparison should measure correct task completion, unnecessary repeated work, elapsed human task time and a short satisfaction measure. No numerical effect or subjective improvement is claimed here.
