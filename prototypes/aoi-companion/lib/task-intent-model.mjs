import {randomUUID} from 'node:crypto';
import {InputError} from './attention.mjs';
import {message,collectStream} from './harness-messages.mjs';
import {TASK_INTENT_PROMPT,buildTaskIntentInput} from './task-intent.mjs';

// Same official model service as guidance, but a separate bounded, tool-free
// call containing only user-authored task context. No page/guide text enters it.
export function taskIntentModel(ctx,root,metrics=null) {
  return async(input,signal)=>{
    const route=ctx.agentDefaultModel.currentSelection();
    if(!/deepseek/i.test(route.provider))throw new InputError('请先在 Harness 中选择 DeepSeek 作为默认模型。','MODEL_SELECTION',409);
    // The exact goalQuote may contain up to 1000 UTF-16 units; allow its
    // complete JSON echo without changing the provider or retry policy.
    const call=await ctx.llm.prepareCall({...route,maxTokens:2400},signal,(controls,model)=>({
      ...controls,...(model.reasoning?.efforts?.[0]?{reasoningEffort:model.reasoning.efforts[0].id}:{})}));
    signal?.throwIfAborted();
    const session=ctx.sessions.create(`sage-intent-${randomUUID()}`,{meta:{cwd:root}});
    session.append('system/message',{message:message('system',[{type:'text',text:TASK_INTENT_PROMPT}],{kind:'system-prompt'})},{surfaceOp:'append'});
    session.append('user/message',message('user',[{type:'text',text:buildTaskIntentInput(input)}],{kind:'user'}),{surfaceOp:'append'});
    session.append('request/header',{header:{config:call.config},reason:'initial'});
    await ctx.sessions.flush(session);
    signal?.throwIfAborted();
    const stream=call.stream({...call.config,messages:session.deriveMessages(),sessionId:session.id,signal});
    metrics?.begin('intent');
    const result=await collectStream(stream);
    if(result.finish.kind==='error'||result.finish.kind==='aborted')throw new InputError('意图判断未完成，目标尚未更改。请重试。','TASK_INTENT_MODEL',502);
    return {raw:result.text,model:route.model,usage:result.usage};
  };
}
