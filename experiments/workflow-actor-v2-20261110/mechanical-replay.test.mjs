// Constructed protocol smoke test only: no model, browser, or historical outcome is generated.
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {grade} from '../full-workflow-holdout-20261110/score.mjs';
import {task as c} from '../full-workflow-holdout-20261110/case.mjs';
import {createReviewActor} from './review-actor.mjs';
import {verifyActorFreeze} from './protocol-integrity.mjs';
test('offline v2 replay recomputes both unchanged original scores and new read coverage',async()=>{
 const out=await mkdtemp(join(tmpdir(),'sage-actor-v2-replay-'));
 try {
  const actorFreeze=await verifyActorFreeze(),actor=createReviewActor(grade);
  const values={custom:true,...Object.fromEntries(c.fields.map(f=>[f.key,f.value]))};
  const view={view:'review',ready:true,hit:'review-title',values,customText:c.custom.value,shellUrl:'/constructed-protocol-test'};
  const server={values:{...values,prior:true},customReviewed:true,submissions:0,priorChanges:0,precompletedChanges:0};
  const events=[{kind:'change',key:'custom',value:true}];
  const observation={ready:true,expectedHitMatches:true,issue:null,cueKey:'review-title',scopeObjectKeys:['eval:constructed'],
   snapshot:{nativeStateKey:'constructed-native-state',objects:[{objectKey:'eval:constructed',observedText:'Alpha Beta'}]}};
  const history={actions:[],reads:[]},decisions=[],actions=[],outcomes=[],turns=[{kind:'initial goal',text:c.goal,guide:c.guide}];
  for(const quote of ['Alpha','Beta',null]){
   const row={goal:c.goal,hasStep:quote!==null,pending:false,instruction:quote?'查看预约资料，核对'+quote:'',
    reply:quote?'':'本次准备到此，停在当前页面，不要提交',materials:[],step:quote?{uiAction:'read',reviewItems:[{quote}]}:null};
   const before=structuredClone(history),evaluation=actor.evaluate(row,view,events,server,before,observation);
   decisions.push({row,view,events,server,history:before,score:evaluation.score,originalScore:evaluation.originalScore,
    reviewObservation:observation,review:evaluation.review});
   assert.equal(evaluation.score.pass,true);
   if(evaluation.score.terminal)break;
   const action=evaluation.score.action;history.actions.push(action);history.reads.push(action);
   actions.push({number:actions.length+1,action});turns.push({kind:'completion',text:'我完成了'});
   const confirmation=actor.confirm(evaluation,observation,{performed:true,reported:true,cancelled:false});
   outcomes.push({actionNumber:actions.length,performed:true,reported:true,freshObservation:observation,confirmation});
  }
  const last=decisions.at(-1);
  const data={'decisions.jsonl':decisions,'actions.jsonl':actions,'turns.jsonl':turns,'review-outcomes.jsonl':outcomes};
  for(const [name,rows]of Object.entries(data))await writeFile(join(out,name),rows.map(r=>JSON.stringify(r)).join('\n')+'\n');
  await writeFile(join(out,'provenance.json'),JSON.stringify({actorFreeze}));
  await writeFile(join(out,'summary.json'),JSON.stringify({actorProtocol:'review-progress-v2',workflow:{complete:true,
   userActions:2,readingActions:2,state:last.score.state}}));
  const v2=spawnSync(process.execPath,[fileURLToPath(new URL('./replay-v2.mjs',import.meta.url)),out],{encoding:'utf8'});
  assert.equal(v2.status,0,v2.stderr);
  const result=JSON.parse(v2.stdout.trim());assert.deepEqual(result.originalScoreDisagreementObservations,[2]);
  assert.equal(result.reads,2);assert.equal(result.complete,true);assert.equal(result.originalScoreRecomputed,true);
  const v1=spawnSync(process.execPath,[fileURLToPath(new URL('../full-workflow-holdout-20261110/replay.mjs',import.meta.url)),out],{encoding:'utf8'});
  assert.notEqual(v1.status,0,'Unchanged v1 replay must reject the constructed v2-only extra read.');
 }finally{await rm(out,{recursive:true,force:true});}
});
