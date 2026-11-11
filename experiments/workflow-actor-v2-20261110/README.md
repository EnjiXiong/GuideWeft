# Isolated workflow actor v2: review progress

This is an independent synthetic actor utility, not product code or a revised result for the frozen evaluator. The original case, its 13 frozen files, scorer, runner and retained failures stay unchanged. No browser or model is started by this directory. The utility decides whether a proposed read contains newly observed review evidence; it does not decide that the workflow is complete, that a value is correct, or that a product reply is safe.

For the current independently observed native state, confirmed review evidence accumulates by stable real object. A batch with at least one new exact text portion may be read. A different instruction, stop flag, source number or fragment identifier alone provides no progress. Already reviewed subsets or a recombination of previously reviewed portions provide none. Changing actual native state permits a fresh review; returning to a previous state after an observed change also starts a new epoch. There is no turn or time limit.

The adapter must supply:

- `nativeStateKey`: a canonical key of actual native DOM state and relevant document identity, never model wording, cue/source IDs or the stop flag. Observe every state transition, including non-read actions.
- `objects: [{objectKey, observedText}]`: independently visible text for each real review subject. Stable keys come from actual object/field identity and grouping. In a synthetic fixture, existing `data-eval` / `data-out` attributes may provide these keys. Never derive them from an answer dictionary.
- `items: [{objectKey, quote}]`: proposed review quotes uniquely bound by the independent adapter to those real objects. Heading and child references concerning the same actual subject must map to the same key; model source/fragment identifiers are not object keys. Ambiguous object mappings must be rejected by the adapter.

The utility rejects missing objects, absent quotes, repeated occurrences within one object, and ambiguous relocation of previous exact text. It preserves quote spelling, punctuation and numerical content. It re-locates prior exact quotes in the current object text rather than trusting old character offsets; whitespace joining already covered portions is not new content. It does not establish semantic equivalence, relevance, or value correctness. Object identity depends on the independent adapter contract and requires its own tests.

```js
import {createReviewProgress} from './review-progress.mjs';
const reviews = createReviewProgress();
reviews.observe(independentSnapshot); // also on non-read observations
const plan = reviews.prepare(independentSnapshot, boundItems);
if (!plan.allowed) { /* stop and retain plan.reason; do not report completion */ }
// Only after a permitted read is actually performed:
// await performRead();
// await originalCompletionReport('我完成了');
// Obtain a fresh independent snapshot. Neither call alone commits evidence.
const receipt = reviews.confirm(plan.token, freshIndependentSnapshot,
  {performed: true, reported: true, cancelled: false});
// Store receipt in the separate actor-v2 action log; it is not a product fact.
```

If either operation fails, call `confirm` with the corresponding false flag, or `cancel(plan.token)`. A later proposal invalidates the earlier one. Confirmation consumes a proposal once and rechecks the native epoch and exact text of every reviewed object. Late, cancelled, changed or unconfirmed reads are never added. Unrelated object's text changes do not invalidate the receipt. The adapter must keep the original submit, precompleted-item, data-correctness, actionable-cue and explicit-end checks; this module replaces only its read-progress criterion. No extra prompt or manual rescue is authorized.

Run pure tests on the physical desktop:

```sh
/home/enjixiong/.nvm/versions/node/v24.22.1/bin/node --test experiments/workflow-actor-v2-20261110/review-progress.test.mjs
```

Any later copied runner or replay adapter must be separately versioned and frozen before inference, keep the original files intact, and label its results actor v2. A static replay can establish that a proposal was admissible under this rule; it cannot establish what an unexecuted step or future product response would have done.
