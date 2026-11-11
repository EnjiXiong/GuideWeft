import test from 'node:test';
import assert from 'node:assert/strict';
import {FACT_CHECK_PROMPT,validateFactCheck,checkClarification,factCheckInput} from '../lib/fact-check.mjs';
import {factCheckModel} from '../lib/fact-check-model.mjs';
import {factCheckShape,safeFactCheckReceipt} from '../lib/fact-check-diagnostics.mjs';
import {createModelMetrics} from '../lib/model-metrics.mjs';
import {createController} from '../lib/controller.mjs';
import {createTaskFlow} from '../lib/task-flow.mjs';
import {validateGuidance,taskFormContext} from '../lib/guidance.mjs';

const input=()=>({question:{question:'Which subject?',kind:'user_fact'},userFacts:[{id:'task',text:'Use archive scanning.'}],
 fields:[{id:'p0',kind:'form-field',label:'Subject',section:'',widget:'text',enabled:true,ambiguous:false,fieldState:{empty:true,invalid:false}}]});
const good=()=>({availability:'provided',targetId:'p0',candidates:[{factId:'task',quote:'archive scanning'}],reason:'One supplied subject.'});
const output=value=>typeof value==='string'?value:JSON.stringify(value);
function harness(responses,{onPrepare,onStream}={}) {
 const requests=[],metrics=createModelMetrics();let preparations=0,streams=0;
 const ctx={agentDefaultModel:{currentSelection:()=>({provider:'deepseek',model:'synthetic'})},
  llm:{prepareCall:async(config,signal)=>{
   const index=preparations++;await onPrepare?.(index,signal);
   return {config:{tools:[{name:'forbidden'}]},stream:async function*(request){
    const index=streams++;requests.push(structuredClone({...request,signal:undefined}));
    await onStream?.(index,request.signal);
    const response=responses[index];
    if(response instanceof Error)throw response;
    yield {type:'text-delta',index:0,text:output(response?.raw??response)};
    yield {type:'finish',reason:response?.finish??{kind:'stop'}};
   }};
  }}};
 return {check:factCheckModel(ctx,metrics),metrics,requests,counts:()=>({preparations,streams})};
}

test('the prompt discloses the actual key and length contract; validator issues contain no rejected data',()=>{
 assert.match(FACT_CHECK_PROMPT,/240/);assert.match(FACT_CHECK_PROMPT,/160/);assert.match(FACT_CHECK_PROMPT,/exactly factId and quote/);
 for(const [raw,issue] of [['{ PRIVATE_SENTINEL','json'],[{...good(),PRIVATE_KEY:'PRIVATE_SENTINEL'},'keys'],
  [{...good(),reason:'R'.repeat(241)},'reason'],[{...good(),targetId:'PRIVATE_TARGET'},'target'],
  [{...good(),candidates:[{factId:'PRIVATE_SOURCE',quote:'PRIVATE_SENTINEL'}]},'source'],
  [{...good(),candidates:[{factId:'task',quote:'PRIVATE_SENTINEL'}]},'quote']]) {
  assert.throws(()=>validateFactCheck(raw,input()),error=>{
   assert.equal(error.factCheckIssue,issue);assert.doesNotMatch(JSON.stringify(error),/PRIVATE_/);return true;
  });
 }
});

test('one rejected JSON/source/target/quote answer is reassessed on identical input without invalid raw',async()=>{
 for(const raw of ['PRIVATE_INVALID_JSON',{...good(),targetId:'PRIVATE_TARGET'},
  {...good(),candidates:[{factId:'PRIVATE_SOURCE',quote:'PRIVATE_CANDIDATE'}]},
  {...good(),candidates:[{factId:'task',quote:'PRIVATE_GUESSED'}]}]) {
  const h=harness([raw,good()]),supplied=input();const value=await h.check(supplied);
  assert.deepEqual(validateFactCheck(value,supplied).sources.length,1);
  assert.equal(h.requests.length,2);
  assert.deepEqual(h.requests[0].messages[1].content,h.requests[1].messages[1].content);
  assert.doesNotMatch(JSON.stringify(h.requests[1]),/PRIVATE_/);
  assert.ok(h.requests.every(r=>r.tools.length===0&&r.sessionId===undefined&&r.messages.length===2));
  assert.deepEqual(h.metrics.state(),{intent:0,guidance:0,repair:0,factCheck:2,total:2});
  assert.deepEqual(h.metrics.factCheckDiagnostics().map(r=>r.outcome),['rejected','accepted']);
  assert.ok(h.metrics.factCheckDiagnostics().every(r=>r.dispatched));
 }
});

test('reassessment never fills in invented sources or loosens exact quote and target guards',async()=>{
 for(const raw of [{...good(),targetId:'p99'}, {...good(),candidates:[{factId:'task',quote:'archival scanning'}]},
  {...good(),candidates:[{factId:'page',quote:'archive scanning'}]}]) {
  const h=harness([raw,raw,good()]);
  await assert.rejects(h.check(input()),e=>e.code==='FACT_CHECK_UNAVAILABLE');
  assert.equal(h.counts().streams,2);assert.equal(h.metrics.state().total,2);
  assert.deepEqual(h.metrics.factCheckDiagnostics().map(r=>r.outcome),['rejected','rejected']);
 }
});

test('provider failure or a provider finish error is not a schema retry and details never escape',async()=>{
 for(const response of [new Error('PRIVATE_PROVIDER_SECRET'),{raw:'PRIVATE_BODY',finish:{kind:'error',message:'PRIVATE_REASON'}}]) {
  const h=harness([response,good()]);
  await assert.rejects(h.check(input()),error=>{assert.equal(error.code,'FACT_CHECK_MODEL');assert.doesNotMatch(error.message,/PRIVATE_/);return true;});
  assert.equal(h.counts().streams,1);
  assert.equal(h.metrics.factCheckDiagnostics()[0].outcome,'provider_error');
  assert.doesNotMatch(JSON.stringify(h.metrics.factCheckDiagnostics()),/PRIVATE_/);
 }
});

test('input is frozen across reassessment and cancellation before the second dispatch does not count a call',async()=>{
 const supplied=input();const h=harness(['not JSON',good()],{onPrepare:index=>{if(index===1)supplied.userFacts=[];}});
 await h.check(supplied);assert.equal(h.requests[0].messages[1].content[0].text,h.requests[1].messages[1].content[0].text);
 const abort=new AbortController(),stopped=harness(['not JSON',good()],{onPrepare:index=>{if(index===1)abort.abort();}});
 await assert.rejects(stopped.check(input(),abort.signal),{name:'AbortError'});
 assert.equal(stopped.counts().streams,1);assert.equal(stopped.metrics.state().factCheck,1);
 assert.deepEqual(stopped.metrics.factCheckDiagnostics().map(r=>[r.attempt,r.outcome,r.dispatched]),
  [[1,'rejected',true],[2,'cancelled',false]]);
});

test('Stop during either stream discards a late valid response without another retry',async()=>{
 for(const stoppedIndex of [0,1]){
  const abort=new AbortController();let release;
  const h=harness(stoppedIndex===0?[good()]:['not JSON',good()],{onStream:index=>index===stoppedIndex?new Promise(r=>release=r):undefined});
  const work=h.check(input(),abort.signal);while(!release)await new Promise(r=>setImmediate(r));
  abort.abort();release();await assert.rejects(work,{name:'AbortError'});
  assert.equal(h.counts().streams,stoppedIndex+1);
  assert.equal(h.metrics.factCheckDiagnostics().at(-1).outcome,'cancelled');
 }
});

test('shape and receipt whitelists retain bounded metadata without unknown names, values or provider details',()=>{
 const raw={...good(),PRIVATE_KEY:'PRIVATE_VALUE',targetId:'PRIVATE_TARGET',reason:'PRIVATE_REASON',
  candidates:[{factId:'PRIVATE_SOURCE',quote:'PRIVATE_QUOTE',PRIVATE_KEY:'PRIVATE_VALUE'}]};
 const metrics=createModelMetrics();
 for(let i=0;i<15;i++)metrics.recordFactCheck({attempt:2,dispatched:true,outcome:'rejected',issue:'keys',
  finishKind:'PRIVATE_FINISH',shape:factCheckShape(JSON.stringify(raw)),PRIVATE_OTHER:'secret'});
 const receipts=metrics.factCheckDiagnostics();assert.equal(receipts.length,12);
 assert.doesNotMatch(JSON.stringify(receipts),/PRIVATE_|secret/);
 assert.equal(receipts[0].shape.keys.extra,1);assert.equal(receipts[0].shape.candidates[0].keys.extra,1);
 assert.equal(receipts[0].finishKind,'other');
 receipts[0].shape.keys.extra=999;assert.equal(metrics.factCheckDiagnostics()[0].shape.keys.extra,1);
 assert.doesNotMatch(JSON.stringify(safeFactCheckReceipt({shape:{candidates:[null,{quoteType:'PRIVATE_TYPE'}]}})),/PRIVATE_/);
 assert.doesNotMatch(JSON.stringify(factCheckShape('{"PRIVATE_BROKEN":')),/PRIVATE_/);
});

function flowFixture({duringCheck}={}) {
 let flow,guideCalls=0,overviews=0,cues=0,clears=0,recover=false,empty=true,lastProgress,release;
 const h=harness(['not JSON',{...good(),targetId:'p99'}],{onStream:duringCheck?index=>new Promise(r=>release=r):undefined});
 const goal='Use archive scanning.',guide={title:'Retained guide',text:'Review the subject before continuing.'};
 const controller=createController({automatic:false,cooldownMs:0,guide:async(selection,question,signal,ctx)=>{
  guideCalls++;const progress=flow.context().taskProgress;lastProgress=structuredClone(progress);
  const formContext=taskFormContext(progress,ctx),options={selection,decision:ctx.decision,formContext};
  let raw={status:'ready',mode:ctx.decision.mode,summary:'Fill the subject.',sourceIds:['p0'],clarification:null,
   missing:guideCalls===1?[{field:'Subject',blocking:true,handling:'leave_unchanged'}]:[],
   nextStep:{instruction:'Fill Subject',preconditions:[],expectedObservation:'The subject is present',sourceIds:['p0'],
    targetId:'p0',materials:[],uiAction:'fill',valueText:'archive scanning'}};
  if(guideCalls>1&&!recover)raw={...raw,status:'clarification_needed',summary:'PRIVATE_UNCHECKED_QUESTION',nextStep:null,
   clarification:{question:'PRIVATE_UNCHECKED_QUESTION',neededFor:'Choose a subject',slot:'subject',kind:'user_fact',options:[]}};
  let guidance=validateGuidance(raw,options);
  guidance=await checkClarification(guidance,{formContext,selection,signal,check:h.check});
  return {text:guidance.summary,guidance};
 }});
 const browser={state:()=>({connected:true}),open:async()=>{},overview:async()=>{
  overviews++;controller.attention({version:1,source:'manual',timestamp:Date.now(),confidence:1,dwellMs:0,
   page:{id:'page',title:'Synthetic',evidence:[{id:'p0',kind:'form-field',label:'Subject',text:'Form field: Subject',
    ui:{enabled:true,naming:'visible',section:'',widget:'text',options:[],fieldState:{empty,invalid:false,required:true}}}]},
   region:{id:'overview',label:'Overview',excerpt:'Subject form'}});
 },taskPage:async()=>({key:'document'}),taskCue:async()=>{cues++;},clearTaskCue:async()=>{clears++;}};
 flow=createTaskFlow({controller,browser,intervalMs:0,refreshReuseMs:0,modelStats:()=>h.metrics.state(),modelDiagnostics:()=>h.metrics.factCheckDiagnostics()});
 return {flow,controller,h,goal,guide,start:()=>flow.start({goal,url:'https://example.org',guide}),
  nativePresent:()=>empty=false,nativeEmpty:()=>empty=true,recover:()=>recover=true,get progress(){return lastProgress;},get release(){return release;},
  counts:()=>({guideCalls,overviews,cues,clears}),close(){flow.close();controller.close();}};
}
async function say(f,text){const s=f.flow.state();return f.flow.message({taskId:s.id,revision:s.revision,questionId:null,text});}

test('terminal rejection holds without unchecked guidance, rolls back facts/completion, and ordinary continuation fresh-recovers',async()=>{
 const f=flowFixture();try{
  await f.start();const initial=f.flow.state();f.nativePresent();
  const held=await say(f,'我完成了');
  assert.deepEqual(held.continuationHold,{code:'FACT_CHECK_UNAVAILABLE'});assert.equal(held.busy,false);assert.equal(held.current,null);
  assert.equal(held.completed.length,0);assert.deepEqual(held.businessGaps,initial.businessGaps);
  assert.equal(held.businessFactsRevision,initial.businessFactsRevision);assert.equal(held.goal,f.goal);assert.equal(held.guideText,f.guide.text);
  assert.equal(f.controller.state().userState.pending,null);assert.doesNotMatch(f.controller.state().reply,/PRIVATE_UNCHECKED/);
  assert.equal(held.factCheckDiagnostics.length,2);assert.equal(held.modelCalls.factCheck,2);
  const before=f.counts();await f.flow.tick();assert.deepEqual(f.counts(),before);
  f.recover();const after=await say(f,'继续');
  assert.equal(after.continuationHold,null);assert.equal(after.completed.length,1);assert.equal(after.completed[0].id,initial.current.id);
  assert.equal(f.progress.completionReport.step.id,initial.current.id);assert.equal(f.progress.userTurn,'completion_report');
  assert.ok(f.counts().overviews>before.overviews);assert.equal(after.businessGaps.length,0);
 }finally{f.close();}
});

test('Stop or editing user facts during checker work prevents a late hold or unchecked question',async()=>{
 for(const edit of [false,true]){
  const f=flowFixture({duringCheck:true});try{
   await f.start();f.nativePresent();const work=say(f,'我完成了');
   while(!f.release)await new Promise(r=>setImmediate(r));
   if(edit){const user=f.controller.state().userState;f.controller.progress({action:'update',revision:user.revision,facts:['Use a different subject'],topics:[]});f.flow.invalidate();}
   else f.flow.stop();
   f.release();await work;
   // Controller cancellation can settle before the aborted stream unwinds.
   await new Promise(resolve=>setImmediate(resolve));
   assert.equal(f.flow.state().continuationHold,null);assert.equal(f.controller.state().userState.pending,null);
   assert.equal(f.h.metrics.state().factCheck,1);assert.equal(f.h.metrics.factCheckDiagnostics().at(-1).outcome,'cancelled');
  }finally{f.close();}
 }
});

test('cancellation during the first preparation dispatches no call',async()=>{
 const abort=new AbortController();let release;
 const h=harness([good()],{onPrepare:()=>new Promise(resolve=>release=resolve)});
 const work=h.check(input(),abort.signal);while(!release)await new Promise(resolve=>setImmediate(resolve));
 abort.abort();release();await assert.rejects(work,{name:'AbortError'});
 assert.equal(h.metrics.state().total,0);assert.equal(h.counts().streams,0);
 assert.equal(h.metrics.factCheckDiagnostics()[0].dispatched,false);
});

test('a held completion is still checked against fresh native emptiness on ordinary done',async()=>{
 const f=flowFixture();try{
  await f.start();f.nativePresent();await say(f,'我完成了');
  f.nativeEmpty();f.recover();const after=await say(f,'我完成了');
  assert.equal(after.continuationHold,null);assert.equal(after.completed.length,0);
  assert.equal(after.businessGaps.length,1);assert.equal(f.progress.completionReport.observation,'empty');
  assert.equal(f.controller.state().guidance.preparationBoundary,undefined);
 }finally{f.close();}
});

test('reset or a new task discards old checker effects while receipts remain explicitly host-session scoped',async()=>{
 for(const replacement of [false,true]){
  const f=flowFixture({duringCheck:true});try{
   await f.start();f.nativePresent();const old=f.flow.state();const work=say(f,'我完成了');
   while(!f.release)await new Promise(resolve=>setImmediate(resolve));
   if(replacement){
    f.flow.stop();f.recover();await f.flow.start({goal:'Use archive scanning for another record.',url:'https://example.org',guide:f.guide});
   }else f.flow.reset();
   const current=f.flow.state();
   f.release();await work;await new Promise(resolve=>setImmediate(resolve));
   const after=f.flow.state();
   assert.equal(after.continuationHold,null);assert.equal(f.controller.state().userState.pending,null);
   assert.equal(after.id,current.id);assert.equal(after.goal,current.goal);assert.deepEqual(after.completed,current.completed);
   assert.equal(after.active,replacement);
   if(replacement)assert.notEqual(after.id,old.id);
   const receipt=f.h.metrics.factCheckDiagnostics().at(-1);
   assert.equal(receipt.scope,'host-session');assert.equal(receipt.checkId,1);assert.equal(receipt.outcome,'cancelled');
   assert.equal(f.h.metrics.state().factCheck,1);
  }finally{f.close();}
 }
});
