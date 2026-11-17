import {performance} from 'node:perf_hooks';
import {localTaskIntent} from '../../../prototypes/aoi-companion/lib/task-router.mjs';

// A deliberately generic software fixture. It has no task catalog/gold imports.
// Valid-looking fixture outputs are NOT evidence of model competence.
export function mockProvider({delayMs=0}={}){
  return {kind:'mock',model:'SOFTWARE_FIXTURE_NOT_A_MODEL',async complete({stage,input,signal}){
    if(delayMs)await new Promise(resolve=>setTimeout(resolve,delayMs));
    // Ignore cancellation deliberately: tests verify controller late-result guards.
    if(stage==='intent'){
      const local=localTaskIntent(input);
      return {raw:local?.raw||JSON.stringify({action:'follow_up',goalQuote:null,question:null}),model:this.model,usage:{}};
    }
    const {selection,context}=input;
    const e=selection.page.evidence[0],answerOnly=context.taskProgress?.userTurn==='answer_only';
    const sources=[e?.id||'region'];
    const raw={status:'ready',summary:'软件检查用占位输出；不代表模型已正确理解任务。',mode:context.decision.mode,sourceIds:sources,
      nextStep:answerOnly?null:{instruction:'查看当前页面的第一个可见项目。',preconditions:[],expectedObservation:'用户自行检查该项目。',sourceIds:sources,targetId:e?.id||null,materials:[]},clarification:null,missing:[]};
    return {raw:JSON.stringify(raw),model:this.model,usage:{}};
  }};
}

// Explicit configuration only; no credential scraping, API defaults or retries.
export function apiProvider({apiKey,model,endpoint='https://api.deepseek.com/chat/completions',timeoutMs=60000,maxTokens=1600}){
  if(!apiKey||!model)throw new Error('Set SAGE_RESEARCH_API_KEY and SAGE_RESEARCH_MODEL explicitly');
  const url=new URL(endpoint);
  if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash)throw new Error('Expected credential-free HTTPS endpoint');
  return {kind:'api',model,async complete({messages,signal}){
    const started=performance.now();let response;
    try{response=await fetch(endpoint,{method:'POST',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},
      body:JSON.stringify({model,messages,temperature:0,max_tokens:maxTokens,thinking:{type:'disabled'},stream:false}),
      signal:AbortSignal.any([signal,AbortSignal.timeout(timeoutMs)])});
    }catch{throw Object.assign(new Error(signal.aborted?'REQUEST_ABORTED':'TRANSPORT_ERROR'),{code:signal.aborted?'REQUEST_ABORTED':'TRANSPORT_ERROR'});}
    if(!response.ok){await response.arrayBuffer();throw Object.assign(new Error('HTTP_'+response.status),{code:'HTTP_'+response.status});}
    let result;try{result=await response.json();}catch{throw Object.assign(new Error('INVALID_RESPONSE'),{code:'INVALID_RESPONSE'});}
    const raw=result.choices?.[0]?.message?.content;
    if(typeof raw!=='string')throw Object.assign(new Error('EMPTY_RESPONSE'),{code:'EMPTY_RESPONSE'});
    // Provider response metadata is allowlisted. Never persist headers/key/endpoint.
    return {raw,model:result.model||model,usage:{promptTokens:result.usage?.prompt_tokens??null,completionTokens:result.usage?.completion_tokens??null,
      cacheHitTokens:result.usage?.prompt_cache_hit_tokens??null},latencyMs:performance.now()-started};
  }};
}
