import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {randomUUID} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {InputError,SYSTEM_PROMPT,buildInput} from '../lib/attention.mjs';
import {createGuidanceTrace,safeGuidanceReceipt,guidanceErrorMetadata} from '../lib/guidance-diagnostics.mjs';
import {createModelMetrics} from '../lib/model-metrics.mjs';
import {validateGuidance,taskFormContext,completePreparedReview,STRUCTURED_GUIDANCE_PROMPT} from '../lib/guidance.mjs';
import {FORM_GUIDANCE_PROMPT,formGap} from '../lib/form-guidance.mjs';
import {checkClarification,currentFactMatches} from '../lib/fact-check.mjs';
import {requestValidatedGuidance} from '../lib/guidance-repair.mjs';
import {message,collectStream} from '../lib/harness-messages.mjs';

const selection={page:{id:'page',evidence:[{id:'p0',kind:'control',label:'Details',text:'Details',
 ui:{enabled:true,naming:'visible',section:'',widget:'button',options:[]}}]},
 region:{id:'overview',label:'Overview',excerpt:'Details'}};
const decision={mode:'steps',revision:0};
const good=()=>({status:'ready',summary:'Open Details.',mode:'steps',sourceIds:['p0'],
 nextStep:{instruction:'Open Details.',preconditions:[],expectedObservation:'Details are visible.',
 sourceIds:['p0'],targetId:'p0',materials:[],uiAction:'open'},clarification:null,missing:[]});
const options={selection,decision};

test('basic missing/target/action/value JSON types fail with typed local validation codes',()=>{
 const types=[null,false,7,'invalid',[],{},JSON.parse('{"toString":null}')];
 for(const missing of types){
  assert.throws(()=>validateGuidance({...good(),missing:[missing]},options),error=>
   error instanceof InputError&&error.code==='GUIDANCE_MISSING_FIELDS');
 }
 for(const key of ['targetId','uiAction','valueText'])for(const value of [false,7,[],{},JSON.parse('{"toString":null}')]){
  const raw=good();raw.nextStep[key]=value;
  assert.throws(()=>validateGuidance(raw,options),error=>error instanceof InputError&&
   error.code===(key==='targetId'?'GUIDANCE_TARGET':'GUIDANCE_STEP'));
 }
 const optional=good();optional.nextStep={...optional.nextStep,targetId:null,uiAction:null,valueText:null};
 assert.doesNotThrow(()=>validateGuidance(optional,options));
 assert.throws(()=>validateGuidance({...good(),sourceIds:['p99']},options),{code:'GUIDANCE_EVIDENCE_ID'});
 const badTarget=good();badTarget.nextStep.targetId='p99';
 assert.throws(()=>validateGuidance(badTarget,options),{code:'GUIDANCE_TARGET'});
});

test('guidance receipts whitelist enums and numeric status without error names, messages or raw output',()=>{
 const error=Object.assign(new Error('PRIVATE_MESSAGE'),{name:'PRIVATE_NAME',code:'PRIVATE_CODE',status:503,PRIVATE_KEY:'PRIVATE_VALUE'});
 const metadata=guidanceErrorMetadata(error);
 assert.equal(metadata.exceptionKind,'unknown');assert.equal(metadata.httpStatus,503);
 const receipt=safeGuidanceReceipt({...metadata,requestId:2,attempt:1,dispatched:true,stage:'PRIVATE_STAGE',
  operation:'PRIVATE_OPERATION',finishKind:'PRIVATE_FINISH',validationCode:'PRIVATE_CODE',
  raw:'PRIVATE_RAW',messages:[{text:'PRIVATE_FACT'}]});
 assert.doesNotMatch(JSON.stringify(receipt),/PRIVATE_/);assert.equal(receipt.stage,'unknown');
 assert.equal(safeGuidanceReceipt({httpStatus:'503'}).httpStatus,null);
 assert.equal(safeGuidanceReceipt({httpStatus:999}).httpStatus,null);
 assert.equal(safeGuidanceReceipt({finishKind:'error'}).finishKind,'error');
 assert.equal(guidanceErrorMetadata(new InputError('PRIVATE_SCHEMA','GUIDANCE_STEP',502)).validationCode,'GUIDANCE_STEP');
 const type=new TypeError('PRIVATE_TYPE');assert.equal(guidanceErrorMetadata(type).exceptionKind,'type_error');
 const metrics=createModelMetrics();for(let i=0;i<80;i++)metrics.recordGuidance({requestId:i,stage:'validate',operation:'schema'});
 assert.equal(metrics.guidanceDiagnostics().length,64);assert.equal(metrics.state().total,0);
 const cloned=metrics.guidanceDiagnostics();cloned[0].requestId=999;assert.notEqual(metrics.guidanceDiagnostics()[0].requestId,999);
});

test('trace observers cannot change successful values, exceptions or dispatch counters',async()=>{
 const metrics=createModelMetrics(),trace=createGuidanceTrace(metrics,new AbortController().signal);
 const result={ok:true};
 assert.equal(await trace.run('record','session_response',async()=>result,{},()=>{throw Error('PRIVATE_FORMATTER');}),result);
 const failure=new TypeError('PRIVATE_FAILURE');
 await assert.rejects(trace.run('target_revalidation','target',async()=>{throw failure;}),error=>error===failure);
 trace.failure(failure);
 assert.equal(metrics.guidanceDiagnostics().filter(r=>r.outcome==='failed').length,1);
 assert.equal(metrics.state().total,0);assert.doesNotMatch(JSON.stringify(metrics.guidanceDiagnostics()),/PRIVATE_/);
 const broken=createGuidanceTrace({recordGuidance(){throw Error('PRIVATE_METRICS');}});
 assert.equal(broken.sync('validate','schema',()=>result),result);
});

// Execute the actual host guide method with fake sessions/streams. This avoids
// loading desktop services, production settings, browsers or any model provider.
const hostSource=await readFile(new URL('../host.js',import.meta.url),'utf8');
const method=hostSource.slice(hostSource.indexOf('    async guide('),hostSource.indexOf('\n  });',hostSource.indexOf('    async guide(')));
assert.ok(method.startsWith('    async guide(')&&method.endsWith('    },'));
function hostHarness(responses=[good()],{prepareError,deriveError,flushAt=0,streamError,finish={kind:'stop'},noFinish=false,
 targetError,checkerError,onPrepare,onStream,metrics=createModelMetrics(),form=false,llm,modelSelection={provider:'deepseek',model:'synthetic'}}={}){
 let streams=0,flushes=0,preparations=0,checks=0;
 const sessions=[];
 const ctx={agentDefaultModel:{currentSelection:()=>modelSelection},
 llm:{prepareCall:async(config,signal)=>{preparations++;await onPrepare?.(signal);if(prepareError)throw prepareError;
  return {config,stream:async function*(request){const index=streams++;await onStream?.(index,request.signal);
   if(streamError)throw streamError;
   const raw=responses[index]??responses.at(-1);
   yield {type:'text-delta',index:0,text:typeof raw==='string'?raw:JSON.stringify(raw)};
   if(!noFinish)yield {type:'finish',reason:finish};
  }};}},
 sessions:{create(){const entries=[];const s={id:'synthetic-session',append(type,value){entries.push({type,value});},
  deriveMessages(){if(deriveError)throw deriveError;return entries.filter(e=>e.type.endsWith('/message')).map(e=>structuredClone(e.value.message||e.value));}};sessions.push(s);return s;},
  async flush(){if(++flushes===flushAt)throw new Error('PRIVATE_STORE_FAILURE');}}};
 if(llm)ctx.llm=llm;
 const taskProgress=form?{pageKey:'synthetic-document',current:null,completed:[],businessGaps:[],businessFactsRevision:0}:null;
 const bindings={createGuidanceTrace,isDeepStrictEqual,modelMetrics:metrics,taskFlow:{context:()=>({evidence:[],taskProgress})},
 taskFormContext,currentFactMatches,completePreparedReview,readFile:async()=>SYSTEM_PROMPT,join,root:'/synthetic',
 SYSTEM_PROMPT,STRUCTURED_GUIDANCE_PROMPT,FORM_GUIDANCE_PROMPT,InputError,ctx,message,buildInput,randomUUID,
 requestValidatedGuidance,collectStream,validateGuidance,checkClarification,
 checkFacts:async()=>{checks++;if(checkerError)throw checkerError;return {availability:'missing',targetId:'p0',candidates:[],reason:'Not supplied.'};},
 browser:{taskTarget:async()=>{if(targetError)throw targetError;return {found:true};}},formGap};
 const guide=Function('bindings','const {'+Object.keys(bindings).join(',')+'}=bindings;return ({'+method+'}).guide;')(bindings);
 return {metrics,counts:()=>({streams,flushes,preparations,checks}),guide:(signal=new AbortController().signal)=>guide(
  structuredClone(selection),'Continue',signal,{goal:'Open the details',decision,userState:{facts:[]},view:'live',history:[],recentRegions:[]})};
}
function failed(h){return h.metrics.guidanceDiagnostics().filter(r=>r.outcome==='failed');}

test('actual host records a valid call without turning diagnostic stages into model counts',async()=>{
 const h=hostHarness();const result=await h.guide();assert.equal(result.guidance.status,'ready');
 assert.deepEqual(h.metrics.state(),{intent:0,guidance:1,repair:0,factCheck:0,total:1});
 const stages=h.metrics.guidanceDiagnostics().map(r=>r.stage);
 for(const stage of ['prepare','record','dispatch','stream_end','validate','fact_check'])assert.ok(stages.includes(stage),stage);
 assert.ok(h.metrics.guidanceDiagnostics().every(r=>r.scope==='host-session'&&r.requestId===1));
});

test('actual host distinguishes preparation, local storage, stream, validation, checker and target failures',async()=>{
 const cases=[
  [{prepareError:new Error('PRIVATE_PREPARE')},'prepare','provider_prepare',0],
  [{flushAt:1},'record','session_init',0],
  [{deriveError:new TypeError('PRIVATE_DERIVE')},'record','session_derive',0],
  [{streamError:Object.assign(new Error('PRIVATE_STREAM'),{status:503})},'stream_end','provider_stream',1],
  [{noFinish:true},'stream_end','provider_stream',1],
  [{finish:{kind:'error',message:'PRIVATE_FINISH_REASON'}},'stream_end','provider_stream',1],
  [{finish:{kind:'aborted',message:'PRIVATE_FINISH_REASON'}},'stream_end','provider_stream',1],
  [{flushAt:2},'record','session_response',1],
  [{form:true,targetError:new TypeError('PRIVATE_TARGET')},'target_revalidation','target',1],
 ];
 for(const [opts,stage,operation,total]of cases){
  const h=hostHarness([good()],opts);await assert.rejects(h.guide());
  assert.equal(failed(h).at(-1).stage,stage);assert.equal(failed(h).at(-1).operation,operation);
  assert.equal(h.metrics.state().total,total);assert.equal(h.counts().streams,total);
  assert.doesNotMatch(JSON.stringify(h.metrics.guidanceDiagnostics()),/PRIVATE_/);
 }
 const question={...good(),status:'clarification_needed',summary:'Which purpose?',nextStep:null,
  clarification:{question:'Which purpose?',neededFor:'Choose the purpose',slot:'purpose',kind:'user_fact',options:[]}};
 const h=hostHarness([question],{form:true,checkerError:new Error('PRIVATE_CHECK')});await assert.rejects(h.guide());
 assert.equal(failed(h).at(-1).stage,'fact_check');assert.equal(h.counts().checks,1);assert.equal(h.metrics.state().guidance,1);
});

test('existing schema repair stays one call and both validations are classified with no raw leakage',async()=>{
 const invalid={...good(),missing:[null]},h=hostHarness(['PRIVATE_INVALID_JSON',good()]);
 const success=await h.guide();assert.equal(success.guidance.formatRepairs,1);
 assert.deepEqual(h.metrics.state(),{intent:0,guidance:1,repair:1,factCheck:0,total:2});
 assert.equal(failed(h)[0].validationCode,'GUIDANCE_SCHEMA');
 const broken=hostHarness(['PRIVATE_INVALID_JSON',invalid,good()]);
 await assert.rejects(broken.guide(),{code:'GUIDANCE_MISSING_FIELDS'});
 assert.equal(broken.counts().streams,2);assert.deepEqual(failed(broken).map(r=>r.validationCode),['GUIDANCE_SCHEMA','GUIDANCE_MISSING_FIELDS']);
 assert.equal(failed(broken).at(-1).attempt,1);
 assert.doesNotMatch(JSON.stringify(broken.metrics.guidanceDiagnostics()),/PRIVATE_|Details/);
 const store=hostHarness(['PRIVATE_INVALID_JSON'],{flushAt:3});await assert.rejects(store.guide());
 assert.equal(failed(store).at(-1).stage,'repair');assert.equal(store.metrics.state().total,1);
});

test('preparation/stream cancellation adds no dispatch and late receipts retain their original request identity',async()=>{
 let release;
 const shared=createModelMetrics(),abort=new AbortController(),old=hostHarness([good()],{metrics:shared,onStream:()=>new Promise(r=>release=r)});
 const work=old.guide(abort.signal);while(!release)await new Promise(r=>setImmediate(r));
 abort.abort();const next=hostHarness([good()],{metrics:shared});await next.guide();release();
 await assert.rejects(work,{name:'AbortError'});
 assert.equal(shared.state().total,2);assert.equal(old.counts().streams,1);
 const receipts=shared.guidanceDiagnostics();
 assert.ok(receipts.some(r=>r.requestId===1&&r.outcome==='cancelled'));
 assert.ok(receipts.some(r=>r.requestId===2&&r.stage==='validate'&&r.outcome==='completed'));
 const stopped=new AbortController(),early=hostHarness([good()],{onPrepare:()=>stopped.abort()});
 await assert.rejects(early.guide(stopped.signal),{name:'AbortError'});assert.equal(early.metrics.state().total,0);
 assert.ok(early.metrics.guidanceDiagnostics().some(r=>r.outcome==='cancelled'&&!r.dispatched));
});

const harnessRoot=process.env.SAGE_HARNESS_ROOT||fileURLToPath(new URL('../../../../deepseek-harness',import.meta.url));
const harnessRequire=createRequire(join(harnessRoot,'apps/cli/package.json'));
let sdk=null;
try{
 const llmModulePath=harnessRequire.resolve('@deepseek-ai/dsh-llm');
 sdk={...await import(pathToFileURL(llmModulePath)),...await import(pathToFileURL(createRequire(llmModulePath).resolve('@deepseek-ai/cordis')))};
}catch(error){if(process.env.SAGE_HARNESS_ROOT)throw error;}
const {LlmRuntime,LlmAdapter,Context}=sdk||{};
async function realRuntime(responses,{beforePrepare,reuse=false,newDefault=false}={}){
 const ctx=new Context();await ctx.plugin(LlmRuntime);const requests=[],configs=[];
 class SyntheticAdapter extends LlmAdapter {
  async resolveModel(provider,id){return {provider,id,name:id,...(newDefault&&configs.length===1?{}:{reasoning:{efforts:[{id:'off',name:'Off'},{id:'low',name:'Low'},{id:'high',name:'High'}],defaultEffort:newDefault?'low':'high'}})};}
  async *stream(options){
   requests.push(structuredClone({...options,signal:undefined}));
   const raw=responses[requests.length-1]??responses.at(-1);
   yield {type:'text-delta',index:0,text:JSON.stringify(raw)};
   yield {type:'finish',reason:{kind:'stop'}};
  }
 }
 ctx.llm.registerAdapter(['deepseek'],new SyntheticAdapter());
 let initial;
 return {requests,configs,llm:{prepareCall:async(config,signal,configure)=>{
  const index=configs.length;configs.push(structuredClone(config));await beforePrepare?.(index,signal);
  if(reuse&&initial)return initial;
  const call=await ctx.llm.prepareCall(config,signal,configure);initial??=call;return call;
 }},close:()=>ctx.fiber.dispose()};
}
test('real Harness one-shot handles support exactly one strict mode repair after a fresh preparation',{skip:!sdk},async()=>{
 const invalid={...good(),mode:'concept'},runtime=await realRuntime([invalid,good()]);
 try{
  const h=hostHarness([],{llm:runtime.llm});const result=await h.guide();
  assert.equal(result.guidance.formatRepairs,1);assert.equal(runtime.requests.length,2);assert.equal(runtime.configs.length,2);
  assert.deepEqual(runtime.configs[1],{...runtime.configs[0],reasoningEffort:'high'});
  assert.equal(runtime.requests[0].reasoningEffort,'high');assert.equal(runtime.requests[1].reasoningEffort,'high');
  assert.equal(runtime.requests[0].sessionId,runtime.requests[1].sessionId);
  assert.equal(runtime.requests[0].maxTokens,runtime.requests[1].maxTokens);
  assert.deepEqual(runtime.requests[0].messages,runtime.requests[1].messages.slice(0,2));
  assert.equal(runtime.requests[1].messages.length,4);
  assert.equal(runtime.requests[1].messages[2].role,'assistant');
  assert.equal(JSON.parse(runtime.requests[1].messages[3].content[0].text).validationCode,'GUIDANCE_MODE');
  assert.deepEqual(h.metrics.state(),{intent:0,guidance:1,repair:1,factCheck:0,total:2});
  assert.equal(failed(h)[0].validationCode,'GUIDANCE_MODE');
 }finally{await runtime.close();}
});
test('reusing an actual consumed Harness handle is rejected before a repair attempt is counted',{skip:!sdk},async()=>{
 const runtime=await realRuntime([{...good(),mode:'concept'},good()],{reuse:true});
 try{
  const h=hostHarness([],{llm:runtime.llm});await assert.rejects(h.guide(),{code:'INVALID_PREPARED_CALL'});
  assert.equal(runtime.requests.length,1);assert.equal(runtime.configs.length,2);
  assert.deepEqual(h.metrics.state(),{intent:0,guidance:1,repair:0,factCheck:0,total:1});
  const last=failed(h).at(-1);assert.equal(last.stage,'dispatch');assert.equal(last.dispatched,false);
  assert.equal(last.sdkCode,'INVALID_PREPARED_CALL');assert.equal(last.attempt,1);
 }finally{await runtime.close();}
});
test('cancellation during fresh repair preparation makes no second runtime call',{skip:!sdk},async()=>{
 const abort=new AbortController(),runtime=await realRuntime([{...good(),mode:'concept'},good()],
  {beforePrepare:index=>{if(index===1)abort.abort();}});
 try{
  const h=hostHarness([],{llm:runtime.llm});await assert.rejects(h.guide(abort.signal),{name:'AbortError'});
  assert.equal(runtime.requests.length,1);assert.equal(h.metrics.state().total,1);
  const receipt=h.metrics.guidanceDiagnostics().at(-1);assert.equal(receipt.outcome,'cancelled');assert.equal(receipt.dispatched,false);
 }finally{await runtime.close();}
});

test('a new SDK default cannot silently change the originally resolved repair controls',{skip:!sdk},async()=>{
 const runtime=await realRuntime([{...good(),mode:'concept'},good()],{newDefault:true});
 try{
  const h=hostHarness([],{llm:runtime.llm});await assert.rejects(h.guide(),{code:'MODEL_ERROR'});
  assert.equal(runtime.requests.length,1);assert.equal(runtime.configs.length,2);
  assert.equal(runtime.requests[0].reasoningEffort,undefined);
  assert.deepEqual(runtime.configs[1],runtime.configs[0]);
  assert.deepEqual(h.metrics.state(),{intent:0,guidance:1,repair:0,factCheck:0,total:1});
  const last=failed(h).at(-1);assert.equal(last.stage,'prepare');assert.equal(last.dispatched,false);assert.equal(last.attempt,1);
 }finally{await runtime.close();}
});

test('guidance preserves an explicit reasoning choice instead of choosing the first offered effort',{skip:!sdk},async()=>{
 for(const reasoningEffort of ['off','high']){
  const runtime=await realRuntime([{...good(),mode:'concept'},good()]);
  try{
   const h=hostHarness([],{llm:runtime.llm,modelSelection:{provider:'deepseek',model:'synthetic',reasoningEffort}});
   await h.guide();
   assert.equal(runtime.requests.length,2);
   for(const request of runtime.requests)assert.equal(request.reasoningEffort,reasoningEffort);
   assert.deepEqual(runtime.configs[1],runtime.configs[0]);
  }finally{await runtime.close();}
 }
});

test('an unknown action spelling is repaired as schema instead of reported as a missing page control',async()=>{
 const invalid=good();invalid.nextStep={instruction:'Use observed entry',expectedObservation:'Entry opened',
  preconditions:[],sourceIds:['p0'],targetId:'p0',materials:[],uiAction:'click'};
 const repaired=good();repaired.nextStep={...invalid.nextStep,uiAction:'open'};
 const h=hostHarness([invalid,repaired]);
 const result=await h.guide();
 assert.equal(result.guidance.formatRepairs,1);
 assert.equal(h.metrics.state().repair,1);
 assert.equal(failed(h)[0].validationCode,'GUIDANCE_STEP');
});
