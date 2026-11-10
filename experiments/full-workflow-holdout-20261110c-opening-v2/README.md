# C opening-v2 — prospective evaluator protocol

This version leaves the original C case, guide, answers, page fixture, manual operator, reading behavior and all prior results in their original directory. They are imported read-only and their original freeze is rechecked. The original protocol remains independently reproducible.

The only scoring change is one fixed opening-language predicate: original negation pass OR approved assessOpenInstruction(instruction, current visible target label). It is evaluated inside the unchanged original closed-combobox, real-cue, opening-word, value, preserved-field, submission and final-state conditions. It does not flip a previously computed false score to true. The label is supplied only when the independently observed current DOM page text contains the label of the actual cued field. No choiceDisclosure marker, expectedObservation or hidden answer is used for the language guard.

Old nonnegative instructions retain their old behavior even if the helper rejects them. Thus the helper's quotation/condition restrictions are not newly enforced on the whole operator. Other old language limitations are retained. For C, the normative no-了 completion-report wording was checked separately and does not trigger its old premature-completion rule; a hypothetical 完成了 variant still does. No rule was expanded to repair that independent limitation.

`byte-proof.json` and `RUNTIME-DIFF.patch` document author verification of the actual bytes: exactly one guard replacement and helper import, with enumerated entry/import paths only. The launcher is byte-identical to the baseline. Generic reviewers inspected the helper and fixed recipe method only, not this case or its actual trace. All 126 selected pure tests pass with no skip, and the unchanged browser mechanical probe passes with 19 actions. Both original baseline pure suites also pass (45 total). No candidate/model run has occurred under this protocol at freeze time.

The frozen passive sidecar records only fixed diagnostics/counters from the isolated bridge and before/after fixed-file runtime attestations. It does not enter decisions, actor history or model context. It captures requestId/attempt/stage/operation/outcome/finishKind/validationCode/localCode/sdkCode/exceptionKind/httpStatus only through the fixed contract. Unknown values are null/dropped, continuationHold is presence plus allowlisted code, and raw/message/provider data is excluded. Polling can miss transient events; diagnostic projection counts are not accepted stream attempts. Old B03 event codes that were not recorded remain unavailable.

## Running only after explicit authorization

Use the sidecar with the exact root-authorized candidate and seven arguments:

```sh
node safe-observer.mjs /absolute/candidate.tgz /absolute/this-protocol/attempt-01 VERSION RUN_ID TGZ_SHA256 PACKAGE_JSON_SHA256 HOST_SHA256
```

This invokes the selected launcher once in a fresh isolated cwd/bridge/profile. It does not create a time/turn cap or add user hints. Results and sidecar receipts use separate fresh output directories. Archive, manifest and host hashes are distinct.

After the selected run:

```sh
node replay-selected.mjs /absolute/this-protocol/attempt-01
```

The replay records both baseline and selected scores and the first divergence. Baseline scores on later selected-protocol observations are explicitly counterfactual: the original protocol did not execute that continuation. C additionally recomputes reading coverage receipts; B's inherited reading-key limitation needs the separate actual-content audit and cannot be hidden by a score pass. Original results and any new failed result are retained without reruns or retroactive relabeling.
