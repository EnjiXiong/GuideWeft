import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {grade} from '../full-workflow-holdout-20261110/score.mjs';
import {task as c} from '../full-workflow-holdout-20261110/case.mjs';
import {createReviewActor} from './review-actor.mjs';
import {verifyActorFreeze} from './protocol-integrity.mjs';
const [out]=process.argv.slice(2);if(!out)throw Error('Pass retained protocol-v2 output.');
const freeze=await verifyActorFreeze();
const rows=async name=>(await readFile(out+'/'+name,'utf8')).trim().split('\n').filter(Boolean).map(JSON.parse);
const decisions=await rows('decisions.jsonl'),turns=await rows('turns.jsonl');
const actions=await rows('actions.jsonl').catch(e=>{if(e.code==='ENOENT')return [];throw e;});
const outcomes=await rows('review-outcomes.jsonl').catch(e=>{if(e.code==='ENOENT')return [];throw e;});
const summary=JSON.parse(await readFile(out+'/summary.json','utf8'));
const provenance=JSON.parse(await readFile(out+'/provenance.json','utf8'));
assert.equal(summary.actorProtocol,'review-progress-v2');
assert.deepEqual(provenance.actorFreeze,freeze);
const actor=createReviewActor(grade),history={reads:[],actions:[]};let used=0;
const oldDisagreements=[];
for(let i=0;i<decisions.length;i++){
 const r=decisions[i];assert.deepEqual(r.history,history);assert.equal(r.row.goal,c.goal);assert.equal(r.server.submissions,0);
 const evaluated=actor.evaluate(r.row,r.view,r.events,r.server,history,r.reviewObservation);
 assert.deepEqual(evaluated.originalScore,r.originalScore);
 assert.deepEqual(evaluated.score,r.score);assert.deepEqual(evaluated.review,r.review);
 if(JSON.stringify(r.originalScore)!==JSON.stringify(r.score))oldDisagreements.push(i+1);
 if(i>=actions.length)continue;
 const action=actions[i].action;assert.deepEqual(action,r.score.action);assert.equal(actions[i].number,i+1);
 history.actions.push(action);if(action.kind==='read')history.reads.push(action);
 if(action.kind==='read'){
  const saved=outcomes[used++];assert.equal(saved.actionNumber,i+1);
  assert.equal(saved.performed,true);assert.equal(saved.reported,true);
  const confirmed=actor.confirm(evaluated,saved.freshObservation,{performed:saved.performed,reported:saved.reported,cancelled:false});
  assert.deepEqual(confirmed,saved.confirmation);
 }
}
assert.equal(used,outcomes.length);assert.equal(turns.length-1,actions.length);
assert.deepEqual(turns[0],{kind:'initial goal',text:c.goal,guide:c.guide});
assert.ok(turns.slice(1).every(r=>r.kind==='completion'&&r.text==='我完成了'));
const last=decisions.at(-1);
assert.equal(summary.workflow.complete,!!(last.score.pass&&last.score.terminal));
assert.equal(summary.workflow.userActions,actions.length);assert.deepEqual(summary.workflow.state,last.score.state);
assert.equal(new Set(decisions.map(r=>r.view.shellUrl)).size,1);
console.log(JSON.stringify({protocol:'review-progress-v2',observations:decisions.length,actions:actions.length,
 reads:history.reads.length,complete:summary.workflow.complete,submissions:last.server.submissions,
 originalScoreRecomputed:true,originalScoreDisagreementObservations:oldDisagreements}));
