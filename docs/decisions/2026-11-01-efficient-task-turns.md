# Efficient task turns — SAGE 0.12.0

The primary change is to avoid spending a classification call on an explicit request
whose meaning can be checked locally. Complex language still uses the configured
tool-free model. This is a conservative hybrid policy, not a general language parser.

## Local and model routes

Local routes cover exact pending-choice labels and deferral, explicit explanation
syntax, explicit `目标改为…`, an ambiguous `换一个`, completion reports and Stop.
Questions or quoted page instructions do not become goal changes. A pending change
blocks old choice shortcuts. Other language goes to the bounded model interpreter.

One-fact updates/deletions are now supported. Explicit quoted forms such as
`把“用途是教学”改为“用途是科研”` and `删除“日期是周三”` use local matching only when
one existing fact matches. The model fallback may identify a current fact ID and a
literal new value. Unknown IDs, paraphrased new values and mixed actions are rejected.
The goal and unrelated facts are retained; old dialogue, questions and derived
completion/material state are cleared. Deleted text is not sent back as a new
guidance question. Ambiguous references require clarification; semantic errors in
the model path remain possible.

A completion report is acknowledged without calling the model or marking a step
complete. The existing explicit completion control still records user confirmation.
This does not introduce independent verification of editable form values.

## Guidance reuse and waiting

An explicit current-step refresh always reads the page again. If the fresh page and
region evidence, goal, guide, user-state revision, pending question, help mode and
confirmed progress match, it may reuse the current guidance for 30 seconds. The
step receives a new identity and targeting still checks the live DOM. Changed
evidence/facts, expiry or Stop prevent reuse. User questions and progress events do
not use this shortcut. No stored coordinates or stale browser commands are replayed.

The default manual cooldown is 250 ms; only one request can be active. Automatic
guidance retains its separate 15-second cooldown. Guidance cancellation/timeout now
releases the request even if an adapter ignores its abort signal, and late results
cannot update a newer task. There are no new automatic provider retries.

Session counters expose actual intent/guidance/schema-repair calls, without prompts,
responses, keys or URLs. These allow latency and call-count measurements through the
same runtime rather than estimating savings from source code.

## Evidence and limits

See [verification](../../prototypes/aoi-companion/verification/EFFICIENCY.md).
The installed development checks establish bounded behavior and call counts. A
separate frozen comparative experiment will measure accuracy, latency and failure
rates; these software checks alone do not establish human task-efficiency gains.
Real microphone/speaker checks remain deferred until the microphone is connected.
