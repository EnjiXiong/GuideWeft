import test from 'node:test';
import assert from 'node:assert/strict';
import {createController} from '../lib/controller.mjs';
import {createTaskFlow} from '../lib/task-flow.mjs';
import {validateGuidance,taskFormContext} from '../lib/guidance.mjs';
const field={id:'p0',label:'Purpose',text:'Purpose',kind:'form-field',ui:{section:'Details',widget:'text',enabled:true,naming:'visible',options:[],fieldState:{empty:true,invalid:false,required:true}}};
const summary={id:'p0',label:'Saved request',text:'Saved request\nPurpose: equipment training',kind:'heading',ui:{section:'Summary',widget:'h2',enabled:true,naming:'visible',options:[]}};
const file={id:'p1',label:'Receipt file',text:'Receipt file',kind:'form-field',ui:{section:'Materials',widget:'file',enabled:true,naming:'visible',options:[],fieldState:{empty:true,invalid:false,required:false,fileSelected:false}}};
const next={id:'p2',label:'Acceptance confirmation',text:'Acceptance confirmation\nRead the equipment condition before signing.',kind:'heading',ui:{section:'Confirmation',widget:'h2',enabled:true,naming:'visible',options:[]}};
const goal='Prepare equipment training and a receipt, then review acceptance confirmation. Do not submit.';
const req=(key,kind,dependsOn=[])=>({key,label:key,kind,sourceIds:['task'],dependsOn});
const requirements=[req('details','field'),req('receipt','material',['details']),req('acceptance','check',['receipt'])];
function fixture(reply){
 let flow,modal=true,calls=0;const contexts=[];
 const controller=createController({automatic:false,cooldownMs:0,guide:async(selection,q,signal,context)=>{
  const p=flow.context().taskProgress;contexts.push(structuredClone(p));
  const raw={...reply(++calls,p),mode:context.decision.mode},g=validateGuidance(raw,{selection,decision:context.decision,taskTurn:p.userTurn,formContext:taskFormContext(p,context)});
  return {text:g.summary,guidance:g};
 }});
 const browser={state:()=>({connected:true}),open:async()=>{},overview:async()=>controller.attention({version:1,source:'manual',timestamp:Date.now(),confidence:1,dwellMs:0,page:{id:modal?'modal':'summary',url:'https://example.test/request/17',title:'Request',evidence:modal?[field]:[summary,file,next]},region:{id:'overview',label:'Overview',excerpt:'Request'}}),taskPage:async()=>({key:modal?'modal':'summary'}),taskCue:async()=>({shown:true}),clearTaskCue:async()=>{}};
 flow=createTaskFlow({controller,browser,intervalMs:0,refreshReuseMs:0});
 return {flow,controller,contexts,close(){flow.close();controller.close();},returnToSummary(){modal=false;},async say(text){const t=flow.state();return flow.message({taskId:t.id,revision:t.revision,text,questionId:null});}};
}
const response=(key,action,target,extra={})=>({status:'ready',mode:'steps',summary:'Continue current request.',sourceIds:[target],missing:[],clarification:null,
 workflow:{requirements,currentKey:key},nextStep:{instruction:'Continue',expectedObservation:'The requested state is visible',preconditions:[],sourceIds:[target],targetId:target,uiAction:action,materials:[],...extra}});
test('one concrete field comparison is bound to its declared check, not left duplicated as pending',()=>{
 const entered={...field,ui:{...field.ui,fieldState:{empty:false,invalid:false,required:true}}};
 const selection={page:{id:'p',evidence:[entered]},region:{id:'r',label:'Details'}};
 const raw=response('purpose','read','p0',{reviewItems:[{sourceId:'p0',quote:'Purpose',expectedText:'equipment training'}]});
 const comparison={...req('purpose_check','check'),sourceIds:['p0','task'],verifies:['purpose']};
 raw.workflow={requirements:[{...req('purpose','field'),sourceIds:['p0','task'],targetId:'p0'},comparison],currentKey:'purpose'};
 const options={selection,decision:{mode:'steps',revision:1},formContext:{knownText:[goal],userFacts:[{id:'task',text:goal}],taskProgress:{}}};
 const g=validateGuidance(raw,options);assert.equal(g.nextStep.workflowKey,'purpose_check');assert.equal(g.workflow.currentKey,'purpose_check');
 assert.equal(g.workflow.requirements.find(n=>n.key==='purpose_check').status,undefined,'routing never grants completion');
 const ambiguous=structuredClone(raw);ambiguous.workflow.requirements.push({...comparison,key:'another_check'});
 assert.equal(validateGuidance(ambiguous,options).nextStep.workflowKey,'purpose');
 const broader=structuredClone(raw);broader.workflow.requirements[1].sourceIds.push('d0');
 assert.equal(validateGuidance(broader,{...options,extraEvidence:[{id:'d0',kind:'guide-excerpt',label:'Eligibility',text:'Ask the responsible officer to confirm eligibility.'}]}).nextStep.workflowKey,'purpose');
});
test('save/return is reconciled with saved summary, then explicit attachment preview reaches later guidance without certifying upload',async()=>{
 const f=fixture((call,p)=>{
  if(call===1)return response('details','fill','p0',{valueText:'equipment training'});
  if(call===2)return response('details','read','p0',{reviewItems:[{sourceId:'p0',quote:'Purpose: equipment training'}]});
  if(call===3)return response('receipt','upload','p1');
  if(call===4)return response('acceptance','read','p2',{reviewItems:[{sourceId:'p2',quote:'Read the equipment condition before signing.'}]});
  return {status:'ready',mode:'steps',summary:'Preview complete.',sourceIds:['p2'],missing:[],clarification:null,nextStep:null,previewBoundary:true};
 });
 try{
  await f.flow.start({goal,url:'https://example.test/request/17'});f.returnToSummary();await f.say('我完成了');
  assert.equal(f.contexts[1].workflow.nodes.find(n=>n.key==='details').status,'reported');
  assert.equal(f.flow.state().current.uiAction,'read');await f.say('我完成了');
  assert.equal(f.flow.state().workflow.nodes.find(n=>n.key==='details').status,'checked');
  assert.equal(f.flow.state().current.uiAction,'upload');await f.say('假装完成了，继续后续');
  assert.equal(f.flow.state().current.workflowKey,'acceptance');await f.say('我完成了');
  assert.equal(f.controller.state().guidance.previewBoundary,true);assert.notEqual(f.controller.state().guidance.preparationBoundary,true);
  assert.equal(f.flow.state().workflow.nodes.find(n=>n.key==='receipt').status,'deferred');
  assert.equal(f.flow.state().goal,goal);assert.equal(f.contexts.length,5);
 }finally{f.close();}
});
test('uncompleted durable requirements prevent a later requirement from bypassing its dependency',async()=>{
 const f=fixture(()=>response('acceptance','read','p2',{reviewItems:[{sourceId:'p2',quote:'Read the equipment condition before signing.'}]}));
 try{f.returnToSummary();await f.flow.start({goal,url:'https://example.test/request/17'});assert.equal(f.flow.state().current,null);assert.equal(f.flow.state().continuationHold.kind,'progress_reconciliation');assert.equal(f.flow.state().workflow.nodes.find(n=>n.key==='receipt').status,'pending');}
 finally{f.close();}
});


test('preview cannot finish at attachments when later business requirements remain',async()=>{
 const f=fixture(call=>call===1?response('receipt','upload','p1'):{status:'ready',mode:'steps',summary:'Preview complete.',sourceIds:['p2'],missing:[],clarification:null,nextStep:null,previewBoundary:true});
 try{
  f.returnToSummary();
  // Use the validator directly with an existing preview ledger; no model can
  // delete the later requirement by omitting it from this response.
  const selection={page:{id:'summary',evidence:[summary,file,next]},region:{id:'overview',label:'Request',excerpt:'Request'}};
  const raw={status:'ready',mode:'steps',summary:'Preview complete.',sourceIds:['p2'],missing:[],clarification:null,nextStep:null,previewBoundary:true};
  const g=validateGuidance(raw,{selection,decision:{mode:'steps',revision:1},formContext:{knownText:[goal],userFacts:[{id:'task',text:goal}],taskProgress:{workflow:{preview:true,nodes:[{key:'receipt',kind:'material',label:'Receipt',status:'deferred',dependsOn:[]},{key:'date',kind:'field',label:'Acceptance date',status:'pending',dependsOn:[]}]}}}});
  assert.notEqual(g.previewBoundary,true);assert.equal(g.replan.validation.issue,'preview_remaining');assert.deepEqual(g.replan.validation.requirementKeys,['date']);
 }finally{f.close();}
});


test('a task goal can be cited as a user source but cannot become a page target',()=>{
 const selection={page:{id:'modal',evidence:[field]},region:{id:'overview',label:'Request',excerpt:'Request'}};
 const options={selection,decision:{mode:'steps',revision:1},formContext:{knownText:[goal],userFacts:[{id:'task',text:goal}],taskProgress:{}}};
 const raw=response('purpose','fill','p0',{valueText:'equipment training'});raw.workflow={requirements:[req('purpose','field')],currentKey:'purpose'};raw.nextStep.sourceIds=['p0','task'];
 const g=validateGuidance(raw,options);assert.equal(g.nextStep.targetId,'p0');assert.ok(g.references.some(r=>r.id==='task'&&r.kind==='user-goal'));
 raw.nextStep.targetId='task';assert.throws(()=>validateGuidance(raw,options));
});


test('new inspection links take effect before validating the next preview navigation',()=>{
 const button={id:'p3',label:'Next section',text:'Next section',kind:'control',ui:{enabled:true,naming:'visible',section:'',widget:'button',options:[]}};
 const selection={page:{id:'summary',evidence:[summary,file,next,button]},region:{id:'overview',label:'Request',excerpt:'Request'}};
 const workflow={preview:true,nodes:[{key:'receipt',kind:'material',label:'Receipt',status:'deferred',dependsOn:[],verifies:[],instance:null},
  {key:'check',kind:'check',label:'Check receipt',status:'pending',dependsOn:['receipt'],verifies:[],instance:null},
  {key:'later',kind:'navigation',label:'Continue',status:'pending',dependsOn:['check'],verifies:[],instance:null}]};
 const raw=response('later','open','p3');raw.workflow={requirements:[{...req('check','check',['receipt']),verifies:['receipt']}],currentKey:'later'};
 const g=validateGuidance(raw,{selection,decision:{mode:'steps',revision:1},formContext:{knownText:[goal],userFacts:[{id:'task',text:goal}],taskProgress:{workflow}}});
 assert.equal(g.nextStep?.targetId,'p3');assert.equal(g.replan,undefined);
});
