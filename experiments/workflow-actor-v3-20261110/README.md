# Isolated workflow actor v3

This directory is a new generic protocol revision. Product 0.24.6, the original evaluator and frozen actor v2 remain unchanged. Previous failures retain their original result; no unexecuted continuation is presumed successful.

V3 changes only how the independent observer handles text it cannot bind to a stable object. The public API is unchanged: `observeReviewDom`, `makeReviewObservation`, `bindReviewItems`, and `createReviewActor`. The review-progress tracker and its tests are byte-for-byte copies of v2. The actor wrapper changes only the displayed protocol prefix to `actor-v3`.

The observer still identifies objects solely through actual existing DOM `data-out` / `data-eval` attributes and their visible labelled groups. It does not use task answers, model source IDs, fragment IDs or expected values to assign identities. Duplicate keys remain a fatal observer issue. Native state is still provided by the injected independent reader.

A stable region may also contain exactly one independently rendered text div beside a field or checkbox. It is handled by the same single-block rule as paragraphs: the div must be an actual block descendant, must not be the whole stable region, and must contain no claimed or unclaimed interactive control and inherit no interactive/editable ancestor. Multiple independent blocks, inline divs and mixed-control blocks remain unresolved. Surrounding unbound text is not absorbed into that object.

Unstable, mixed or ambiguous unmarked residual text is retained in `observation.unresolved` as:

```js
{ issue, observedText, covered: [{objectKey, start, end}] }
```

Each text is taken directly from an actual rendered block in the current cue scope. It is not assembled from separate text nodes. A coverage span is admitted only when that known object's actual DOM anchor lies within the block and its complete rendered text occurs at exactly one position there. No first-match guess is allowed. Ancestor aggregate text can therefore repeat a known field without pretending that the field is a second object.

Each requested quote must first match exactly one known scoped object. For every occurrence of that quote in an unresolved block, the observer must prove that it lies wholly within the matched object's actual coverage span. An extra unknown occurrence, a failed mapping, a quote crossing the known/unknown boundary, or a quote found only in unknown text is rejected. Unrelated residual text does not reject a different, uniquely grounded quote. Unresolved text never acquires an invented object key and is never added to the review-progress ledger.

Scope follows the actual visible cue. Unresolved ancestors are clipped to the requested scope, and unrelated regions outside it do not create an ambiguity for an explicitly targeted field. Multiple known objects containing the same quote remain ambiguous when both are within that scope. These conservative mapping rules can still decline complex unmarked content; they do not establish semantic relevance or correctness.

The original tracker still requires successful performance and successful completion reporting, then fresh matching native state and object text, before recording a read. The binding is established when the read is permitted and performed. Confirmation records that already-bound action: a subsequent cue change or new unrelated text does not retrospectively revoke it, provided the actual bound object text and native state still match. New unknown text is never included in its receipt, and every later proposal must pass the latest quote-level unresolved check. Neither revised observation nor a new quote bypasses the original data-correctness, submit, precompleted-item or explicit-ending checks. Unknown instrumentation is not evidence that remaining business work is complete.

Pure tests (existing local jsdom dependency; no browser or model):

```sh
SAGE_HARNESS_ROOT=/home/enjixiong/academics/AIAA3800-sage/deepseek-harness \
/home/enjixiong/.nvm/versions/node/v24.22.1/bin/node --test experiments/workflow-actor-v3-20261110/review-progress.test.mjs experiments/workflow-actor-v3-20261110/review-actor.test.mjs experiments/workflow-actor-v3-20261110/review-observer.test.mjs
```

Any runner/replay wrapper must be separately frozen before inference. Runtime results using this protocol must be labelled actor v3 and kept separate from actor v2 and the original evaluator's results.
