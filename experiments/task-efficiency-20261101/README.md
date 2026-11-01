# SAGE efficiency and model comparison

The fixed [protocol](PROTOCOL.md) separates task-intention routing, visual/text
target selection, and document-grounded guidance. It uses invented task contexts
and browser-rendered pages; no participant or private browser data is included.
The production source is SAGE 0.12.0 at
`71d70dcf81ac522b1f39ea2ddd79fc7de317f924`.

## Reproduction

1. Check out the published production source and this experiment directory. The
   `freeze-*.json` manifests identify every primary input/adapter/policy hash.
   Do not regenerate or edit fixtures when reproducing the reported results.
2. Use Node 24 and Python 3.12. For visual inference, create a separate Python
   environment using the exact versions in `environment-vlx.json`. Clone
   [official VLX-Seek](https://github.com/om-ai-lab/VLX-Seek) at the code revision
   in the protocol. Download the pinned
   [official checkpoint](https://huggingface.co/omlab/VLX-Seek-1.5-10B) and verify
   its weight digest. Models/environments belong outside the Git checkout.
3. Supply your own official DeepSeek credential file using the same locally
   configured `sk-…` format as Harness. The runner reads one unique key from it;
   the key is never an argument value or published output. Treat private trace
   directories as private even though these fixtures are synthetic.
4. Stop unrelated downloads/installations and other GPU inference before timing.
   Keep the local model resident, run serially, and retain every failure. Do not
   rerun only unsuccessful or slow trials.

From this directory, set task-specific paths, then run:

```bash
python3 freeze.py intention --verify
python3 freeze.py guidance --verify
python3 freeze.py grounding --verify

node run_intention.mjs "$SAGE_CREDENTIAL_FILE" \
  results/intention-reproduction.jsonl .runtime/intention-reproduction
node run_guidance.mjs "$SAGE_CREDENTIAL_FILE" \
  results/guidance-reproduction.jsonl .runtime/guidance-reproduction

"$SAGE_VLX_PYTHON" run_grounding.py \
  --credentials "$SAGE_CREDENTIAL_FILE" \
  --upstream "$SAGE_VLX_SOURCE" --checkpoint "$SAGE_VLX_CHECKPOINT" \
  --output results/grounding-reproduction.jsonl \
  --private-dir .runtime/grounding-reproduction
```

Use a fresh output/private directory for each declared attempt; the runners refuse
to overwrite existing results. To test installation separately, add `--smoke` to
the grounding command and use separate smoke paths. This only uses `smoke.png`,
never the scored pages. Record any installation adaptations before a formal run.
The released `fixtures/*.png` and candidate boxes are the scored inputs. The
generator and renderer document their construction; rendering under a different
Chrome/font environment can change the stimuli and constitutes a new experiment.

## Analysis and interpretation

`python3 analyze.py --plots` regenerates `results/analysis.json`, `TABLES.md`, and
the SVG/PNG figure from the four published primary/initial JSONL files. It requires
NumPy and Matplotlib; exact analysis versions are in `analysis-environment.json`. The analysis asserts complete paired schedules and retains
invalid/wrong responses in all-request latency. Cluster resampling uses 48 routing
contexts or 24 pages, not 144 nominally independent repeated requests.

Read [run conditions](RUN_PLAN.md) before interpreting latency: the complete first
routing run overlapped package/model downloads; one prospectively declared full
quiet replication supplies the primary routing latency results. Both are retained.
Cloud cache hits and the exact returned model ID are recorded; the provider does
not expose a fixed weight revision. The local deployment uses NF4 language linear
weights on one 16 GB GPU, with BF16 vision modules and SDPA. This is a comparison
of deployed components with different inputs, not a reproduction of the authors'
speed claims or a controlled model-architecture experiment.

Shared candidate proposals have perfect recall by construction. Selection accuracy
does not establish general page detection, autonomous form completion, document
reasoning by VLX-Seek, human efficiency, or real microphone performance. Nothing
in this experiment navigates, fills or submits a real form. The real microphone
tests remain deferred until the hardware is connected.

The protocol's phrase “no target label in the model input” means that the gold
target ID/annotation is withheld. Visible candidate labels and the user's query
are intentionally available to the text arm. Fixtures and expectations were
authored by the implementing agent before evaluation; they were not independently
adjudicated by human annotators. Template coverage and convenience sampling limit
any generalization beyond these component tests.
