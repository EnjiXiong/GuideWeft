import {InputError} from './attention.mjs';
import {message,collectStream} from './harness-messages.mjs';
import {FACT_CHECK_PROMPT,validateFactCheck} from './fact-check.mjs';
import {FACT_CHECK_ISSUES,factCheckShape,factCheckFinish} from './fact-check-diagnostics.mjs';
// One tool-free reassessment after a rejected answer, using the same frozen
// input and a fixed issue code. Invalid output never becomes a source or hint.
export function factCheckModel(ctx,metrics){
 let checkSequence=0;
 return async(input,signal)=>{
  signal?.throwIfAborted();
  const checkId=++checkSequence;
  const frozen=structuredClone(input),serialized=JSON.stringify(frozen);
  const route=ctx.agentDefaultModel.currentSelection();
  if(!/deepseek/i.test(route.provider))throw new InputError('请先在 Harness 中选择 DeepSeek 作为默认模型。','MODEL_SELECTION',409);
  let previousIssue=null;
  for(let attempt=1;attempt<=2;attempt++){
   signal?.throwIfAborted();
   let result,dispatched=false;
   try{
    const call=await ctx.llm.prepareCall({...route,maxTokens:700},signal,(controls,model)=>({...controls,
     ...(model.reasoning?.efforts?.[0]?{reasoningEffort:model.reasoning.efforts[0].id}:{})}));
    signal?.throwIfAborted();
    const instruction=FACT_CHECK_PROMPT+(previousIssue
     ? '\nReassess the SAME original input once. The previous answer failed validation: '+previousIssue+
       '. Return a complete independently checked answer. No previous answer is a user fact. Do not invent or replace source IDs, target IDs or quotations.'
     : '');
    const stream=call.stream({...call.config,tools:[],signal,messages:[
     message('system',[{type:'text',text:instruction}],{kind:'system-prompt'}),
     message('user',[{type:'text',text:serialized}],{kind:'user'})]});
    metrics?.begin('factCheck');dispatched=true;
    result=await collectStream(stream);
    signal?.throwIfAborted();
   }catch(error){
    metrics?.recordFactCheck?.({checkId,attempt,dispatched,outcome:signal?.aborted?'cancelled':'provider_error',finishKind:'other'});
    signal?.throwIfAborted();
    throw new InputError('已有资料核对暂未完成，请说“继续”重试；原任务仍保留。','FACT_CHECK_MODEL',502);
   }
   const finishKind=factCheckFinish(result.finish.kind);
   if(result.finish.kind==='error'||result.finish.kind==='aborted'){
    metrics?.recordFactCheck?.({checkId,attempt,dispatched,outcome:result.finish.kind==='aborted'?'cancelled':'provider_error',finishKind});
    throw new InputError('已有资料核对暂未完成，请说“继续”重试；原任务仍保留。','FACT_CHECK_MODEL',502);
   }
   const shape=factCheckShape(result.text);
   try{
    validateFactCheck(result.text,frozen);
    signal?.throwIfAborted();
    metrics?.recordFactCheck?.({checkId,attempt,dispatched,outcome:'accepted',finishKind,shape});
    return result.text;
   }catch(error){
    signal?.throwIfAborted();
    if(!(error instanceof InputError)||error.code!=='FACT_CHECK_SCHEMA'||
       !Object.hasOwn(FACT_CHECK_ISSUES,error.factCheckIssue))throw error;
    previousIssue=error.factCheckIssue;
    metrics?.recordFactCheck?.({checkId,attempt,dispatched,outcome:'rejected',issue:previousIssue,finishKind,shape});
   }
  }
  throw new InputError('已有资料核对仍未通过，接续已暂停。原目标、资料和完成报告仍保留；请说“继续”重新核对。','FACT_CHECK_UNAVAILABLE',502);
 };
}
