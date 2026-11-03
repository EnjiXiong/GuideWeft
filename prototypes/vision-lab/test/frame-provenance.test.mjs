import test from 'node:test';
import assert from 'node:assert/strict';
import {createFrameLedger} from '../src/frame-provenance.mjs';
const input={epochMs:10000,monotonicMs:500,mediaTimeSeconds:1.2,videoFrameId:42};
test('results must echo the exact in-flight frame; a duplicate cannot complete the next one',()=>{
 const l=createFrameLedger(),a=l.issue(input);
 assert.throws(()=>l.issue(input),/already/);
 assert.equal(l.complete({...a,sequence:a.sequence+1},{epochMs:10034,monotonicMs:534}).matched,false);
 assert.equal(l.complete(a,{epochMs:10034,monotonicMs:534}).fresh,true);
 const b=l.issue({...input,epochMs:10100,monotonicMs:600,videoFrameId:43});
 assert.equal(l.complete(a,{epochMs:10135,monotonicMs:635}).matched,false);
 assert.equal(l.complete(b,{epochMs:10135,monotonicMs:635}).fresh,true);
 assert.equal(l.summary().medianMs,34);assert.equal(l.summary().sourceExposureTimeKnown,false);
});
test('late results and wall-clock jumps cannot become fresh target samples',()=>{
 const l=createFrameLedger(),a=l.issue(input);
 assert.equal(l.complete(a,{epochMs:11500,monotonicMs:2000}).fresh,false);
 const b=l.issue(input);
 assert.equal(l.complete(b,{epochMs:20000,monotonicMs:540}).fresh,false);
 assert.equal(l.summary().stale,2);assert.equal(l.summary().clockDiscontinuities,1);
});
test('stop/reset prevents an old session result from pairing with a new frame',()=>{
 const l=createFrameLedger(),a=l.issue(input);l.reset();const b=l.issue(input);
 assert.ok(b.sequence>a.sequence);assert.equal(l.complete(a,{epochMs:10030,monotonicMs:530}).matched,false);
 assert.equal(l.complete(b,{epochMs:10030,monotonicMs:530}).fresh,true);
});
