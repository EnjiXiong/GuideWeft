import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compareRuntime} from './capture-runtime.mjs';
const before={schema:'sage-runtime-files-v1',runId:'synthetic-check',phase:'before',capturedAt:'before',collectorSha256:'c',node:{version:'v1',sha256:'n'},packages:{llm:'1.0.0'},files:{source:{sha256:'s'}},resolutionProbe:{resolvedModule:'source'}};
test('matching fixed identity ignores only phase and capture time',()=>{
 const after={...structuredClone(before),phase:'after',capturedAt:'after'};
 assert.equal(compareRuntime(before,after).fixedIdentityUnchanged,true);
});
test('changed source or missing file is detected',()=>{
 for(const files of [{source:{sha256:'different'}},{}]){
  const after={...structuredClone(before),phase:'after',files};
  assert.deepEqual(compareRuntime(before,after).changedSections,['files']);
 }
});
test('different run identifiers cannot be compared',()=>{
 assert.throws(()=>compareRuntime(before,{...before,phase:'after',runId:'other'}),/ATTESTATION_COMPARISON_SCOPE/);
});
