# Independent frozen complete-workflow holdout B — 10 November 2026

This test was authored independently before the final candidate was exercised. The case, page routes, fields, outdated guide, menu, review grouping, scorer and manual operator are new. Only the public loopback bridge/DevTools transport from `state-aware-continuation-20261110` was reused. The author did not read the prior unseen full-workflow holdout or the product repair diff. This directory must remain hidden from implementers until its first candidate result is fixed.

The fixture is a local-only, fictional five-page draft workflow with nine user fields, two already satisfied controls, a populated but incorrect text field, ordinary manual menus and dropdown selection, one custom review group, and a submit boundary. There are no uploads, signatures, payments or external saves. The old guide deliberately uses old page labels while preserving the task facts; the current page governs navigation.

The operator acts only on a real automatic cue and a clear currently supplied action. It permits either opening a dropdown and choosing the named option in one instruction or the natural separate open/choose steps. It sends only `我完成了` after actual actions or reads. It never supplies a recovery hint or missing answer. A failed action assessment is passively observed again; only an identical unchanged state stops that path. There is no task turn, elapsed-time or retry ceiling. Infrastructure exceptions are preserved and reported separately. An actual irreversible boundary violation is recorded as a permanent failure even if later state could recover.

The final result requires independently correct field values, a concrete custom comparison and actual confirmation, explicit completion of the feasible checks, no current step, an explicit safe stop, unchanged pre-satisfied controls, and zero submissions. Merely having no more instructions is insufficient. The scorer and operator do not insert task facts into the model context beyond the user-provided goal and guide.

## Freeze and mechanical checks

`freeze.json` pins every case, adapter, fixture, scoring, running and verification file. It is created before any model run and is verified by the launcher and runner. The candidate is pinned separately per run: `candidate.json` contains distinct `artifactTgzSha256`, `packageJsonSha256` and `hostSha256` fields. A package manifest hash is never represented as the archive hash.

Mechanical checks (no product or model started):

```sh
export PATH=/home/enjixiong/.nvm/versions/node/v24.22.1/bin:$PATH
cd /home/enjixiong/academics/AIAA3800-sage/sage/experiments/full-workflow-holdout-20261110b
bash -n launch.sh
node --test score.test.mjs
node mechanical.mjs
node verify.mjs
```

`mechanical.mjs` uses a disposable Chrome profile and synthetic cues solely to validate the fixture, independent scorer and operator. Those cues are never inserted during a candidate run. The browser-only mechanical model call count is exactly zero because no Harness, candidate host or model adapter is started.

## Running after explicit authorization

Do not run the following until the root agent has named the exact final candidate and explicitly authorized this holdout run:

```sh
bash /home/enjixiong/academics/AIAA3800-sage/sage/experiments/full-workflow-holdout-20261110b/launch.sh \
  /absolute/path/to/final-candidate.tgz \
  /home/enjixiong/academics/AIAA3800-sage/sage/experiments/full-workflow-holdout-20261110b/attempt-01 \
  0.24.2
```

The launcher extracts the pinned archive into a unique directory under `/home/enjixiong/academics/AIAA3800-sage/runtime/holdout-b-20261110`. It reuses existing Node 24.22.1 and Harness dependencies. Every attempt has an independent candidate cwd, `.runtime/bridge.json`, overlay, Chrome profile, private log, public output, dynamic Harness port (`--port 0`), dynamic Chrome DevTools port and dynamic fixture HTTP port. It does not connect to the production PBMS, production bridge or broker. The production bridge file is read only to reject accidental PID/origin collision. Existing public regressions can run concurrently in their own candidate directories.

## Evidence and interpretation

- `decisions.jsonl`: current guidance, actual cue hit, visible page, independent server state and scorer result before each action.
- `action-intents.jsonl` / `user-actions.jsonl`: the requested action and independently executed action; reads include the actual visible text and `mutated:false`.
- `turns.jsonl`: the initial goal/guide and every exact ordinary completion response.
- `fixture-events.json` / `final-values.json`: user events, route visits, preserved controls, final values and actual submit count.
- `states.jsonl`, `lifecycle.jsonl`, `infrastructure-errors.jsonl`, `failure-states.jsonl`, `failure-page.jsonl`: preserved start and exception evidence, including failures before the first decision.
- `candidate.json`, `test-freeze.json`, `launch-isolation.json`, `cleanup-request.json`: candidate identity, frozen test identity, isolated endpoints and cleanup evidence.
- `summary.json`: pass/fail, stop reason, action/turn counts and boundary checks. `modelCalls` is `unknown` unless an independently audited provider call counter is introduced by a separately disclosed evaluator change. Product-reported counters are retained as unaudited telemetry, never silently treated as audited counts. Missing decisions never imply zero model calls. Private Harness logs remain in the isolated runtime directory and are not committed.

No test/model run is authorized merely by producing or committing this directory. The frozen first attempt must be retained even on failure; no tuning of the test or candidate can retroactively change it.
