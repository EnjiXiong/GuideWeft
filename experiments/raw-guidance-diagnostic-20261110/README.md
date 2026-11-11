This is a diagnostic-only copy of product commit `51542c721c2b7fd78f93c909e55845a2b381614d` (0.24.4). It is not a new product candidate or an acceptance result. The public 0.24.4 failure remains recorded separately; its missing raw response has not been reconstructed or guessed. The other, still hidden workflow is outside this directory and must not be read or run.

The immutable 0.24.4 package and the frozen public runner/scorer are unchanged. `prepare.py` exports the frozen product into a separate runtime directory, adds logging only to that copy, builds a distinct host module and creates `0.24.4-diagnostic.2`. The instrumentation preserves returned guidance, exceptions, decision branches, retry policy and model calls. Diagnostic startup deliberately fails closed unless explicitly configured for the isolated synthetic launcher.

The JSONL trace records a per-guidance correlation ID, the selected page evidence and task/form context, each normal or schema-repair raw candidate, the validated/grounded result, replan metadata, and the exact original source line at every `formGap` call site. It also distinguishes the fact-check, final target check and local prepared-review stages. It does not create a new HTTP endpoint. Credentials, provider configuration and stream/host logs are not trace payloads.

The diagnostic mode requires the original launcher's direct `browser.*/profile` directory, canonical paths without symlinks, and the exact existing official MCP CLI. It checks the cached browser-state URL at entry and again before each event: a non-loopback page is rejected at entry or stops logging during the call. This is not a fresh browser read and adds no browser operation. The output directory is private (0700), the append-only JSONL is 0600, and no production/private PBMS data may be used. Do not install this package into the production profile.

Verified without model inference: the instrumented copy passes 363 software tests; 12 pure validator variants return the same values or exception properties as frozen 0.24.4. An independent reviewer repeated those comparisons and the isolation negative tests. The verifier starts no browser. Existing software tests may start their own disposable synthetic browser fixtures. `smoke-02.jsonl` contains only stub-input comparisons, not a model workflow. The first diagnostic copy and its failed full-test log are retained: its broker tests could not locate the SDK from the archive path. Copy 02 passed with the existing `SAGE_HARNESS_ROOT` explicitly supplied. No packages or dependencies were installed.

The definitive hashes and paths are in `METADATA.json`. Runtime receipts are under `/home/enjixiong/academics/AIAA3800-sage/runtime/raw-guidance-diagnostic-20261110`; raw trace files are not committed. At preparation completion no actual workflow/model run has occurred.

To repeat the pure comparison, without Chrome or a model:

```bash
/home/enjixiong/.nvm/versions/node/v24.22.1/bin/node /home/enjixiong/academics/AIAA3800-sage/sage/experiments/raw-guidance-diagnostic-20261110/verify-diagnostic.mjs
```

Only after the coordinator authorizes an additional **public synthetic** diagnostic run, the existing frozen runner can be invoked through this wrapper:

```bash
/home/enjixiong/academics/AIAA3800-sage/sage/experiments/raw-guidance-diagnostic-20261110/run-isolated.sh \
  /home/enjixiong/academics/AIAA3800-sage/sage/experiments/full-workflow-holdout-20261110/run.mjs \
  /home/enjixiong/academics/AIAA3800-sage/runtime/raw-guidance-diagnostic-20261110/public-workflow-02
```

That command has not been executed by the preparer. The wrapper reuses the frozen public experiment launcher (`experiments/full-workflow-holdout-20261110/launch.sh`), including its 1280×1100 viewport, new Chrome profile and production-PID exclusion. The initial preparation wrapper pointed to the generic runtime launcher without that viewport; this was corrected before any model run. It does not change the runner, scorer, task or user utterances. `actual-run-02.jsonl` will be a new diagnostic record; it cannot retroactively identify the exact raw candidate from the original failed run. Prefer recovering that original session when narrowly authorized and feasible.
