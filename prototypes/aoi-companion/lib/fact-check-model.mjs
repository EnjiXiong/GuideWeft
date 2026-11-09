import {InputError} from './attention.mjs';
import {message,collectStream} from './harness-messages.mjs';
import {FACT_CHECK_PROMPT} from './fact-check.mjs';
// One tool-free, ephemeral review per proposed question. No extra session or
// debug file duplicates private user facts. Provider failure is not retried.
export function factCheckModel(ctx,metrics){
 return async(input,signal)=>{
  signal?.throwIfAborted();
  const route=ctx.agentDefaultModel.currentSelection();
  if(!/deepseek/i.test(route.provider))throw new InputError('请先在 Harness 中选择 DeepSeek 作为默认模型。','MODEL_SELECTION',409);
  const call=await ctx.llm.prepareCall({...route,maxTokens:700},signal,(controls,model)=>({...controls,
   ...(model.reasoning?.efforts?.[0]?{reasoningEffort:model.reasoning.efforts[0].id}:{})}));
  signal?.throwIfAborted();metrics?.begin('factCheck');
  const result=await collectStream(call.stream({...call.config,tools:[],signal,messages:[
   message('system',[{type:'text',text:FACT_CHECK_PROMPT}],{kind:'system-prompt'}),
   message('user',[{type:'text',text:JSON.stringify(input)}],{kind:'user'})]}));
  signal?.throwIfAborted();
  if(result.finish.kind==='error'||result.finish.kind==='aborted')throw new InputError('已有资料核对暂未完成，请重新指导；原任务仍保留。','FACT_CHECK_MODEL',502);
  return result.text;
 };
}
