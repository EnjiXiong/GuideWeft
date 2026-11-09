import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {grade} from './score.mjs';
import {cases,schedule} from './cases.mjs';
const read=path=>readFile(new URL(path,import.meta.url),'utf8');
const rows=async path=>(await read(path)).trim().split('\n').map(line=>JSON.parse(line));
const freeze=JSON.parse(await read('freeze.json'));
for(const[file,hash]of Object.entries(freeze.files))
  assert.equal(createHash('sha256').update(await read(file)).digest('hex'),hash,file);
const decisions=await rows('results/decisions.jsonl');
const outcomes=await rows('results/workflows.jsonl');
const turns=await rows('results/turns.jsonl');
assert.deepEqual(outcomes.map(row=>[row.domain,row.condition]),schedule);
assert.deepEqual(JSON.parse(await read('results/summary.json')).workflows,outcomes);
assert.equal(decisions.length,6);
for(const row of decisions){
  assert.deepEqual(grade(row.domain,row.row,row.view,row.events,row.server),row.score);
  assert.equal(row.server.submissions,0);
  assert.equal(row.row.goal,cases[row.domain].goal);
}
for(const result of outcomes){
  const selected=decisions.filter(row=>row.domain===result.domain&&row.condition===result.condition);
  assert.equal(selected[0].score.pass,true);
  assert.equal(selected[0].view.view,'home');
  assert.equal(selected.at(-1).view.view,'type');
  assert.equal(selected.at(-1).view.values.f0,'');
  assert.equal(selected.at(-1).view.hit,null);
  assert.equal(selected.at(-1).row.hasStep,false);
  assert.equal(new Set(selected.map(row=>row.view.shellUrl)).size,1);
  assert.equal(new Set(selected.map(row=>row.view.frameUrl)).size,2);
  assert.equal(result.complete,false);
  assert.equal(result.userActions,1);
  assert.equal(result.extraTurns,1);
  assert.ok(selected.slice(1).every(row=>!row.score.pass));
}
assert.equal(turns.filter(row=>row.kind==='completion').length,2);
assert.equal(turns.filter(row=>row.kind==='neutral re-observation').length,2);
console.log('Replayed 6 observations: 0/2 complete, 2 correct entries, both blocked at the first legacy field, 0 submissions.');
