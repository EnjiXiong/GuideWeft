import test from 'node:test';
import assert from 'node:assert/strict';
import {createController} from '../lib/controller.mjs';
import {createTaskFlow} from '../lib/task-flow.mjs';
import {validateGuidance,taskFormContext,completePreparedReview} from '../lib/guidance.mjs';
const goal='请核对 Audit 资料并完成当前必要项，停在提交前，不要提交。';
const label='已核对资料';
function fixture({firstAction='read',widget='checkbox',state:initialState={},target='field',reviewSource='field',failAfterReport=false,stopAfterReview=false}={}){
 let flow,calls=0,modelStubs=0,cues=0,writes=0,failed=false,holdRead=null,holdGuide=null,mutate=()=>{},key='document';
 const snapshots=[];
 const native={empty:true,invalid:true,required:true,...(widget==='checkbox'?{checked:false}:{}),...initialState};
 const page=()=>{const s={version:1,source:'manual',timestamp:Date.now(),confidence:1,dwellMs:0,page:{id:'page',title:'Synthetic action semantics',evidence:[
  {id:'p0',label,kind:'form-field',text:'Form field: '+label,ui:{enabled:true,ambiguous:false,naming:'visible',section:'Current record',widget,options:[],fieldState:{...native}}},
  {id:'p1',label:'Prepared details',text:'Prepared details\nPurpose: Audit',kind:'heading',ui:{enabled:true,naming:'visible',section:'',widget:'h2',options:[]}},
  {id:'p2',label:'Open details',text:'Open details',kind:'control',ui:{enabled:true,naming:'visible',section:'',widget:'button',options:[]}}
 ],coverage:{scope:'visible_declared_fields',visibleControls:3,namedFields:1,visibleFields:1,returnedFields:1,unnamedFields:0,unsupportedFields:0,unsupportedFrames:0,unsupportedGroups:0,truncated:false,observedRequiredEmpty:native.required&&native.empty?1:0,observedInvalid:native.invalid?1:0,complete:!native.empty&&!native.invalid}},region:{id:'overview',label:'Overview',excerpt:'Synthetic action semantics'}};mutate(s);return s;};
 const item=(id,resolves=false)=>({sourceId:id,quote:id==='p0'?label:'Purpose: Audit',...(resolves?{resolvesField:label}:{})});
 const step=(action,id,reviewItems=[])=>({instruction:'处理合成页面项目',expectedObservation:'当前目标可见',preconditions:[],sourceIds:[...new Set([id,...reviewItems.map(r=>r.sourceId)])],targetId:id,materials:[],uiAction:action,...(reviewItems.length?{reviewItems}:{}),...(action==='fill'?{valueText:'Audit'}:{}),...(action==='select'?{checked:true}:{})});
 const raw=(selection,nextStep=null,missing=[])=>({status:nextStep?'ready':'insufficient_evidence',summary:'请核对当前项目。',mode:'steps',sourceIds:nextStep?.sourceIds||[selection.page.evidence[0].id],clarification:null,missing,nextStep});
 const controller=createController({automatic:false,cooldownMs:0,guide:async(selection,question,signal,context)=>{
  calls++;const progress=flow.context().taskProgress;snapshots.push(structuredClone(progress));
  const options={selection,decision:context.decision,taskTurn:progress.userTurn,formContext:taskFormContext(progress,context)};
  const local=completePreparedReview(options);if(local)return {text:local.summary,guidance:local};
  modelStubs++;
  if(progress.completionReport&&holdGuide)await holdGuide();
  if(progress.completionReport&&failAfterReport&&!failed){failed=true;throw Error('synthetic transient provider failure');}
  let candidate;
  if(calls===1){
   const id=target==='heading'?'p1':target==='button'?'p2':'p0';
   const reviews=firstAction==='read'?[item(reviewSource==='field'?'p0':'p1',true)]:firstAction==='select'?[item('p1')]:[];
   candidate=raw(selection,step(firstAction,id,reviews),[{field:label,blocking:true,handling:'leave_unchanged'}]);
  }else if(progress.completionReport?.actionStatus!=='user-confirmed')candidate=raw(selection);
  else if(firstAction==='read'&&progress.completed.at(-1)?.uiAction==='read'&&native.empty&&target==='field')candidate=raw(selection,step('select','p0',[item('p1')]));
  else if(stopAfterReview&&!native.empty&&!native.invalid&&progress.completed.at(-1)?.uiAction==='select')candidate=raw(selection,{...step('read','p1',[item('p1')]),stopBeforeSubmit:true});
  else candidate=raw(selection);
  const guidance=validateGuidance(candidate,options);return {text:guidance.summary,guidance};
 }});
 const browser={state:()=>({connected:true}),open:async()=>{},overview:async()=>{if(holdRead)await holdRead();controller.attention(page());},taskPage:async()=>({key}),taskCue:async()=>{cues++;},clearTaskCue:async()=>{},openTaskTarget:async()=>{writes++;}};
 flow=createTaskFlow({controller,browser,intervalMs:0,refreshReuseMs:0});
 return {flow,controller,native,snapshots,get counts(){return {calls,modelStubs,cues,writes};},setMutation:f=>mutate=f,setKey:v=>key=v,holdRead:f=>holdRead=f,holdGuide:f=>holdGuide=f,
  start:()=>flow.start({goal,url:'https://example.org'}),done:()=>{const s=flow.state();return flow.message({text:'我完成了',taskId:s.id,revision:s.revision});},continue:()=>{const s=flow.state();return flow.message({text:'继续',taskId:s.id,revision:s.revision});},close(){flow.close();controller.close();}};
}
test('reading an empty required checkbox records only the read, then guides selection and a fresh final review',async()=>{
 const f=fixture({stopAfterReview:true});try{
  await f.start();assert.equal(f.flow.state().current.uiAction,'read');await f.done();
  const report=f.snapshots.at(-1).completionReport;
  assert.equal(report.actionStatus,'user-confirmed');assert.equal(report.observation,'invalid');assert.equal(report.nativeState.checked,false);assert.equal(report.nativeState.empty,true);
  assert.equal(f.flow.state().completed.length,1);assert.equal(f.flow.state().completed[0].uiAction,'read');assert.equal(f.flow.state().completed[0].nativeState.checked,false);
  assert.equal(f.flow.state().businessGaps.length,1);assert.equal(f.flow.state().current.uiAction,'select');assert.equal(f.counts.writes,0);
  Object.assign(f.native,{empty:false,invalid:false,checked:true});await f.done();
  assert.equal(f.flow.state().businessGaps.length,0);assert.equal(f.flow.state().current.uiAction,'read');assert.equal(f.flow.state().current.stopBeforeSubmit,true);
  const before=f.counts.modelStubs;await f.done();assert.equal(f.counts.modelStubs,before);assert.equal(f.controller.state().guidance.provenance,'local-confirmed-final-review');assert.equal(f.counts.writes,0);
 }finally{f.close();}
});
test('read and locate can be user-confirmed on an empty text field without resolving its native gap',async()=>{
 for(const firstAction of ['read','locate']){const f=fixture({firstAction,widget:'text',state:{invalid:false}});try{
  await f.start();await f.done();const report=f.snapshots.at(-1).completionReport;
  assert.equal(report.actionStatus,'user-confirmed');assert.equal(report.observation,'empty');assert.equal(report.nativeState.empty,true);
  assert.equal(f.flow.state().completed.length,1);assert.equal(f.flow.state().businessGaps.length,1);assert.equal(f.counts.writes,0);
 }finally{f.close();}}
});
test('locating a nonempty field does not attest its contents or clear a native business gap',async()=>{
 const f=fixture({firstAction:'locate',widget:'text',state:{empty:false,invalid:false}});try{
  await f.start();await f.done();assert.equal(f.snapshots.at(-1).completionReport.observation,'present');
  assert.equal(f.flow.state().completed.length,1);assert.equal(f.flow.state().businessGaps.length,1);
 }finally{f.close();}
});
test('review of a summary cannot clear an empty referenced field or a separate matching native gap',async()=>{
 for(const reviewSource of ['field','heading']){const f=fixture({target:'heading',reviewSource});try{
  await f.start();await f.done();assert.equal(f.snapshots.at(-1).completionReport.actionStatus,'user-confirmed');
  assert.equal(f.snapshots.at(-1).completionReport.observation,'unknown');assert.equal(f.flow.state().completed.length,1);assert.equal(f.flow.state().businessGaps.length,1);
 }finally{f.close();}}
});
test('native fill and selection contradictions still prevent recording value-action completion',async()=>{
 for(const config of [{firstAction:'fill',widget:'text',state:{invalid:false}},{firstAction:'select',state:{invalid:false}}]){const f=fixture(config);try{
  await f.start();await f.done();const report=f.snapshots.at(-1).completionReport;
  assert.equal(report.actionStatus,'native-contradiction');assert.ok(['empty','invalid'].includes(report.observation));assert.equal(f.flow.state().completed.length,0);assert.equal(f.flow.state().businessGaps.length,1);
 }finally{f.close();}}
});
test('stale, missing, duplicate, disabled or ambiguous read and locate targets do not record an action',async()=>{
 for(const firstAction of ['read','locate'])for(const mutation of ['page-key','page-id','missing','duplicate','disabled','ambiguous']){
  const f=fixture({firstAction});try{
   await f.start();if(mutation==='page-key')f.setKey('different-document');else f.setMutation(s=>{
    if(mutation==='page-id')s.page.id='different-page';
    if(mutation==='missing')s.page.evidence.shift();
    if(mutation==='duplicate')s.page.evidence.push({...structuredClone(s.page.evidence[0]),id:'p3'});
    if(mutation==='disabled')s.page.evidence[0].ui.enabled=false;
    if(mutation==='ambiguous')s.page.evidence[0].ui.ambiguous=true;
   });
   await f.done();assert.equal(f.snapshots.at(-1).completionReport.actionStatus,'target-not-current',firstAction+mutation);assert.equal(f.flow.state().completed.length,0);assert.equal(f.flow.state().businessGaps.length,1);
  }finally{f.close();}
 }
});
test('a legitimate open report across navigation remains user-attributed and does not resolve a value gap',async()=>{
 const f=fixture({firstAction:'open',target:'button'});try{
  await f.start();f.setKey('next-document');await f.done();const report=f.snapshots.at(-1).completionReport;
  assert.equal(report.actionStatus,'user-confirmed');assert.equal(report.observation,'unknown');assert.equal(report.nativeState,null);
  assert.equal(f.flow.state().completed.length,1);assert.equal(f.flow.state().businessGaps.length,1);assert.equal(f.counts.writes,0);
 }finally{f.close();}
});
test('failure rolls back a provisional read confirmation and ordinary continuation rechecks it without losing the goal',async()=>{
 const f=fixture({failAfterReport:true});try{
  await f.start();assert.deepEqual((await f.done()).continuationHold,{code:'GUIDANCE_UNAVAILABLE'});assert.equal(f.flow.state().completed.length,0);assert.equal(f.flow.state().businessGaps.length,1);
  await f.continue();assert.equal(f.flow.state().goal,goal);assert.equal(f.flow.state().completed.length,1);assert.equal(f.flow.state().current.uiAction,'select');assert.equal(f.flow.state().businessGaps.length,1);
 }finally{f.close();}
});
test('Stop before fresh observation records nothing; Stop after the observed report keeps only the acknowledged read',async()=>{
 for(const phase of ['observation','guidance']){const f=fixture();let release;try{
  await f.start();(phase==='observation'?f.holdRead:f.holdGuide)(()=>new Promise(resolve=>release=resolve));
  const work=f.done();while(!release)await new Promise(resolve=>setImmediate(resolve));f.flow.stop();release();await work;
  assert.equal(f.flow.state().stopped,true);assert.equal(f.flow.state().completed.length,phase==='observation'?0:1);
  assert.equal(f.flow.state().businessGaps.length,1);assert.equal(f.native.checked,false);assert.equal(f.counts.writes,0);
 }finally{f.close();}}
});
test('an acknowledged final read cannot finish after a new required empty or invalid field appears',async()=>{
 const f=fixture({stopAfterReview:true});try{
  await f.start();await f.done();Object.assign(f.native,{empty:false,invalid:false,checked:true});await f.done();assert.equal(f.flow.state().current.stopBeforeSubmit,true);
  Object.assign(f.native,{empty:true,invalid:true,checked:false});await f.done();
  assert.notEqual(f.controller.state().guidance.provenance,'local-confirmed-final-review');assert.notEqual(f.controller.state().guidance.preparationBoundary,true);assert.equal(f.native.checked,false);
 }finally{f.close();}
});
