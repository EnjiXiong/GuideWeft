# Independent visual planning control

This is the task-level control missing from the earlier target-selection study.
Read the bilingual [report](REPORT.md) and the prospectively frozen
[protocol](PROTOCOL.md). The local-only arms decide the next action from the
screenshot, goal, guide, facts and their own history; neither receives a DeepSeek
plan or hidden DOM text. The experiment is separate from the installed SAGE app.

## Published artifacts

- `freeze.json`: hashes of the protocol, runner, prompts, parser, scorer, browser,
  image proposals, fixtures, provider/worker, deployment description and reused
  model adapter, created before formal evaluation.
- `results/attempt1.jsonl`: all 72 formal episodes, including failures.
- `results/attempt1.steps.jsonl`: derived, accepted actions and audit-only control
  hits on invented pages. These labels were never model inputs.
- `results/attempt1.environment.json`: actual run times, warmups and model loading.
- `results/analysis.json`, `results/TABLES.md`, `results/planning-comparison.*`:
  reproducible analysis and figures.
- `results/terminal-audit.json`: post-run, model-free replay checking recorded
  outcomes against reconstructed browser state. It is not a second model run.
- `development-results.json`, `harness-verification.json`: separate development
  failures and model-free positive/negative checks, excluded from primary scores.
- `artifact-manifest.json`: final publication hashes, distinct from pre-run freeze.

No private runtime, credentials, raw model replies, real screenshots, real forms,
recordings or downloaded weights are included.

## Reproduce

Use the versions and pinned upstream/checkpoint hashes in `environment.json`.
The earlier [deployment notes](../task-efficiency-20261101/SETUP_NOTES.md) describe
the reused NF4/BF16 adapter. Models and Python environments live outside Git.
Node 24 and Chrome at `/usr/bin/google-chrome` are required by the browser runner.
The standalone local worker imports no API client and takes no credential path.
The comparison coordinator needs a key solely for the DeepSeek arm and its two
development warmups; that is not a dependency of either scored local-only arm.

From this directory, with task-specific path variables configured:

```bash
python3 freeze.py --verify
"$SAGE_VLX_PYTHON" check_harness.py "$SAGE_NODE"

HF_HUB_OFFLINE=1 TOKENIZERS_PARALLELISM=false \
  "$SAGE_VLX_PYTHON" run.py \
  --credentials "$SAGE_CREDENTIAL_FILE" \
  --upstream "$SAGE_VLX_SOURCE" --checkpoint "$SAGE_VLX_CHECKPOINT" \
  --node "$SAGE_NODE" \
  --output results/reproduction.jsonl \
  --private-dir .runtime/reproduction
```

The key is read from a private file, never supplied as a command-line value.
Use fresh output/private paths; do not overwrite the published attempt, tune
against its failures, or rerun selected cases. `--development` uses only the
separate development task. Keep weights resident, stop unrelated GPU inference
and downloads, and preserve all attempted outcomes. No final submission exists
in the fictional portal.

To reproduce the published analysis without model calls, use Python with NumPy
and Matplotlib (versions in `analysis-environment.json`):

```bash
python3 analyze.py
"$SAGE_VLX_PYTHON" audit_replay.py "$SAGE_NODE"
```

These scripts read `results/attempt1*.jsonl`. Analyze a new attempt in a separate
analysis copy, retaining both result sets and declaring its identity. The replay
uses recorded control hits as post-run audit inputs; the actual model execution
used only proposed image regions and coordinate actions.

The experiment code is frozen. Analysis, replay and reporting files are outside
the pre-run freeze; the statistical endpoints and resampling procedure were fixed
in the protocol. Freeze verification does not claim that all reporting code
existed before evaluation.
