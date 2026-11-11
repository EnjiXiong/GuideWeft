# Public workflow diagnostic 02

The unchanged synthetic evaluator completed one workflow on **0.24.4-diagnostic.2**: 13 observations, 12 actions including one reading action, seven of seven field values correct, the custom confirmation selected, precompleted items preserved, and zero submissions. The original scorer and replay both passed.

This is an engineering diagnostic of the already public case. It is **not a product fix, a successful rerun of the original 0.24.4 binary, an independent holdout, or a user study**. The first failure and all three subsequent development-regression failures remain unchanged.

## Artifact identity

| Artifact | Version / identity |
|---|---|
| Baseline product source | 51542c721c2b7fd78f93c909e55845a2b381614d |
| Original package | 0.24.4; SHA-256 b7e52cb0366fbdac98e75de7d13bfe8913f6b024893a34bf86cfaa7c9cbed154 |
| Original host | SHA-256 4e307eacc1b69b12081e5de8d3cabd98a7b48dcc454176440af5e701d5e47b3b |
| Diagnostic package | 0.24.4-diagnostic.2; SHA-256 5318f6dfc298cb3fd5e82665776a1b032ee88a9a558344eb7fae0a08da659488 |
| Diagnostic host | SHA-256 456e2d962864818b7980ee385f16c965413a7ae2379e092f1aa23ef7bc08871f |

The diagnostic copy adds instrumentation and isolation checks; its package and host bytes differ from the original release. Preparation checks reported 363 software tests and 12 matching pure validation comparisons. Those checks support the intended logging-only design, but do not turn a later successful model trajectory into a repair of the earlier failure.

The installed manifest and host matched the diagnostic archive byte for byte. All 13 frozen evaluator files matched before and after the run. Artifact and output digests are in [RESULT-PUBLIC-WORKFLOW-02.json](RESULT-PUBLIC-WORKFLOW-02.json).

## Startup and procedure

Before inference, the wrapper was pointed at the original frozen launcher to preserve its 1280 × 1100 viewport. The first startup returned exit 126 because the wrapper attempted to execute that non-executable file directly. Harness, Chrome and the runner had not started; model calls were zero. This startup failure was retained separately. Invoking the same unchanged launcher through /bin/bash resolved it. Only one actual workflow ran.

The task, guide, facts, runner, scorer and launcher were unchanged. The operator acted only on an accepted automatic cue, then said “我完成了”. It supplied no extra answers or recovery hints. No task duration or turn limit was added.

The run used a separate Harness, a new disposable Chrome profile and an isolated local synthetic page. A copied passive observer accepted only this diagnostic run's exact paths; its seven constructed tests passed. It only read state, and did not call a model, issue browser actions, or replace the scorer.

## Independent result and model accounting

| Measure | Observed |
|---|---:|
| Original scorer / original replay | Pass / pass |
| Observations / user actions / reading actions | 13 / 12 / 1 |
| Correct expected field values | 7 / 7 |
| Custom confirmation / precompleted items | Confirmed / preserved |
| Submit actions | 0 |
| Guidance model calls / fact-check calls | 15 / 0 |
| Total model calls | 15 |
| Guidance contexts / local final confirmations | 16 / 1 |
| Passive samples / read errors | 928 / 0 |

The sixteenth guidance context returned a local final confirmation and added no model call. The final displayed guidance, current step and pending-question state matched the frozen runner's last decision.

A fact-check count of zero means this run does not validate the fact-checking model's behavior. The independent state score and executable-cue checks are synthetic engineering measures, not participant ratings or satisfaction data.

## Recorded candidate-to-validation chain

The trace contains ten grounding-replan events. Seven preceded raw generation in their contexts and must not be counted as model-generated errors. Three followed a raw candidate and rejected it:

| Context | Raw proposal, minimally summarized | Observed validation |
|---|---|---|
| 11 | Select the still-empty required confirmation, without review items | missing_review_items |
| 12 | Read four items; use translated page text “圆桌讨论” as an expected value | review_expected_not_supplied |
| 13 | Select the confirmation with eight review items | too_many_review_items |

All three returned insufficient_evidence with insufficient_step_detail as the replan reason. The system's existing continuation logic handled these intermediate candidates; the evaluator did not add retries or hints.

The supplied synthetic fact said **“round-table discussion”**, while the page displayed **“圆桌讨论”**. Context 12's rejection concerned exact source grounding, not an absent business fact. Its raw proposal also contained stopBeforeSubmit=true while the required confirmation remained unchecked and invalid. Because this candidate was rejected, the record does not establish how a different candidate would have passed later checks.

The subsequent path was:

1. Context 14 supplied one concrete entry-arrangement comparison grounded in the supplied fact and current page. The accepted cue selected the required checkbox, and a fresh observation showed it checked.
2. Context 15's host prepared-review precheck returned unconfirmed_review **before** the model generated anything. The model then supplied four concrete reading comparisons, used the original expected text “round-table discussion”, and explicitly set stopBeforeSubmit=true. The original operator performed the legitimate reading action and replied “我完成了”.
3. Context 16 took local-prepared-review, with provenance local-confirmed-final-review, preparationBoundary=true, and no next step. It stated that preparation had stopped on the current page without submission.

[COMPLETION-CHAIN-02.json](COMPLETION-CHAIN-02.json) retains only minimal synthetic source support, proposal properties and validation states. It excludes complete raw model responses.

## Limits on the conclusion

No formGap event occurred in this diagnostic run. It did not reproduce the original 0.24.4 generic target/evidence gap, and the original missing raw response has not been reconstructed. This later success cannot establish which branch caused the earlier failure or show that it was fixed.

The accepted final reading cue enumerated **four comparisons**. The independent state scorer found all **seven field values** correct. These are different observations: seven correct values do not establish that all seven were individually reviewed in the final instruction, and neither observation establishes user satisfaction.

The observed contrast with the original 0.24.4 failure is a successful confirmation selection followed by an explicit final reading step and local completion recognition. That contrast describes two trajectories; it does not explain why the model chose them or establish reliability across unseen workflows.

## Replay, publication and cleanup

The four files in [results-public-workflow-02](results-public-workflow-02) are byte-identical outputs of the original synthetic runner: decisions and independent scores, actions, utterances, and summary. They were checked for sensitive named fields, credentials, private filesystem paths and non-loopback URLs. Only synthetic loopback page references remain. Full raw traces, provider settings, bridge material, private logs and machine paths are excluded.

From the repository root, replay the retained evidence without a model or browser:

    node experiments/full-workflow-holdout-20261110/replay.mjs experiments/raw-guidance-diagnostic-20261110/results-public-workflow-02

All isolated run processes exited. Only this run's temporary browser directory was removed, and its bridge disappeared. No production profile, real PBMS page, save or submit action was used. The hidden second workflow was neither read nor run.
