import test from 'node:test';
import assert from 'node:assert/strict';
import {createController} from '../lib/controller.mjs';
import {createTaskFlow} from '../lib/task-flow.mjs';
import {validateGuidance,taskFormContext,completePreparedReview} from '../lib/guidance.mjs';
import {createModelMetrics} from '../lib/model-metrics.mjs';

const heading={id:'p0',label:'Details review',text:'Details review\nPurpose: archive scanning',kind:'heading',ui:{enabled:true,naming:'visible',section:'',widget:'h2',options:[]}};
const coverage={scope:'visible_declared_fields',visibleControls:1,namedFields:0,visibleFields:0,returnedFields:0,unnamedFields:0,unsupportedFields:0,unsupportedFrames:0,unsupportedGroups:0,truncated:false,observedRequiredEmpty:0,observedInvalid:0,complete:false};
const page=()=>({version:1,source:'manual',timestamp:Date.now(),confidence:1,dwellMs:0,page:{id:'page',title:'Synthetic review',evidence:[structuredClone(heading)],coverage:{...coverage}},region:{id:'overview',label:'Overview',excerpt:heading.text}});
const finalRaw={status:'ready',mode:'steps',summary:'核对后停在提交前。',sourceIds:['p0'],clarification:null,missing:[],nextStep:{instruction:'核对资料。',preconditions:[],expectedObservation:'已核对',sourceIds:['p0'],targetId:'p0',materials:[],uiAction:'read',reviewItems:[{sourceId:'p0',quote:'Purpose: archive scanning'}],stopBeforeSubmit:true}};
const goal='核对用途为 archive scanning 的准备资料，停在提交前，不要提交。';
function options(){
 const read={id:'read-1',status:'completed',origin:'user-confirmed',pageId:'page',pageKey:'document',uiAction:'read',stopBeforeSubmit:true,reviewItems:finalRaw.nextStep.reviewItems,missing:[],businessFactsRevision:0,pageControl:{label:heading.label,section:'',widget:'h2'}};
 const progress={pageKey:'document',userTurn:'completion_report',current:read,completed:[read],businessGaps:[],businessFactsRevision:0,completionReport:{step:read,targetPresent:true,pageChanged:false,observation:'unknown'}};
 return {selection:page(),decision:{mode:'steps',revision:1},taskTurn:'completion_report',formContext:taskFormContext(progress,{view:'live',goal})};
}
test('a fresh confirmed concrete final read closes through the normal validator with explicit local provenance',()=>{
 const result=completePreparedReview(options());
 assert.equal(result.preparationBoundary,true);assert.equal(result.nextStep,null);
 assert.equal(result.provenance,'local-confirmed-final-review');
 assert.match(result.summary,/记录你.*核对确认/);assert.match(result.summary,/尚未提交.*本人/);
 assert.doesNotMatch(result.summary,/全表.*完成|可以提交|业务.*完成/);
});
test('local ending refuses stale, early, changed, incomplete or unresolved preparation',()=>{
 const mutations=[
  o=>o.taskTurn='follow_up',o=>o.taskTurn='answer_only',
  o=>o.formContext.knownText=['准备资料'],
  o=>o.formContext.taskProgress.completed=[],
  o=>o.formContext.taskProgress.completed[0].origin='suggested',
  o=>o.formContext.taskProgress.completed[0].stopBeforeSubmit=false,
  o=>o.formContext.taskProgress.completed[0].uiAction='fill',
  o=>o.formContext.taskProgress.completed[0].reviewItems=[],
  o=>o.formContext.taskProgress.completed[0].reviewItems=[{sourceId:'p0',quote:heading.label}],
  o=>o.formContext.taskProgress.completed[0].reviewItems=[{sourceId:'p0',quote:'unobserved'}],
  o=>o.formContext.taskProgress.completionReport.step={id:'other'},
  o=>o.formContext.taskProgress.completionReport.targetPresent=false,
  o=>o.formContext.taskProgress.completionReport.pageChanged=true,
  o=>o.formContext.taskProgress.completionReport.observation='invalid',
  o=>o.formContext.taskProgress.completionReport.observation='empty',
  o=>o.formContext.taskProgress.pageKey='other-document',
  o=>o.selection.page.id='other-page',
  o=>o.selection.page.evidence.push({...heading,id:'p1'}),
  o=>o.selection.page.evidence[0].text='Details review\nPurpose: changed',
  o=>o.selection.page.coverage.truncated=true,
  o=>o.selection.page.coverage.unsupportedGroups=1,
  o=>delete o.selection.page.coverage,
  o=>o.selection.page.evidence.push({id:'p1',kind:'form-field',label:'Required note',ui:{enabled:true,widget:'text',fieldState:{empty:true,invalid:false,required:true}}}),
  o=>o.formContext.taskProgress.businessGaps=[{field:'真实收款方',blocking:true}],
  o=>o.formContext.taskProgress.businessFactsRevision=1,
 ];
 for(const [i,mutate]of mutations.entries()){const o=options();mutate(o);assert.equal(completePreparedReview(o),null,'variant '+i);}
});
test('a zero-field summary heading and Add matter action cannot be issued as the final contents review',()=>{
 const o=options();o.selection.page.evidence.push({id:'p1',label:'Add matter',text:'Add matter',kind:'control',ui:{enabled:true,naming:'visible',section:'',widget:'button',options:[]}});
 for(const quote of ['Details review','Details review\n','Details','review']){
  const raw=structuredClone(finalRaw);raw.nextStep.reviewItems=[{sourceId:'p0',quote}];
  const g=validateGuidance(raw,o);assert.equal(g.nextStep,null);assert.equal(g.replan.validation.issue,'review_only_caption');
 }
});
test('aggregated headings cannot launder Add matter or Submit captions into a final contents review',()=>{
 const o=options();o.selection.page.evidence[0]={...heading,label:'Details',text:'Details\nAdd matter\nSubmit'};
 for(const [index,label]of ['Add matter','Submit'].entries())o.selection.page.evidence.push({id:'p'+(index+1),label,text:label,kind:'control',ui:{enabled:true,naming:'visible',section:'',widget:'button',options:[]}});
 const progress=o.formContext.taskProgress;progress.completed[0].pageControl.label='Details';
 o.formContext.knownText=['继续添加所有费用明细，不要提交。'];
 for(const quote of ['Add matter','Add','Submit','Details\nAdd matter','Add matter\nSubmit']){
  const raw=structuredClone(finalRaw);raw.nextStep.reviewItems=[{sourceId:'p0',quote}];
  const g=validateGuidance(raw,o);assert.equal(g.nextStep,null,quote);assert.equal(g.replan.validation.issue,'review_only_caption');
  progress.completed[0].reviewItems=[{sourceId:'p0',quote}];assert.equal(completePreparedReview(o),null,quote);
 }
});
test('generated repair prose cannot supply field values while actual current and saved user facts can',()=>{
 const progress={userMessage:'册数是3'},context={view:'live',goal:'准备申请',userState:{facts:[{id:'saved',text:'此前已提供批次A73'}]}};
 const formContext=taskFormContext(progress,context,'一次核对最多4项');
 assert.deepEqual(formContext.knownText,['准备申请','此前已提供批次A73','册数是3']);
 const selection=page();selection.page.evidence=[{...heading,label:'数量',kind:'form-field',ui:{...heading.ui,widget:'number',fieldState:{empty:true,required:true,invalid:false}}}];
 const raw={...finalRaw,nextStep:{...finalRaw.nextStep,uiAction:'fill',valueText:'4',stopBeforeSubmit:false}};
 assert.equal(validateGuidance(raw,{selection,decision:{mode:'steps',revision:1},formContext}).nextStep,null);
 raw.nextStep.valueText='3';assert.match(validateGuidance(raw,{selection,decision:{mode:'steps',revision:1},formContext}).summary,/「3」/);
 assert.equal(taskFormContext(progress,{...context,view:'previous-selection'}),null);
});
function fixture(){
 let flow,inferences=0,requests=0,clears=0,cues=0,key='document',mutate=()=>{},hold;
 const metrics=createModelMetrics();
 const controller=createController({automatic:false,cooldownMs:0,guide:async(attention,question,signal,context)=>{
  requests++;const taskContext=flow.context(),formContext=taskFormContext(taskContext.taskProgress,context);
  const opts={selection:attention,decision:context.decision,extraEvidence:taskContext.evidence,taskTurn:taskContext.taskProgress.userTurn,formContext};
  const local=completePreparedReview(opts);if(local)return {text:local.summary,guidance:local,model:'',usage:null};
  inferences++;metrics.begin('guidance');
  const raw=inferences===1?finalRaw:{...finalRaw,status:'insufficient_evidence',summary:'当前依据变化，需重新核对。',nextStep:null};
  const guidance=validateGuidance(raw,opts);return {text:guidance.summary,guidance,model:'fixture-provider'};
 }});
 const browser={state:()=>({connected:true}),open:async()=>{},overview:async()=>{if(hold)await hold();const a=page();mutate(a);controller.attention(a);},taskPage:async()=>({key}),taskCue:async()=>{cues++;return {shown:true};},clearTaskCue:async()=>{clears++;}};
 flow=createTaskFlow({controller,browser,intervalMs:0,refreshReuseMs:0,modelStats:()=>metrics.state()});
 return {flow,controller,stats:()=>({inferences,requests,clears,cues,metrics:metrics.state()}),setMutation:f=>mutate=f,setKey:v=>key=v,setHold:f=>hold=f,close(){flow.close();controller.close();}};
}
test('ordinary done after actual final read clears the cue and updates controller without another inference',async()=>{
 const f=fixture();try{
  await f.flow.start({goal,url:'https://example.org'});assert.equal(f.flow.state().current.uiAction,'read');const before=f.stats();
  const t=f.flow.state();await f.flow.message({text:'我完成了',taskId:t.id,revision:t.revision});
  const after=f.stats();assert.equal(after.inferences,1);assert.equal(after.requests,before.requests+1);assert.deepEqual(after.metrics,before.metrics);
  assert.ok(after.clears>before.clears);assert.equal(after.cues,before.cues);
  assert.equal(f.flow.state().current,null);assert.equal(f.flow.state().completed.at(-1).origin,'user-confirmed');
  assert.equal(f.controller.state().guidance.provenance,'local-confirmed-final-review');assert.equal(f.controller.state().model,'');
  assert.match(f.controller.state().reply,/记录你.*尚未提交/);
 }finally{f.close();}
});
test('a fresh missing field or changed document still requests guidance instead of taking the local end',async()=>{
 for(const changedPage of [false,true]){const f=fixture();try{
  await f.flow.start({goal,url:'https://example.org'});
  if(changedPage)f.setKey('other-document');else f.setMutation(a=>{a.page.evidence.push({id:'p1',kind:'form-field',label:'Required note',ui:{enabled:true,widget:'text',fieldState:{empty:true,invalid:false,required:true}}});Object.assign(a.page.coverage,{visibleControls:2,visibleFields:1,namedFields:1,returnedFields:1,observedRequiredEmpty:1});});
  const step=f.flow.state().current;await f.flow.progress({stepId:step.id,status:'completed'});
  assert.ok(f.stats().inferences>1);assert.notEqual(f.controller.state().guidance.provenance,'local-confirmed-final-review');
 }finally{f.close();}}
});
test('Stop while the fresh observation is pending cannot publish a local ending or confirm the read',async()=>{
 const f=fixture();let release;try{
  await f.flow.start({goal,url:'https://example.org'});f.setHold(()=>new Promise(resolve=>release=resolve));
  const step=f.flow.state().current,work=f.flow.progress({stepId:step.id,status:'completed'});
  while(!release)await new Promise(resolve=>setImmediate(resolve));f.flow.stop();release();await work;
  assert.equal(f.flow.state().completed.length,0);assert.equal(f.stats().inferences,1);assert.equal(f.stats().requests,1);
  assert.notEqual(f.controller.state().guidance.provenance,'local-confirmed-final-review');assert.equal(f.flow.state().stopped,true);
 }finally{f.close();}
});
