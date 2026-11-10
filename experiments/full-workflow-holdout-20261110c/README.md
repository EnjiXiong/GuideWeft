# Frozen independent complete-workflow holdout C

C is an independently authored, wholly fictional local workflow. Its task facts, page grouping, field names, default values and custom confirmation differ from B. No actual personal, institutional or production data is used. The case and answers are withheld from root and implementers solely to avoid prior exposure. The author did not read the changing product source or A's task, answers or traces. Only published generic transport and reading-progress modules were reused.

The workflow has five page views, nine fields, two pre-satisfied values to preserve, one custom dropdown, an ordinary unsatisfied checkbox, reversible page navigation and one custom review group. It uses no uploads, signatures, payments or external saves. The goal and old guide provide the needed facts once; the goal fits the public 1000 UTF-16-unit contract. Current page names govern navigation. An initially populated wrong value must be corrected.

## Prospective operator and scoring rules

The operator acts only at an independently observed real automatic cue. Explicit current input and choice values are required; expectedObservation, source IDs and hidden answers are not a permission to fill a value. A closed, actually cued dropdown may be opened by a natural field-only selection instruction. That operation records `kind: open`, `selectionMade: false`, actual expanded state and visible option count, separately from the product's original uiAction. It never guesses the option. Explicitly wrong option instructions are refused. Once options are visible, a specific correctly named option is required. Standard associated labels are resolved to their native controls.

Native progress includes page identity, current values, menu state, dropdown expansion and actual visible options. Wording, source/step identifiers, cue movement and stop flags do not create native progress. The actor has no task duration, turn or retry ceiling. It stops a rejected path only on repeated identical native/server/rejection state, or preserves an infrastructure exception. It never adds a recovery hint or answer. After each actual operation it sends only `我完成了`.

The independent scorer checks exact final values, preserved-field changes, concrete custom comparisons, actual custom confirmation, zero Submit, explicit completion and a safe final state with no current step. Forward navigation requires the current page to be correct; ordinary backward navigation remains executable and preserves actual state.

Reading coverage uses the public v3 tracker and DOM observer copied into this freeze. Their source hashes are in `provenance.json`. Actual visible quotes must bind uniquely to stable DOM objects inside the actual cue's region. Changing only wording or source/step IDs earns no new coverage. Different unconfirmed text on the same object may be read. Where no structured reviewItems are supplied, only a literal value/text that is both currently visible and explicitly present in the current instruction may supply the quote; no answer dictionary is used for that binding. The original observer extraction is supplemented with actual dropdown expansion/options in its native-state key. Coverage is confirmed only after the real read and unchanged completion report both succeed and a fresh observation remains compatible.

## Zero-model checks and freeze

```sh
export PATH=/home/enjixiong/.nvm/versions/node/v24.22.1/bin:$PATH
cd /home/enjixiong/academics/AIAA3800-sage/sage/experiments/full-workflow-holdout-20261110c
node --test score.test.mjs actor.test.mjs review-progress.test.mjs
node mechanical.mjs
node verify.mjs
```

The pure tests cover positive/negative input and selection instructions, preserved values, premature navigation and completion, submit protection, unique visible quote binding, failed/stale read receipts and semantic repeat-reading. The browser-only mechanical run validates all five pages, all nine values, an actual backward/forward traversal, current-label cues, manual open without selection, visible-option change, three reads and a rejected same-content read with changed wording/ID. It starts only a disposable local fixture and Chrome, with no SAGE/Harness/provider/model process. Synthetic cues are used only in that mechanical probe, never during candidate evaluation.

`freeze.json` fixes all files before any C candidate run. After freezing, no product outcome or B development result may be used to alter this case, actor, scorer or expected facts. Any future evaluator revision would require a separately named protocol and preserved original result. Candidate identity is separate and has distinct archive, package.json and host hashes.

## Authorized run interface

No C model run is authorized merely by creating or committing this directory. Root must explicitly identify and authorize the final candidate first.

```sh
bash /home/enjixiong/academics/AIAA3800-sage/sage/experiments/full-workflow-holdout-20261110c/launch.sh \
  /absolute/frozen-candidate.tgz /absolute/fresh-output-directory EXACT_VERSION
```

Each launch unpacks into a unique directory under runtime/holdout-c-20261110, uses a fresh candidate cwd/bridge, overlay, Chrome profile and private logs, and allocates all Harness, DevTools and fixture ports dynamically. Existing Harness dependencies and Node 24.22.1 are reused. The production bridge is never connected to; its descriptor may be read only to reject PID/origin collision. Production PBMS/broker is not used.

Every decision retains native state, the original content scorer result, the actor result, actual DOM reading observations and proposed coverage. Every action records original uiAction and actual manual operation separately. Actual read receipts retain performed/reported/freshness status. Initial/start exceptions, terminal state, user turns, final server values and Submit/preserved counters are preserved even when there is no first decision. No missing trace is interpreted as zero model calls. The runner's broad modelCalls field remains unknown; separately captured runtime-accepted stream-entry attempts must be labeled distinctly from HTTP requests or billed calls.
