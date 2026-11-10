import test from 'node:test';
import assert from 'node:assert/strict';
import {validateGuidance,taskFormContext} from '../lib/guidance.mjs';
import {createController} from '../lib/controller.mjs';
import {createTaskFlow} from '../lib/task-flow.mjs';

const guide=[{id:'d0',kind:'guide-excerpt',label:'Synthetic guide',text:'Access mode should be Guided.'}];
const native={empty:true,required:true,invalid:true};
const entry=(patch={})=>({id:'p0',kind:'form-field',label:'Access mode',text:'Form field: Access mode',
 ui:{enabled:true,ambiguous:false,naming:'visible',section:'Archive',widget:'combobox',options:[],expanded:false,fieldState:{...native},...patch}});
const page=e=>({version:1,source:'manual',timestamp:Date.now(),confidence:1,dwellMs:0,
 page:{id:'page',title:'Synthetic choices',evidence:[e],coverage:{scope:'visible_declared_fields',visibleControls:1,visibleFields:1,namedFields:1,returnedFields:1,
 unnamedFields:0,unsupportedFields:0,unsupportedFrames:0,unsupportedGroups:0,truncated:false,observedRequiredEmpty:1,observedInvalid:1,complete:false}},
 region:{id:'overview',label:'Current choices',excerpt:'Synthetic archive setup'}});
const raw=(patch={})=>({status:'ready',mode:'steps',summary:'选择办理方式。',sourceIds:['p0','d0'],clarification:null,missing:[],
 nextStep:{uiAction:'select',targetId:'p0',sourceIds:['p0','d0'],materials:[],preconditions:[],
 instruction:'选择方式。',expectedObservation:'Unobserved choice has been selected.',...patch}});
function check(candidate=raw(),target=entry(),known=['Use Guided and stop before submitting.']){
 return validateGuidance(candidate,{selection:page(target),decision:{mode:'steps',revision:1},extraEvidence:guide,
 formContext:{knownText:known}});
}

test('closed unknown choices get a self-contained manual opening step, not a selection or invented expected value',()=>{
 for(const naming of ['visible','accessible'])for(const patch of [{},{valueText:'Guided'},{valueText:'Invented'}, {uiAction:'open'}]){
  const g=check(raw(patch),entry({naming}));
  assert.equal(g.status,'ready');assert.equal(g.nextStep.uiAction,'open');
  assert.equal(g.nextStep.pageControl.choiceDisclosure,true);
  assert.match(g.nextStep.instruction,/展开/);assert.match(g.nextStep.instruction,/不要选择新项/);
  assert.match(g.nextStep.instruction,/完成了/);assert.match(g.nextStep.expectedObservation,/尚未完成选择/);
  assert.doesNotMatch(g.nextStep.instruction+g.nextStep.expectedObservation,/Guided|Invented|Unobserved/);
  assert.equal(g.summary,g.nextStep.instruction);
  assert.equal(g.nextStep.valueText,undefined);
 }
});

test('an expanded list needs observed, sourced choices and never repeats an opening as if it selected a value',()=>{
 const expanded=entry({expanded:true,options:['Guided','Independent']});
 const good=check(raw({valueText:'Guided'}),expanded);
 assert.equal(good.nextStep.uiAction,'select');assert.match(good.nextStep.instruction,/选择「Guided」/);
 assert.match(good.nextStep.expectedObservation,/「Guided」/);assert.equal(good.nextStep.pageControl.choiceDisclosure,undefined);
 for(const valueText of ['Independent','Not on page',undefined]){
  const g=check(raw({valueText}),expanded);
  assert.equal(g.nextStep,null);assert.equal(g.replan.validation.issue,'choice_value_not_grounded');
 }
 const noOptions=check(raw(),entry({expanded:true}));
 assert.equal(noOptions.nextStep,null);
 assert.equal(noOptions.replan.validation.issue,'choice_options_not_observed');
 assert.equal(check(raw({uiAction:'open'}),expanded).nextStep,null);
});

test('existing entries are retained and unbound expected prose is removed without opening or replacing the choice',()=>{
 for(const valueText of [undefined,'Guided','Unobserved']){
  const g=check(raw({valueText}),entry({fieldState:{empty:false,invalid:false,required:true}}));
  assert.equal(g.nextStep.uiAction,'select');
  assert.equal(g.nextStep.pageControl.choiceDisclosure,undefined);
  assert.match(g.nextStep.instruction,/已有内容/);assert.match(g.nextStep.instruction,/相符时保留/);
  assert.doesNotMatch(g.nextStep.instruction,/展开/);
  assert.match(g.nextStep.expectedObservation,/对照原始材料核对/);
  assert.doesNotMatch(g.nextStep.expectedObservation,/Guided|Unobserved/);
 }
});

test('disabled, readonly, ambiguous and locate-only fields do not gain opening permission; ordinary reads stay reads',()=>{
 for(const patch of [{enabled:false},{readOnly:true},{ambiguous:true}]){
  const g=check(raw(),entry(patch));assert.equal(g.nextStep,null);
 }
 const located=check(raw(),entry(),['只定位，不要点击网页控件。']);
 assert.equal(located.nextStep.uiAction,'locate');assert.equal(located.nextStep.pageControl.choiceDisclosure,undefined);
 assert.match(located.nextStep.instruction,/不要展开或修改选择/);
 assert.match(located.nextStep.expectedObservation,/没有展开或修改/);
 const read=check(raw({uiAction:'read'}));
 assert.equal(read.nextStep.uiAction,'read');assert.equal(read.nextStep.pageControl.choiceDisclosure,undefined);
 assert.match(read.nextStep.instruction,/查看/);
 for(const widget of ['checkbox','radio']){
  const g=check(raw({checked:true}),entry({widget,fieldState:{empty:true,invalid:true,required:true,checked:false}}));
  assert.equal(g.nextStep.uiAction,'select');assert.equal(g.nextStep.pageControl.choiceDisclosure,undefined);
 }
});

function flowFixture(){
 const state={expanded:false,options:[],field:{...native},pageKey:'document',missing:false,readOnly:false};
 const snapshots=[];let flow,expansions=0,writes=0,calls=0,cues=0;
 const controller=createController({automatic:false,cooldownMs:0,guide:async(selection,_question,_signal,context)=>{
  calls++;const progress=flow.context().taskProgress;snapshots.push(structuredClone(progress));
  const options={selection,decision:context.decision,extraEvidence:guide,taskTurn:progress.userTurn,
   formContext:taskFormContext(progress,context)};
  const candidate=raw({...(state.expanded?{valueText:'Guided'}:{})});
  candidate.missing=[{field:'Access mode',blocking:true,handling:'leave_unchanged'}];
  const guidance=validateGuidance(candidate,options);
  return {text:guidance.summary,guidance};
 }});
 const browser={state:()=>({connected:true}),open:async()=>{},taskPage:async()=>({key:state.pageKey}),
  overview:async()=>{const p=page(entry({expanded:state.expanded,options:state.options,fieldState:state.field?{...state.field}:undefined,readOnly:state.readOnly}));
   if(state.missing)p.page.evidence=[];controller.attention(p);},
  taskCue:async()=>{cues++;},clearTaskCue:async()=>{},expandTaskTarget:async()=>{expansions++;throw Error('combobox must remain manual');},
  openTaskTarget:async()=>{writes++;}};
 flow=createTaskFlow({controller,browser,intervalMs:0,refreshReuseMs:0});
 return {flow,state,snapshots,counts:()=>({calls,expansions,writes,cues}),
  start:()=>flow.start({goal:'Use Guided. Do not submit.',url:'https://example.org',guide:{title:'Synthetic guide',text:guide[0].text}}),
  done:()=>{const s=flow.state();return flow.message({text:'我完成了',taskId:s.id,revision:s.revision});},
  close(){flow.close();controller.close();}};
}

test('fresh opening confirmation advances to a sourced selection but does not clear an empty native or business requirement',async()=>{
 const f=flowFixture();try{
  await f.start();assert.equal(f.flow.state().current.uiAction,'open');
  assert.equal(f.counts().expansions,0);assert.equal(f.counts().writes,0);
  f.state.expanded=true;f.state.options=['Guided','Independent'];
  await f.done();
  const report=f.snapshots.at(-1).completionReport;
  assert.equal(report.actionStatus,'user-confirmed');assert.equal(report.step.uiAction,'open');
  assert.equal(report.nativeState.empty,true);assert.equal(report.observation,'invalid');
  assert.equal(f.flow.state().completed.length,1);assert.equal(f.flow.state().completed[0].uiAction,'open');
  assert.equal(f.flow.state().businessGaps.length,1);
  assert.equal(f.flow.state().current.uiAction,'select');assert.match(f.flow.state().current.instruction,/选择「Guided」/);
  assert.equal(f.counts().writes,0);assert.equal(f.counts().expansions,0);
  await f.done();assert.equal(f.snapshots.at(-1).completionReport.actionStatus,'native-contradiction');
  assert.equal(f.flow.state().completed.length,1);assert.equal(f.flow.state().businessGaps.length,1);
 }finally{f.close();}
});

test('a closed, stale or missing disclosure is not recorded as opened merely from a completion report',async()=>{
 for(const change of ['still-closed','new-document','missing','readonly']){
  const f=flowFixture();try{
   await f.start();
   if(change==='new-document'){f.state.pageKey='changed-document';f.state.expanded=true;f.state.options=['Guided'];}
   if(change==='missing')f.state.missing=true;
   if(change==='readonly'){f.state.readOnly=true;f.state.expanded=true;f.state.options=['Guided'];}
   await f.done();
   assert.equal(f.snapshots.at(-1).completionReport.actionStatus,'expansion-not-observed');
   assert.equal(f.flow.state().completed.length,0);assert.equal(f.flow.state().businessGaps.length,1);
   assert.equal(f.counts().writes,0);assert.equal(f.counts().expansions,0);
  }finally{f.close();}
 }
});

test('a custom choice with no native value state retains unknown readiness after manual expansion',async()=>{
 const f=flowFixture();try{
  f.state.field=null;
  await f.start();f.state.expanded=true;f.state.options=['Guided'];
  await f.done();
  const report=f.snapshots.at(-1).completionReport;
  assert.equal(report.actionStatus,'user-confirmed');assert.equal(report.observation,'unknown');assert.equal(report.nativeState,null);
  assert.equal(f.flow.state().completed[0].uiAction,'open');assert.equal(f.flow.state().businessGaps.length,1);
  assert.equal(f.flow.state().current.uiAction,'select');assert.equal(f.counts().writes,0);
 }finally{f.close();}
});
