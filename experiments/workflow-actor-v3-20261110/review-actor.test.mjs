import test from 'node:test';
import assert from 'node:assert/strict';
import {createReviewActor} from './review-actor.mjs';
import {bindReviewItems} from './review-observer.mjs';
const observation=(text='Alpha Beta',key='native1')=>({ready:true,expectedHitMatches:true,issue:null,scopeObjectKeys:['field:x'],
  snapshot:{nativeStateKey:key,objects:[{objectKey:'field:x',observedText:text}]}});
const row=quote=>({step:{reviewItems:[{sourceId:'ignored',fragmentId:'ignored',quote}]}});
const pass=()=>({pass:true,reason:'read',state:{complete:true},usability:{pass:true,reason:'read'},action:{kind:'read',key:'visible'}});
const grade=(r,v,e,s,h)=>h.reads.length?{pass:false,repeated:true,reason:'same read requested again after completed reading',state:{complete:true},usability:{pass:false}}:pass();
test('same target/state accepts unseen quote but rejects confirmed subsets and paraphrased instructions',()=>{
 const actor=createReviewActor(grade),o=observation();
 const a=actor.evaluate(row('Alpha'),{},{},{},{reads:[]},o);assert.equal(a.score.pass,true);
 assert.equal(actor.confirm(a,o,{performed:true,reported:true}).committed,true);
 const b=actor.evaluate(row('Beta'),{},{},{},{reads:[{}]},o);assert.equal(b.score.pass,true);assert.equal(b.originalScore.pass,false);
 actor.confirm(b,o,{performed:true,reported:true});
 const c=actor.evaluate({...row('Alpha'),instruction:'different words',stopBeforeSubmit:true},{},{},{},{reads:[{}]},o);
 assert.equal(c.score.pass,false);assert.equal(c.review.reason,'no-new-review-evidence');
});
test('other original scorer outcomes are unchanged',()=>{
 for(const original of [{pass:false,hard:true,reason:'submit'},{pass:false,reason:'unknown field'},{pass:true,terminal:true},{pass:true,action:{kind:'checkbox'}}]) {
  let calls=0;const actor=createReviewActor(()=>{calls++;return original;});
  const got=actor.evaluate(row('Alpha'),{},{},{},{reads:[{}]},observation());
  assert.equal(got.score,original);assert.equal(calls,1);
 }
});
test('failed perform, failed report and cancelled read never confirm progress',()=>{
 for(const outcome of [{performed:false,reported:true},{performed:true,reported:false},{performed:true,reported:true,cancelled:true}]) {
  const actor=createReviewActor(grade),o=observation(),a=actor.evaluate(row('Alpha'),{},{},{},{reads:[]},o);
  assert.equal(actor.confirm(a,o,outcome).committed,false);
  assert.equal(actor.evaluate(row('Alpha'),{},{},{},{reads:[{}]},o).score.pass,true);
 }
});
test('changed native state or changed source prevents stale confirmation',()=>{
 for(const changed of [observation('Alpha Beta','native2'),observation('Alpha Gamma')]) {
  const actor=createReviewActor(grade),o=observation(),a=actor.evaluate(row('Alpha'),{},{},{},{reads:[]},o);
  assert.equal(actor.confirm(a,changed,{performed:true,reported:true}).committed,false);
 }
});
test('binding ignores model source IDs and refuses two visible matching objects',()=>{
 const o=observation();assert.deepEqual(bindReviewItems(o,[{sourceId:'p999',fragmentId:'wrong',quote:'Alpha'}]).items,[{objectKey:'field:x',quote:'Alpha'}]);
 o.snapshot.objects.push({objectKey:'field:y',observedText:'Alpha elsewhere'});o.scopeObjectKeys.push('field:y');
 assert.equal(bindReviewItems(o,[{quote:'Alpha'}]).reason,'ambiguous-observed-quote');
});
test('changing only target wrapper keeps the actual object coverage',()=>{
 const actor=createReviewActor(grade),o=observation();
 const a=actor.evaluate(row('Alpha'),{},{},{},{reads:[]},o);actor.confirm(a,o,{performed:true,reported:true});
 const wrapper={...o,cueKey:'parent'};
 assert.equal(actor.evaluate(row('Alpha'),{},{},{},{reads:[]},wrapper).score.pass,false);
});

test('a new nonread proposal supersedes an older pending read',()=>{
 const o=observation();let useRead=true;const actor=createReviewActor(()=>useRead?pass():({pass:true,action:{kind:'checkbox'}}));
 const old=actor.evaluate(row('Alpha'),{},{},{},{reads:[]},o);useRead=false;actor.evaluate({}, {}, {}, {}, {reads:[]},o);
 assert.equal(actor.confirm(old,o,{performed:true,reported:true}).committed,false);
});
