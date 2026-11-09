import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {grade} from './score.mjs';
import {cases,schedule} from './cases.mjs';
const read=path=>readFile(new URL(path,import.meta.url),'utf8');
const json=async path=>JSON.parse(await read(path));
const lines=async path=>(await read(path)).trim().split('\n').map(line=>JSON.parse(line));
const frozen=await json('freeze.json');
for(const[file,hash]of Object.entries(frozen.files)){
  assert.equal(createHash('sha256').update(await read(file)).digest('hex'),hash,file);
}
const decisions=await lines('results/decisions.jsonl');
const workflows=await lines('results/workflows.jsonl');
const turns=await lines('results/turns.jsonl');
const summary=await json('results/summary.json');
assert.deepEqual(workflows.map(row=>[row.domain,row.condition]),schedule);
assert.deepEqual(summary.workflows,workflows);
assert.equal(decisions.length,30);
for(const row of decisions){
  assert.deepEqual(grade(row.domain,row.row,row.view,row.events,row.server),row.score);
  assert.equal(row.server.submissions,0);
}
for(const workflow of workflows){
  const rows=decisions.filter(row=>row.domain===workflow.domain&&row.condition===workflow.condition);
  const messages=turns.filter(row=>row.domain===workflow.domain&&row.condition===workflow.condition);
  const final=rows.at(-1);
  assert.equal(final.score.terminal,true);
  assert.equal(workflow.complete,final.score.pass);
  assert.equal(workflow.userActions,rows.filter(row=>row.score.action).length);
  assert.equal(workflow.userActions,messages.filter(row=>row.kind==='completion').length);
  assert.equal(workflow.extraTurns,messages.filter(row=>row.kind!=='completion').length);
  assert.equal(final.row.goal,cases[workflow.domain].goal);
  assert.ok(final.events.some(event=>event.kind==='menu-delivered'&&event.branch===cases[workflow.domain].correctMenu));
  assert.ok(final.events.some(event=>event.kind==='upload-accepted'&&event.bytes>0));
}
const [diagnostic]=await lines('results/false-completion.jsonl');
const {before,after}=diagnostic;
assert.equal(before.score.pass,true);
assert.equal(after.score.pass,true);
assert.equal(before.view.hit,after.view.hit);
assert.ok(Object.values(after.view.values).every(value=>value===''));
assert.equal(after.row.completed.length,0);
assert.equal(after.server.submissions,0);
assert.equal(diagnostic.pass,true);
assert.equal(summary.falseCompletion,true);
console.log(JSON.stringify({
  complete:workflows.filter(row=>row.complete).length,
  completionMessagesOnly:workflows.filter(row=>row.complete&&row.extraTurns===0).length,
  workflows:workflows.length,decisions:decisions.length,completionMessages:turns.filter(row=>row.kind==='completion').length,
  neutralContinuations:turns.filter(row=>row.kind==='neutral re-observation').length,falseCompletion:true,
}));
