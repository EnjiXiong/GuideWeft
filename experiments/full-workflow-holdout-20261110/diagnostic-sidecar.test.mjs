import test from 'node:test';
import assert from 'node:assert/strict';
import {sanitizeReceipt,diagnosticSnapshot,createCapture,loopbackOrigin,listeningInodesAtPort} from './diagnostic-sidecar.mjs';

test('receipt sanitation preserves diagnostic identity and drops verbatim source facts',()=>{
  const unknown=new Set(),clean=sanitizeReceipt({proposedKind:'preference',questionHash:'abc',documentKeyHash:'doc-hash',availability:'provided',targetId:'p3',
    sources:[{factId:'task',start:4,end:12,sourceHash:'123',quote:'PRIVATE FACT'}],pageKey:'PRIVATE URL',rawPrompt:'PRIVATE PROMPT',token:'PRIVATE TOKEN'},unknown);
  assert.deepEqual(clean,{proposedKind:'preference',questionHash:'abc',documentKeyHash:'doc-hash',availability:'provided',targetId:'p3',sources:[{factId:'task',start:4,end:12,sourceHash:'123'}]});
  assert.doesNotMatch(JSON.stringify(clean),/PRIVATE/);assert.ok(unknown.has('quote'));assert.ok(unknown.has('token'));
});
test('snapshot allows displayed cue and pending question without copying goal, guide or facts',()=>{
  const out=diagnosticSnapshot({goal:'SECRET GOAL',guide:'SECRET GUIDE',userState:{facts:[{text:'SECRET FACT'}],pending:{kind:'user_fact',question:'Which object?'}},
    taskFlow:{active:true,modelCalls:{total:5,factCheck:2,private:'SECRET'},current:{id:'step',instruction:'Read current section.',reviewItems:[{quote:'SECRET QUOTE'}]}},guidance:{status:'ready'}});
  assert.doesNotMatch(JSON.stringify(out),/SECRET/);assert.equal(out.current.instruction,'Read current section.');assert.equal(out.modelCalls.factCheck,2);
});
test('review diagnostics retain source and fragment identity without duplicating quote or expected facts',()=>{
  const out=diagnosticSnapshot({taskFlow:{active:true,current:{uiAction:'read',stopBeforeSubmit:true,reviewItems:[{sourceId:'p2',fragmentId:'fragment-a',quote:'PRIVATE QUOTE',expectedText:'PRIVATE EXPECTATION',resolvesField:'PRIVATE FIELD'}]}}});
  assert.equal(out.current.stopBeforeSubmit,true);assert.equal(out.current.reviewItems[0].fragmentId,'fragment-a');assert.equal(out.current.reviewItems[0].sourceId,'p2');
  assert.match(out.current.reviewItems[0].quoteHash,/^[a-f0-9]{64}$/);assert.doesNotMatch(JSON.stringify(out),/PRIVATE/);
});
test('duplicate receipts are recorded once and changed outcomes are retained',()=>{
  const c=createCapture(),receipt={questionHash:'same',availability:'missing'};
  const state={taskFlow:{active:true,clarificationChecks:[receipt],modelCalls:{factCheck:1,total:2}}};
  assert.equal(c.ingest(state).filter(e=>e.kind==='clarification-check').length,1);
  assert.equal(c.ingest(state).length,0);
  assert.equal(c.ingest({taskFlow:{...state.taskFlow,clarificationChecks:[{...receipt,availability:'provided'}]}}).filter(e=>e.kind==='clarification-check').length,1);
  assert.equal(c.summary().distinctReceipts,2);
});
test('reset does not erase the last active snapshot or turn missing receipts into zero-call proof',()=>{
  const c=createCapture();c.ingest({taskFlow:{active:true,revision:4,modelCalls:{total:7,factCheck:1}}});
  c.ingest({taskFlow:{active:false,revision:5,modelCalls:{total:0,factCheck:0}}});
  const s=c.summary();assert.equal(s.lastActiveSnapshot.revision,4);assert.equal(s.maxObservedModelCalls.total,7);assert.match(s.coverage,/may miss/);
});
test('origins with credentials, remote hosts, query tokens or non-state base paths are refused',()=>{
  assert.equal(loopbackOrigin('http://127.0.0.1:12345'),'http://127.0.0.1:12345');
  for(const origin of ['https://example.com:80','http://user:pw@127.0.0.1:1234','http://127.0.0.1:1234/?token=secret','http://127.0.0.1:1234/other','http://127.0.0.1'])assert.throws(()=>loopbackOrigin(origin));
});
test('port ownership can only use the matching LISTEN socket, not an established or different-port socket',()=>{
  const table='header\n 0: 0100007F:3039 00000000:0000 0A 0:0 00:0 0 1000 0 111\n 1: 0100007F:3039 00000000:0000 01 0:0 00:0 0 1000 0 222\n 2: 0100007F:303A 00000000:0000 0A 0:0 00:0 0 1000 0 333\n';
  assert.deepEqual(listeningInodesAtPort(table,12345),['111']);
});
