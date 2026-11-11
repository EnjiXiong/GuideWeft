// Pure projection of the public fixed diagnostic contract. Unknown data is dropped/null.
const enums={
 stage:['local_review','prepare','dispatch','stream_end','record','validate','repair','fact_check','target_revalidation','unknown'],
 operation:['local_review','prompt','provider_prepare','session_init','session_derive','provider_stream','session_response','schema','schema_repair','fact_check','target','unknown'],
 outcome:['started','completed','failed','cancelled'],
 finishKind:['stop','length','max_tokens','tool-call','tool_calls','error','aborted'],
 validationCode:['GUIDANCE_SCHEMA','GUIDANCE_STATUS','GUIDANCE_SUMMARY','GUIDANCE_MODE','GUIDANCE_EVIDENCE','GUIDANCE_EVIDENCE_TYPE_ROOT','GUIDANCE_EVIDENCE_TYPE_STEP','GUIDANCE_EVIDENCE_TYPE_MATERIAL','GUIDANCE_EVIDENCE_TYPE_CHOICE','GUIDANCE_EVIDENCE_COUNT','GUIDANCE_EVIDENCE_ID','GUIDANCE_STEP','GUIDANCE_TARGET','GUIDANCE_MATERIALS','GUIDANCE_QUESTION','GUIDANCE_MISSING_FIELDS','GUIDANCE_ANSWER_ONLY'],
 localCode:['MODEL_ERROR','MODEL_SELECTION','EMPTY_REPLY','ABORTED','FACT_CHECK_MODEL','FACT_CHECK_UNAVAILABLE','FACT_CHECK_SCHEMA','STALE_TARGET'],
 sdkCode:['INVALID_PREPARED_CALL'],
 exceptionKind:['type_error','syntax_error','range_error','local_error','unknown'],
 hold:['FACT_CHECK_UNAVAILABLE','GUIDANCE_UNAVAILABLE'],
};
const allowed=(key,value)=>enums[key].includes(value)?value:null;
const integer=value=>Number.isSafeInteger(value)&&value>=0?value:null;
export const counterNames=Object.freeze(['intent','guidance','repair','factCheck','total']);
export function safeDiagnostic(event){
 if(!event||typeof event!=='object'||Array.isArray(event)||event.scope!=='host-session')return null;
 return {scope:'host-session',requestId:integer(event.requestId),attempt:event.attempt===0||event.attempt===1?event.attempt:null,dispatched:typeof event.dispatched==='boolean'?event.dispatched:null,
  stage:allowed('stage',event.stage),operation:allowed('operation',event.operation),outcome:allowed('outcome',event.outcome),finishKind:allowed('finishKind',event.finishKind),validationCode:allowed('validationCode',event.validationCode),localCode:allowed('localCode',event.localCode),sdkCode:allowed('sdkCode',event.sdkCode),exceptionKind:allowed('exceptionKind',event.exceptionKind),httpStatus:Number.isInteger(event.httpStatus)&&event.httpStatus>=100&&event.httpStatus<=599?event.httpStatus:null};
}
export function safeState(state){
 const flow=state?.taskFlow,diagnostics=flow?.guidanceDiagnostics,hold=flow?.continuationHold;
 return {active:typeof flow?.active==='boolean'?flow.active:null,busy:typeof flow?.busy==='boolean'?flow.busy:null,stopped:typeof flow?.stopped==='boolean'?flow.stopped:null,
  modelCalls:Object.fromEntries(counterNames.map(k=>[k,integer(flow?.modelCalls?.[k])])),diagnosticsAvailable:Array.isArray(diagnostics),diagnostics:Array.isArray(diagnostics)?diagnostics.map(safeDiagnostic).filter(Boolean):[],
  continuationHold:{present:hold!==undefined&&hold!==null,code:hold&&typeof hold==='object'?allowed('hold',hold.code):null}};
}
