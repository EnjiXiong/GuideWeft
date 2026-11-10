import {InputError} from './attention.mjs';
export const GUIDANCE_CODES=Object.freeze([
 'GUIDANCE_WORKFLOW','GUIDANCE_SCHEMA','GUIDANCE_STATUS','GUIDANCE_SUMMARY','GUIDANCE_MODE','GUIDANCE_EVIDENCE',
 'GUIDANCE_EVIDENCE_TYPE_ROOT','GUIDANCE_EVIDENCE_TYPE_STEP','GUIDANCE_EVIDENCE_TYPE_MATERIAL',
 'GUIDANCE_EVIDENCE_TYPE_CHOICE','GUIDANCE_EVIDENCE_COUNT','GUIDANCE_EVIDENCE_ID','GUIDANCE_STEP',
 'GUIDANCE_TARGET','GUIDANCE_MATERIALS','GUIDANCE_QUESTION','GUIDANCE_MISSING_FIELDS','GUIDANCE_ANSWER_ONLY'
]);
const workflowIssues=['requirements_array','requirement_shape','instance_quote','immutable_identity','current_target','dependency_graph','current_key'];
const stages=['local_review','prepare','dispatch','stream_end','record','validate','repair','fact_check','target_revalidation'];
const operations=['local_review','prompt','provider_prepare','session_init','session_derive','provider_stream',
 'session_response','schema','schema_repair','fact_check','target'];
const localCodes=['MODEL_ERROR','MODEL_SELECTION','EMPTY_REPLY','ABORTED','FACT_CHECK_MODEL','FACT_CHECK_UNAVAILABLE','FACT_CHECK_SCHEMA','STALE_TARGET'];
const finishKinds=['stop','length','max_tokens','tool-call','tool_calls','error','aborted'];
const integer=value=>Number.isSafeInteger(value)&&value>=0?value:0;
export function safeGuidanceReceipt(value={}) {
 return {scope:'host-session',requestId:integer(value.requestId),attempt:value.attempt===1?1:0,
  dispatched:value.dispatched===true,stage:stages.includes(value.stage)?value.stage:'unknown',
  operation:operations.includes(value.operation)?value.operation:'unknown',
  outcome:['started','completed','failed','cancelled'].includes(value.outcome)?value.outcome:'failed',
  finishKind:finishKinds.includes(value.finishKind)?value.finishKind:null,
  validationCode:GUIDANCE_CODES.includes(value.validationCode)?value.validationCode:null,
  workflowIssue:workflowIssues.includes(value.workflowIssue)?value.workflowIssue:null,
  localCode:localCodes.includes(value.localCode)?value.localCode:null,
  sdkCode:value.sdkCode==='INVALID_PREPARED_CALL'?'INVALID_PREPARED_CALL':null,
  exceptionKind:['type_error','syntax_error','range_error','local_error','unknown'].includes(value.exceptionKind)?value.exceptionKind:null,
  httpStatus:Number.isInteger(value.httpStatus)&&value.httpStatus>=100&&value.httpStatus<=599?value.httpStatus:null};
}
export function guidanceErrorMetadata(error) {
 let httpStatus=null,sdkCode=null;
 try{if(error?.code==='INVALID_PREPARED_CALL')sdkCode='INVALID_PREPARED_CALL';}catch{}
 try{httpStatus=[error?.status,error?.statusCode,error?.response?.status].find(value=>
  Number.isInteger(value)&&value>=100&&value<=599)??null;}catch{}
 return {httpStatus,sdkCode,workflowIssue:workflowIssues.includes(error?.workflowIssue)?error.workflowIssue:null,
  validationCode:error instanceof InputError&&GUIDANCE_CODES.includes(error.code)?error.code:null,
  localCode:error instanceof InputError&&localCodes.includes(error.code)?error.code:null,
  exceptionKind:error instanceof TypeError?'type_error':error instanceof SyntaxError?'syntax_error':
   error instanceof RangeError?'range_error':error instanceof InputError?'local_error':'unknown'};
}
// A diagnostic event is not a model call. This trace never persists source text,
// provider messages, arbitrary property names, credentials, URLs or values.
export function createGuidanceTrace(metrics,signal) {
 const requestId=metrics?.nextGuidanceRequest?.()||0,reported=new WeakSet();
 let position={stage:'prepare',operation:'unknown',attempt:0,dispatched:false};
 const emit=extra=>{try{metrics?.recordGuidance?.({requestId,...position,...extra});}catch{}};
 function enter(stage,operation,extra={}) {
  position={...position,stage,operation,...extra};emit({outcome:'started'});
 }
 function failure(error,extra={}) {
  if(error&&(typeof error==='object'||typeof error==='function')){
   if(reported.has(error))return;
   reported.add(error);
  }
  emit({...guidanceErrorMetadata(error),outcome:signal?.aborted?'cancelled':'failed',...extra});
 }
 function sync(stage,operation,fn,extra={}) {
  enter(stage,operation,extra);
  try{const value=fn();emit({outcome:signal?.aborted?'cancelled':'completed'});return value;}
  catch(error){failure(error);throw error;}
 }
 async function run(stage,operation,fn,extra={},describe=null) {
  enter(stage,operation,extra);
  try{const value=await fn();
   let details={};try{details=describe?describe(value):{};}catch{}
   emit({outcome:signal?.aborted?'cancelled':'completed',...details});return value;
  }catch(error){failure(error);throw error;}
 }
 return {enter,failure,sync,run};
}
