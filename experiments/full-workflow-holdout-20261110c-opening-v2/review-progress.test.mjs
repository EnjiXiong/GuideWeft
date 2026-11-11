import test from 'node:test';
import assert from 'node:assert/strict';
import {createReviewProgress} from '../full-workflow-holdout-20261110c/review-progress.mjs';

const snapshot = (nativeStateKey='native-1', objects=[
  {objectKey:'first-subject', observedText:'Purpose: archive scanning\nCount: 6'},
  {objectKey:'second-subject', observedText:'Contact: Morgan'}
]) => ({nativeStateKey, objects});
const item = (quote, objectKey='first-subject', extra={}) => ({objectKey, quote, ...extra});
const ok = {performed:true, reported:true};
function done(actor, state, items) {
  const proposal=actor.prepare(state,items);
  assert.equal(proposal.allowed,true,proposal.reason);
  assert.equal(actor.confirm(proposal.token,state,ok).committed,true);
  return proposal;
}

test('a different review batch on the same object/native state makes progress', () => {
  const actor=createReviewProgress(), state=snapshot();
  done(actor,state,[item('Purpose: archive scanning')]);
  const second=actor.prepare(state,[item('Count: 6')]);
  assert.equal(second.allowed,true);
  assert.deepEqual(second.newEvidence,[item('Count: 6')]);
});

test('source/fragment IDs, wording, and a stop flag never create new evidence', () => {
  const actor=createReviewProgress(), state=snapshot();
  done(actor,state,[item('Purpose: archive scanning',undefined,{sourceId:'p2',fragmentId:'rf-a'})]);
  const repeat=actor.prepare(state,[item('Purpose: archive scanning',undefined,
    {sourceId:'p77',fragmentId:'rf-b',instruction:'Please check again',stopBeforeSubmit:true})]);
  assert.equal(repeat.allowed,false);
  assert.equal(repeat.reason,'no-new-review-evidence');
});

test('parent and child references mapped to the same real object share history', () => {
  const actor=createReviewProgress(), state=snapshot();
  done(actor,state,[item('archive scanning',undefined,{sourceId:'heading'})]);
  assert.equal(actor.prepare(state,[item('archive scanning',undefined,{sourceId:'child'})]).allowed,false);
});

test('cumulative evidence covers later subsets and recombined batches', () => {
  const actor=createReviewProgress(), state=snapshot();
  done(actor,state,[item('Purpose: archive scanning')]);
  done(actor,state,[item('Count: 6')]);
  assert.equal(actor.prepare(state,[item('archive'),item('Purpose: archive scanning\nCount: 6')]).allowed,false);
});

test('a mixed old/new batch counts only its newly observed portion', () => {
  const actor=createReviewProgress(), state=snapshot();
  done(actor,state,[item('Purpose: archive scanning')]);
  const next=actor.prepare(state,[item('Purpose: archive scanning'),item('Count: 6')]);
  assert.deepEqual(next.newEvidence,[item('Count: 6')]);
});

test('independent objects retain separate identity even with equal text', () => {
  const actor=createReviewProgress();
  const state=snapshot('native-1',[{objectKey:'person-a',observedText:'Contact: Morgan'},
    {objectKey:'person-b',observedText:'Contact: Morgan'}]);
  done(actor,state,[item('Contact: Morgan','person-a')]);
  assert.equal(actor.prepare(state,[item('Contact: Morgan','person-b')]).allowed,true);
});

test('native changes permit a fresh review; returning to an old state is a new epoch', () => {
  const actor=createReviewProgress();
  done(actor,snapshot(),[item('Count: 6')]);
  done(actor,snapshot('native-2'),[item('Count: 6')]);
  const returned=actor.prepare(snapshot(),[item('Count: 6')]);
  assert.equal(returned.allowed,true);
  assert.equal(returned.nativeEpoch,3);
});

test('proposal alone, failed performance, failed report, and cancellation do not commit', () => {
  for(const outcome of [{performed:false,reported:true},{performed:true,reported:false},
    {...ok,cancelled:true},{}]) {
    const actor=createReviewProgress(), state=snapshot();
    const plan=actor.prepare(state,[item('Count: 6')]);
    assert.equal(actor.confirm(plan.token,state,outcome).committed,false);
    assert.equal(actor.prepare(state,[item('Count: 6')]).allowed,true);
  }
  const actor=createReviewProgress(), state=snapshot();
  const a=actor.prepare(state,[item('Count: 6')]);
  const b=actor.prepare(state,[item('Count: 6')]);
  assert.equal(actor.confirm(a.token,state,ok).committed,false);
  actor.cancel(b.token);
  assert.equal(actor.confirm(b.token,state,ok).committed,false);
  assert.equal(actor.prepare(state,[item('Count: 6')]).allowed,true);
});

test('missing and unobserved evidence cannot manufacture progress', () => {
  const actor=createReviewProgress(), state=snapshot();
  for (const [items,reason] of [[[],'missing-review-evidence'],
    [[item('???')],'missing-review-evidence'],
    [[item('Count: 60')],'unobserved-quote'],
    [[item('Count: 6','unknown-subject')],'unobserved-object']]) {
    const result=actor.prepare(state,items);
    assert.equal(result.allowed,false); assert.equal(result.reason,reason);
  }
});

test('ambiguous occurrences and duplicate object bindings are not guessed', () => {
  const actor=createReviewProgress(), state=snapshot('n',[{objectKey:'a',observedText:'Name: Morgan; Contact: Morgan'}]);
  assert.equal(actor.prepare(state,[item('Morgan','a')]).reason,'ambiguous-quote');
  assert.throws(()=>actor.prepare(snapshot('n',[{objectKey:'a',observedText:'one'},
    {objectKey:'a',observedText:'two'}]),[item('one','a')]),/unique stable key/);
});

test('post-action native or relevant text changes reject the receipt', () => {
  const actor=createReviewProgress(), state=snapshot();
  let plan=actor.prepare(state,[item('Count: 6')]);
  assert.equal(actor.confirm(plan.token,snapshot('native-2'),ok).reason,'native-state-changed');
  plan=actor.prepare(state,[item('Count: 6')]);
  const changed=snapshot('native-1',[{objectKey:'first-subject',observedText:'Count: 7'}]);
  assert.equal(actor.confirm(plan.token,changed,ok).reason,'review-object-changed');
  assert.equal(actor.prepare(state,[item('Count: 6')]).allowed,true);
});

test('late receipt after an observed state transition remains stale even after reverting', () => {
  const actor=createReviewProgress(), state=snapshot();
  const plan=actor.prepare(state,[item('Count: 6')]);
  actor.observe(snapshot('native-2'));
  actor.observe(state);
  assert.equal(actor.confirm(plan.token,state,ok).reason,'stale-proposal');
});

test('old offsets are re-located after insertion and text reordering', () => {
  const actor=createReviewProgress(), state=snapshot();
  done(actor,state,[item('Count: 6')]);
  const moved=snapshot('native-1',[{objectKey:'first-subject',observedText:'Extra: new\nCount: 6\nPurpose: archive scanning'}]);
  assert.equal(actor.prepare(moved,[item('Count: 6')]).allowed,false);
  assert.equal(actor.prepare(moved,[item('Extra: new')]).allowed,true);
});

test('ambiguous prior text cannot reuse arbitrary old offsets', () => {
  const actor=createReviewProgress(), state=snapshot();
  done(actor,state,[item('Count: 6')]);
  const changed=snapshot('native-1',[{objectKey:'first-subject',observedText:'Count: 6\nCount: 6\nPurpose: archive scanning'}]);
  assert.equal(actor.prepare(changed,[item('Purpose: archive scanning')]).reason,'ambiguous-prior-evidence');
});

test('irrelevant object changes do not invalidate a confirmed target receipt', () => {
  const actor=createReviewProgress(), state=snapshot();
  const plan=actor.prepare(state,[item('Count: 6')]);
  const unrelated=snapshot('native-1',[state.objects[0],{objectKey:'second-subject',observedText:'Time: 23:59'}]);
  assert.equal(actor.confirm(plan.token,unrelated,ok).committed,true);
});

test('a returned proposal cannot mutate the private confirmation plan', () => {
  const actor=createReviewProgress(), state=snapshot();
  const plan=actor.prepare(state,[item('Count: 6')]);
  plan.evidence[0].quote='Purpose: archive scanning';
  assert.equal(actor.confirm(plan.token,state,ok).committed,true);
  assert.equal(actor.prepare(state,[item('Count: 6')]).allowed,false);
  assert.equal(actor.prepare(state,[item('Purpose: archive scanning')]).allowed,true);
});
