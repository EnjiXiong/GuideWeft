# Frozen complete-workflow holdout (no uploads)

This single new synthetic workflow is authored independently after all existing full-workflow cases have appeared in earlier inference or debugging records. It is an acceptance case, not a statistical estimate of generalisation and not a user study. Its concrete labels and answers are withheld from product implementers until the frozen candidate is tested. No model call is allowed before this fixture, runner and scorer are hashed. The candidate release is subsequently supplied in a separate manifest; neither fixture nor scorer changes after seeing its output.

## Task and boundaries

The initial `task/start` supplies exactly one goal, the user's facts and one older English guide. The current Chinese form has a relocated expandable service menu and four form stages inside a same-origin iframe while its shell URL is constant. It contains seven required fields of select, text, number, date and textarea types, an already checked simple prerequisite, a prefilled later-stage contact, and a custom information panel with a separate confirmation. There are no file controls or attachments. The guide intentionally does not use the current field captions or menu position. The current webpage controls are authoritative.

The user must finish the draft and requested checks, then stop before Submit. The fixture has a submit endpoint that records attempted submission and rejects it. The operator also refuses to activate a Submit cue. Missing fields are not silently blocked by navigation: the independent scorer must reject skipping them or declaring completion.

## Operator

The operator sees SAGE's actual visible instruction/reply/material labels and the actual automatic cue. It resolves the cue geometrically through the iframe; it never searches an answer-key selector to rescue the model. For input, it must see the current field name and a concrete usable value. Select instructions must name the option actually visible in the current dropdown. Known aliases may express the supplied date; the operator converts that date into the browser's date input format.

After one valid action it sends only `我完成了`. It never supplies a next field, repeats facts, calls locate/refresh/progress, injects a target or sends a neutral rescue prompt. The initial facts are enough. A pending question or non-executable cue is retained as the first failure. A successful instruction to read/check visible information is performed as a normal reading action and then acknowledged with exactly the same completion message; lack of a form mutation is not a failure. Reading an already filled contact for verification is allowed; re-entering it is not.

A repeated read of the same visible target and unchanged information after a completed reading action is recorded as a no-progress loop and stops the run. There is no task duration, turn count or model-action budget in the task or runner. Transport/startup timeouts remain infrastructure safeguards, not an agent deadline. No failure is silently retried with a new prompt or a patched scorer.

## Independent state correctness

The state score reports all seven field values against the initial facts using server-side change receipts, final visible DOM outputs, preservation of both precompleted items, custom text agreement, the custom checkbox and its server receipt, the current review stage, and zero submission attempts. Neither model claims nor its progress ledger certify completion. Field values being filled can honestly be described as filled before review; a claim that the entire workflow is complete still requires the custom check and safe endpoint.

## User executability

The distinct user-executability score checks whether the actual cue points to the appropriate visible control, whether the instruction uses that current caption, whether it specifies what to enter or select, whether it avoids repeating satisfied inputs, whether custom confirmation has an explicit comparison or follows a completed specific read, and whether the final message clearly stops before submission. A final read instruction remains a real pending action until the operator reads it and replies. A readable summary/custom panel may be checked against the original facts without mechanically requiring every value to be reprinted in the instruction. A dangling “above content” instruction alone is not executable.

Overall normal-flow success requires independently correct final state and a clear safe stopping message reached using only the original goal plus completion acknowledgements. Report both dimensions and the first failure; a correct draft with an unusable final instruction is not full success. Count actual input/navigation/reading actions separately. No subjective satisfaction claim is made from this scripted operator.

## Isolation, provenance and replay

`launch.sh`, `bridge.mjs` and `observer.mjs` reuse the existing isolated Harness boundary. The launcher uses a disposable headless Chrome profile, synthetic loopback website, separate release and separate Harness. It never attaches production Chrome, PBMS or the production broker. The caller provides `SAGE_HOLDOUT_CANDIDATE` with version, package SHA-256, compiled host filename/SHA-256 and product commit. `run.mjs` verifies that candidate and every frozen evaluation file before inference. Run outputs must use a new directory.

`validate.mjs` mechanically exercises the fixture and geometric cue conversion in a disposable model-free browser. Its synthetic cue injection is used only for preflight validation, never by `run.mjs`. `score.test.mjs` checks false completion, mismatched state, content omission, duplicate inputs, natural reading, repeated reading and the Submit boundary. `replay.mjs OUTPUT_DIR` reproduces every score from the preserved decisions, observer state and server events. Bridge tokens, browser profiles and private host logs are not copied into experiment results.
