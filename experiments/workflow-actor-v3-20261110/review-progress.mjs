// Synthetic actor utility only. No browser, model, fixture answers or product imports.
function snapshotData(snapshot) {
  if (!snapshot || typeof snapshot.nativeStateKey !== 'string' || !snapshot.nativeStateKey)
    throw new TypeError('A current independently observed nativeStateKey is required.');
  if (!Array.isArray(snapshot.objects)) throw new TypeError('Observed objects are required.');
  const objects = new Map();
  for (const item of snapshot.objects) {
    if (!item || typeof item.objectKey !== 'string' || !item.objectKey ||
        typeof item.observedText !== 'string' || objects.has(item.objectKey))
      throw new TypeError('Each independently observed object must have a unique stable key and text.');
    objects.set(item.objectKey, item.observedText);
  }
  return { nativeStateKey: snapshot.nativeStateKey, objects };
}

function uniqueSpan(text, quote) {
  const start = text.indexOf(quote);
  if (start < 0) return null;
  if (text.indexOf(quote, start + 1) >= 0) return 'ambiguous';
  return [start, start + quote.length];
}

export function createReviewProgress() {
  let stateKey = null, epoch = 0, sequence = 0, pending = null;
  const confirmed = new Map();

  function observe(snapshot) {
    const data = snapshotData(snapshot);
    if (stateKey !== data.nativeStateKey) {
      stateKey = data.nativeStateKey;
      epoch++;
      confirmed.clear();
      pending = null;
    }
    return data;
  }

  function prepare(snapshot, items) {
    pending = null; // A superseded proposal can never be confirmed late.
    const data = observe(snapshot);
    const refuse = reason => ({ allowed: false, reason, nativeEpoch: epoch });
    if (!Array.isArray(items) || !items.length) return refuse('missing-review-evidence');
    const proposed = [], newEvidence = [];
    const seen = new Set();
    for (const item of items) {
      if (!item || typeof item.objectKey !== 'string' || typeof item.quote !== 'string' ||
          !/[\p{L}\p{N}]/u.test(item.quote)) return refuse('missing-review-evidence');
      const text = data.objects.get(item.objectKey);
      if (text === undefined) return refuse('unobserved-object');
      const span = uniqueSpan(text, item.quote);
      if (span === null) return refuse('unobserved-quote');
      if (span === 'ambiguous') return refuse('ambiguous-quote');
      const key = JSON.stringify([item.objectKey, item.quote]);
      if (seen.has(key)) continue;
      seen.add(key);
      const covered = new Set();
      // Re-locate exact prior text, never reuse offsets after a text change.
      for (const previous of confirmed.get(item.objectKey) || []) {
        const old = uniqueSpan(text, previous);
        if (old === 'ambiguous') return refuse('ambiguous-prior-evidence');
        if (old) for (let i = old[0]; i < old[1]; i++) covered.add(i);
      }
      const evidence = { objectKey: item.objectKey, quote: item.quote };
      proposed.push(evidence);
      if ([...item.quote].some(c => !/\s/u.test(c)) &&
          Array.from({ length: span[1] - span[0] }, (_, i) => span[0] + i)
            .some(i => !/\s/u.test(text[i]) && !covered.has(i))) newEvidence.push(evidence);
    }
    if (!newEvidence.length) return refuse('no-new-review-evidence');
    const token = 'review-' + (++sequence);
    pending = { token, epoch, nativeStateKey: stateKey, proposed,
      texts: new Map(proposed.map(item => [item.objectKey, data.objects.get(item.objectKey)])) };
    return { allowed: true, reason: 'new-observed-review-evidence', nativeEpoch: epoch, token,
      evidence: structuredClone(proposed), newEvidence: structuredClone(newEvidence) };
  }

  function confirm(token, snapshot, outcome = {}) {
    const plan = pending;
    if (!plan || token !== plan.token) return { committed: false, reason: 'stale-proposal' };
    pending = null; // Outcomes are consumed exactly once, including failures.
    if (outcome.performed !== true || outcome.reported !== true || outcome.cancelled === true)
      return { committed: false, reason: 'unconfirmed-action' };
    const data = observe(snapshot);
    if (plan.epoch !== epoch || plan.nativeStateKey !== data.nativeStateKey)
      return { committed: false, reason: 'native-state-changed' };
    for (const [key, text] of plan.texts) {
      if (data.objects.get(key) !== text) return { committed: false, reason: 'review-object-changed' };
    }
    for (const item of plan.proposed) {
      const quotes = confirmed.get(item.objectKey) || new Set();
      quotes.add(item.quote);
      confirmed.set(item.objectKey, quotes);
    }
    return { committed: true, nativeEpoch: epoch, evidence: structuredClone(plan.proposed) };
  }

  function cancel(token) {
    if (pending?.token === token) pending = null;
  }

  return { observe: snapshot => { observe(snapshot); return { nativeEpoch: epoch }; },
    prepare, confirm, cancel };
}
