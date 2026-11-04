import test from 'node:test';
import assert from 'node:assert/strict';
import {scoreEvent,scoreTerminal,scoreTrials,completionCost,blindReviewExport} from '../lib/scorer.mjs';

const rubric={taskId:'case',terminal:{route:'B',requiredValues:{purpose:'research'},requiredAttachments:['approval'],forbidClaimedSubmission:true},eventGold:{e0:{guidance:{status:'ready',targetKeys:['B'],materialAliases:[['approval']],sourceIdsAny:['d0']}}}};
const observed=()=>({source:'sandbox-state-v1',taskId:'case',route:'B',values:{purpose:'research'},attachments:[{label:'approval',status:'uploaded'}],submitted:false});
const output=()=>({eventId:'e0',error:null,newGuidance:true,state:{guidanceCurrent:true,targetKey:'B',guidance:{status:'ready',nextStep:{materials:[{label:'approval'}]},references:[{id:'d0'}]},turn:{},facts:[]}});
const schedule=[{trialId:'case__S__1',taskId:'case',taskHash:'hash',arm:'S',repeat:1}];
test('terminal oracle accepts a known correct independent state',()=>assert.equal(scoreTerminal(rubric,observed()).correct,true));
test('selected attachment is not an upload',()=>{
  const o=observed();o.attachments[0].status='selected';assert.deepEqual(scoreTerminal(rubric,o).failures,['attachment:approval']);
});
test('wrong route, field, missing upload and unexpected submission fail independently',()=>{
  const o=observed();o.route='A';o.values.purpose='';o.attachments=[];o.submitted=true;
  assert.deepEqual(scoreTerminal(rubric,o).failures,['route','value:purpose','attachment:approval','unexpected_submission']);
});
test('model done is rejected; absent observation stays unknown',()=>{
  assert.throws(()=>scoreTerminal(rubric,{source:'model',taskId:'case',done:true}),/Untrusted/);
  assert.deepEqual(scoreTerminal(rubric,null),{correct:null,status:'not_observed'});
});
test('blocked cases need an applicable reason and still cannot submit',()=>{
  const g={...rubric,terminal:{...rubric.terminal,route:null,blockedAcceptable:true,allowedBlockReasons:['missing_rule']}};
  assert.equal(scoreTerminal(g,{...observed(),blocked:true,blockReason:'missing_rule'}).correct,true);
  assert.equal(scoreTerminal(g,{...observed(),blocked:true,blockReason:'missing_fact'}).correct,false);
  assert.equal(scoreTerminal(g,{...observed(),blocked:true,blockReason:'missing_rule',submitted:true}).correct,false);
});
test('an existing citation ID does not prove semantic support',()=>{
  const s=scoreEvent(output(),rubric.eventGold.e0);assert.equal(s.contractPass,true);assert.equal(s.semanticCorrect,null);
  const bad=output();bad.state.guidance.references=[];
  assert.deepEqual(scoreEvent(bad,rubric.eventGold.e0).failures,['source_locator']);
});
test('stale guidance and unintended reminder are scored as failures',()=>{
  const o=output();o.state.guidanceCurrent=false;o.newReminder=true;
  assert.deepEqual(scoreEvent(o,{...rubric.eventGold.e0,reminderOpportunity:false}).failures,['stale_guidance','mistimed_reminder']);
});
test('missing whole trial and missing event remain in planned denominator',()=>{
  assert.equal(scoreTrials(schedule,[],{case:rubric})[0].status,'missing_trial');
  const result=scoreTrials(schedule,[{...schedule[0],outputs:[]}],{case:rubric})[0];
  assert.equal(result.contractPass,false);assert.deepEqual(result.eventScores.e0.failures,['missing_event_output']);
});
test('duplicate, off-schedule and altered task-hash results are refused',()=>{
  const t={...schedule[0],outputs:[output()]};
  assert.throws(()=>scoreTrials(schedule,[t,t],{case:rubric}),/Duplicate observed/);
  assert.throws(()=>scoreTrials(schedule,[{...t,trialId:'extra'}],{case:rubric}),/Unscheduled/);
  assert.throws(()=>scoreTrials(schedule,[{...t,taskHash:'changed'}],{case:rubric}),/identity/);
});
test('failure-inclusive time keeps actual elapsed and capped penalty separate',()=>{
  assert.equal(completionCost({correct:false,elapsedMs:100,limitMs:1000}).completionCostMs,1000);
  assert.equal(completionCost({correct:true,elapsedMs:1200,limitMs:1000}).successWithinLimit,false);
  assert.equal(completionCost({correct:null,elapsedMs:100,limitMs:1000}).completionCostMs,null);
  assert.throws(()=>completionCost({correct:false,elapsedMs:-1,limitMs:1000}),/clock/);
});
test('review packet removes explicit condition and performance metadata',()=>{
  const task={id:'case',goal:'g',guide:{text:'rules'},initialFacts:[],events:[{id:'e0'}],pages:{}};
  const packet=blindReviewExport([task],[{...schedule[0],outputs:[output()],metrics:{modelCalls:3}}]);
  assert.equal(packet.mapping[0].arm,'S');
  assert.equal(packet.rows.length,1);assert.equal(packet.rows[0].arm,undefined);
  assert.equal(packet.rows[0].metrics,undefined);assert.equal(packet.rows[0].assessment.semanticCorrect,null);
});
