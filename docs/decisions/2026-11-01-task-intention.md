# Natural-language task changes — 1 November 2026

The 0.11.0 release follows 0.10.0. It addresses a concrete
failure mode: a user can say they want to query an existing application while the
stored goal, answered questions and completed steps still describe a new application.

## Decision path

A free-text message in an active task uses a separate bounded model call with five
outcomes: continue the task, answer only, replace the goal, clarify a possible change,
or stop assistance.
The inputs are the latest user message, the current user-authored goal, the pending
question (if any), and one pending change question. No webpage, guide or assistant
history is passed to this classifier. It has no tools or execution capability.

A replacement goal must be a contiguous literal quote from the latest message,
up to 200 characters. Unknown output fields, invented/paraphrased goals and mixed
actions fail validation. This checks attribution and shape, not semantic certainty.
Explanation questions, hypotheticals and quoted instructions use answer-only; actual
answers to a pending choice and requests to continue the task use follow-up.
The development cases explicitly test these distinctions. No confidence probability
or human intention accuracy is claimed.

Clear replacement rotates the task ID, clears old facts/answers/dialogue and derived
completion/material state, preserves the provided guide for applicability checking,
then reads the current authorized work page again. It does not navigate automatically.
The UI shows the revised goal and a brief clearing notice. Existing element/step IDs
cannot act after the revision. User facts potentially useful to the new task are
conservatively cleared too; selective fact editing still uses the existing history UI.

An ambiguous change holds old action controls and asks one short question in the
existing card/composer. A failed or timed-out classification preserves the goal and
blocks implicit guidance fallback; the user can resend, or Stop and resume the original
task. Exact stop utterances bypass the model. A reported "done" remains a statement,
not an automatic progress event. Explicit completion stays on its existing control.

Answer-only responses cannot produce a task target even if the model supplies one.
Asking what a pending option means preserves the unanswered question and its choices;
it is not recorded as a user fact.

Pending ordinary clarification answers continue the old question. Explicit goal
corrections supersede it. Task ID, revision and pending-question ID checks reject stale
messages. Stop aborts interpretation, and late replies cannot mutate the newer task.
Recording and playback are cancelled through the existing speech path before handling
a submitted message. There is no always-listening or real-microphone test in this work.

## LLM guidance and cost

The guidance model sees the freshly committed goal with cleared old dialogue. An
answer-only policy distinguishes hypothetical/concept questions from task changes;
the validator and task layer suppress any returned task target for those answers. The native card now
displays that answer instead of a generic waiting note. Requirements for creating a
new application must not be carried into a record-query task simply because the
same guide is available or its source ID is valid.

The intention call is capped at 600 output tokens and 25 seconds, with no automatic
retry. Explicit free-text task turns normally add one model call before guidance.
Task start, ordinary button navigation, explicit current-page refresh, page transitions
and choice-button answers skip this extra call. Exact Stop also skips it. This adds
latency for free text; measure the whole request and judge it against avoided wrong
routes/rework rather than assuming fewer clicks always means faster completion.

## Evaluation and remaining scope

Automated tests cover replacement/continuation, pending questions, literal attribution,
unknown fields, timeout, stale identities, cancellation, audio interruption and UI
routing. The actual-model development fixture includes explanations, hypotheticals,
quoted instructions, route replacement, ambiguity/recovery, completion reports and Stop.
It uses the invented resource portal and guide; no real forms are filled or submitted.

This is a bounded task-change interpreter, not a validated general intention model.
Semantic misclassification remains possible even with a literal quote. Selective
natural-language correction/deletion of individual facts, broader task planning,
full document ingestion and independent form-completion verification remain open.
Human efficiency and real voice quality still need separate evaluation. Real microphone
checks wait until the microphone is connected, as requested.
