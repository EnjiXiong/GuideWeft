# Prospective SAGE routing and target-selection experiment

Protocol 1, 1 November 2026. Freeze each track's adapter/environment/data hashes
after its separate development smoke tests and before that track's first test request.
Tracks are independent: local-model setup may continue while the frozen routing
track runs. Never change a frozen track's inputs, policy or scorer using its results.
Production baseline: SAGE 0.12.0, commit
`71d70dcf81ac522b1f39ea2ddd79fc7de317f924`.

## Questions and estimands

1. Does the hybrid task-turn policy reduce classification-stage model calls and
   latency while preserving the intended decision on this prospective synthetic set?
2. On a shared candidate set, how do SAGE's DeepSeek text target selector and a
   resident local VLX-Seek visual selector compare in valid target-call accuracy,
   absent-target rejection and response latency?
3. Does the current structured guidance contract handle supported/missing/conflicting
   guide rules and distinguish new applications from record queries on fresh cases?

This is a resource-bounded computational pilot. It does not measure human completion
time, satisfaction, general intention accuracy or the paper's original benchmarks.
“Call accuracy” means a valid allowed target ID (or explicit no-match) agreeing with
the independently encoded fixture target; it is not general autonomous tool-use
success. No live user forms are filled/submitted and no audio is recorded.

## Arms and inputs

**Routing:** 48 prospectively written task contexts, three repeats each, paired arms:
model-only classification with the existing exact Stop shortcut, and SAGE 0.12.0's
hybrid local/model routing. Both arms use the same prompt, schema, facts and model
parameters. Only the classification stage is timed; downstream guidance and UI
rendering are excluded. This isolates the routing policy and is not a claim of
equal end-to-end speedup. The installed development check separately covers the full
page-to-guidance path, unchanged-page reuse and fact-state effects.

**Target selection:** 24 invented rendered pages, two queries per page, three repeats
each. The common candidates are visible UI-region rectangles extracted before model
execution, with no target label in the model input. DeepSeek receives their visible
text, roles and boxes; VLX-Seek receives the page image, the same boxes, and the query.
A unique exact-text matching arm provides a zero-model reference. This is a deployed
system comparison with different modalities, not a controlled comparison of model
architectures. Candidate proposals are shared and their recall is 100% by construction;
the experiment tests selection conditional on proposals, not end-to-end detection.
Cases include similar entry names, fields, spatial distractors, paraphrases and absent
targets. Images are synthetic browser renders, never desktop/user screenshots.

**Guidance:** 24 separate invented evidence/goal cases, one request each. Outcomes are
scored against explicit route, material, missing-rule, clarification and no-action
predicates; free-text claims are manually reviewed with the fixture evidence. This is
contract coverage, not a fully automated proof of semantic support. No VLX-Seek score
is invented for this text/document reasoning task.

## Fixed inference conditions

- DeepSeek official API, `deepseek-v4-flash` (Harness's `deepseek-flash` route), thinking
  disabled, temperature 0; record returned model ID and token/cache usage. Limits:
  600 output tokens for routing, 128 for target selection, 1600 for guidance.
- VLX-Seek official code `710d4b1b8f267bbc68b0d52986e155dbc1f5236e`, checkpoint
  `omlab/VLX-Seek-1.5-10B` at `6d1925f932ee6f0a8790b15420f403ee8f8e8f6a`.
  Weight SHA-256: `abbbc2d103d76bf00b032bb09a9b833ff089890a763c4874a7f28f98c62af351`.
  On the 16 GB RTX 5060 Ti, smoke-test NF4 double quantization of language linear
  layers, BF16 computation, retained BF16 visual modules, batch size 1 and SDPA.
  Freeze the actual working deployment before testing; any deviation is explicit.
- Use the official `grounding_single` template, deterministic decoding and at most
  128 new tokens. Keep the model resident. Record initialization separately from warm
  request latency; do not charge model load to every local request or hide API network
  time. Two separate development warmups per model precede the test schedule.
- Render at 1280×800, device scale 1, installed Chrome; retain exact images, candidate
  boxes, generator, source revision, package versions, GPU/driver and thread settings.
  No model training or test-set prompt tuning.

## Allocation, failures and stopping

Use seed 20261101. Shuffle case/repeat blocks and counterbalance arm order within
blocks; make requests serially. Retain the generated schedule. Cases/repeats stay
paired in analysis. No optional stopping based on observed accuracy or latency.

No automatic model/provider retry or output repair in the primary comparison. Invalid
schema, wrong/multiple targets, explicit provider errors, timeout and no output count
as failures. Record their latency and report all-request as well as successful-request
latency; never silently drop failures. Timeout is 60 s per API/local request. Stop a
run after five consecutive transport/runtime failures and mark remaining trials
unattempted. A repaired environment requires a separately identified attempt; retain
failed attempts. Infrastructure/adapter smoke fixes must not use test labels.

## Analysis and sample-size rationale

Primary endpoints: per-context mean decision correctness and mean model calls for
routing; per-page mean valid target accuracy and absent-target rejection for target
selection. Report median, p95, paired latency differences and per-case failures.
Aggregate repeats within a context/page before uncertainty estimates; repeats are
not independent tasks. Use paired cluster bootstrap (10,000 resamples, seed 20261101),
clustering by routing context or rendered page, to report 95% intervals for arm
differences. Report uncertainty descriptively, without a collection of significance
tests or an unsupported noninferiority conclusion.

The set sizes reflect a bounded desktop pilot, not an invented effect size or an
80%-power claim. At n=48 independent binary units, the worst-case Wilson 95% half-width
is about 13.6 percentage points; at n=24 it is about 18.6 points. Shared layouts and
convenience-sampled synthetic tasks further limit generalization. Three repeats
characterize service/inference variation and do not triple effective sample size.
No post-hoc observed-power calculation. Conclusions must be restricted accordingly.

## Publication and closure evidence

Publish code, synthetic fixtures, frozen hashes, sanitized per-trial metrics and
failure categories, environment specification, analysis and a bilingual report.
Keep keys, endpoints, raw Harness sessions and private runtime traces outside Git.
An issue closure must distinguish delivered course-project capabilities from future
human evaluation, broader portals, unrestricted document ingestion and hardware work.
Missing comparative results or unresolved critical runtime failures cannot be marked
as completed experiments.

Primary model sources: [official VLX-Seek repository](https://github.com/om-ai-lab/VLX-Seek),
[inference guide](https://github.com/om-ai-lab/VLX-Seek/blob/main/docs/inference.md),
[checkpoint](https://huggingface.co/omlab/VLX-Seek-1.5-10B).
