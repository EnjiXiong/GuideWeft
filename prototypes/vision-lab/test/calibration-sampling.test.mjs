import test from 'node:test';
import assert from 'node:assert/strict';
import {selectTargetSamples,summarizeTarget,legacyCenter} from '../src/calibration-sampling.mjs';
const rows=Array.from({length:8},(_,i)=>({at:1200+i*100,raw:[.1,.2],unfiltered:[.11,.19]}));
test('requires eight recent distinct frames spanning a sustained fixation',()=>{
 assert.equal(selectTargetSamples(rows,0,1900).ready,true);
 assert.equal(selectTargetSamples(rows.slice(0,7),0,1900).ready,false);
 assert.equal(selectTargetSamples(Array(8).fill(rows[0]),0,1900).ready,false);
 assert.equal(selectTargetSamples(rows.map((r,i)=>({...r,at:1200+i})),0,1300).ready,false);
});
test('fast streams retain enough frames to cover time instead of failing forever',()=>{
 const fast=Array.from({length:15},(_,i)=>({...rows[0],at:1200+i*50}));
 const s=selectTargetSamples(fast,0,1900);assert.equal(s.ready,true);assert.ok(s.rows.length>8);assert.ok(s.spanMs>=650);
 assert.deepEqual(legacyCenter([[0,0],[1,1],[2,2],[3,3]]),[2,2]);
});
test('stale, future and previous-target frames do not satisfy the new window',()=>{
 assert.equal(selectTargetSamples(rows,0,6000).ready,false);
 assert.equal(selectTargetSamples(rows,0,1000).ready,false);
 assert.equal(selectTargetSamples(rows,2000,4000).ready,false);
 assert.equal(selectTargetSamples(rows,0,6000,{legacy:true}).ready,true);
});
test('source loss, blinking and long gaps break continuity',()=>{
 assert.equal(selectTargetSamples([...rows,{at:1550,reason:'eyes-closed'}],0,1900).ready,false);
 const spaced=rows.map((r,i)=>({...r,at:1200+i*300}));
 assert.equal(selectTargetSamples(spaced,0,3300).ready,false);
 const loss=selectTargetSamples([...rows,{at:1950,reason:'no-face'}],0,1950);
 assert.equal(loss.ready,false);assert.equal(loss.rejected['no-face'],1);
});
test('diagnostics keep raw and filtered stages distinct and report spread',()=>{
 const s=summarizeTarget(selectTargetSamples(rows,0,1900),[0,0]);
 assert.deepEqual(s.raw,[.1,.2]);assert.deepEqual(s.unfiltered,[.11,.19]);
 assert.equal(s.diagnostics.samples,8);assert.equal(s.diagnostics.filteredSpreadP90,0);
 assert.ok(s.diagnostics.pairedDifferenceMedian>.01);
});
