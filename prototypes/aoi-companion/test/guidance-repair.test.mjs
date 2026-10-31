import test from 'node:test';
import assert from 'node:assert/strict';
import {requestValidatedGuidance} from '../lib/guidance-repair.mjs';
import {InputError} from '../lib/attention.mjs';
test('malformed output gets at most one repair, still validated before presentation',async()=>{
 let calls=0,repairs=0;
 const r=await requestValidatedGuidance({
  request:async()=>({text:++calls===1?'invalid':'supported'}),
  validate:text=>{if(text==='invalid')throw new InputError('schema','GUIDANCE_SCHEMA');return {summary:'supported'};},
  repair:async()=>{repairs++;},
 });
 assert.equal(r.guidance.formatRepairs,1);assert.equal(calls,2);assert.equal(repairs,1);
 let attempts=0;
 await assert.rejects(requestValidatedGuidance({request:async()=>{attempts++;return {text:'invalid'};},
  validate:()=>{throw new InputError('schema','GUIDANCE_SCHEMA');},repair:async()=>{}}));
 assert.equal(attempts,2);
});
test('provider failure or cancellation never becomes an automatic retry',async()=>{
 let repairs=0;
 await assert.rejects(requestValidatedGuidance({request:async()=>{throw new InputError('network','MODEL_ERROR');},validate:()=>({}),repair:async()=>repairs++}));
 assert.equal(repairs,0);
 const abort=new AbortController();
 await assert.rejects(requestValidatedGuidance({signal:abort.signal,request:async()=>{abort.abort();return {text:'invalid'};},
  validate:()=>{throw new InputError('schema','GUIDANCE_SCHEMA');},repair:async()=>repairs++}));
 assert.equal(repairs,0);
});
