import {performance} from 'node:perf_hooks';
import {createController} from '../../../prototypes/aoi-companion/lib/controller.mjs';
import {createTaskFlow} from '../../../prototypes/aoi-companion/lib/task-flow.mjs';
import {createTaskReview} from '../../../prototypes/aoi-companion/lib/task-review.mjs';
import {SYSTEM_PROMPT,buildInput} from '../../../prototypes/aoi-companion/lib/attention.mjs';
import {STRUCTURED_GUIDANCE_PROMPT,validateGuidance} from '../../../prototypes/aoi-companion/lib/guidance.mjs';
import {TASK_INTENT_PROMPT,buildTaskIntentInput} from '../../../prototypes/aoi-companion/lib/task-intent.mjs';
import {ARMS,validateTask} from './data.mjs';
import {digest,requireThat} from './util.mjs';

export const ARM_CONTRACT=Object.freeze({
  R:{localRouting:false,reuseMs:0,automaticTransitions:false,pageChecker:false},
  S:{localRouting:true,reuseMs:30000,automaticTransitions:true,pageChecker:true},
  'S-no-local':{localRouting:false,reuseMs:0,automaticTransitions:true,pageChecker:true},
  'S-no-timing':{localRouting:true,reuseMs:30000,automaticTransitions:true,pageChecker:'explicit-selection-wrapper'},
});
const safeError=e=>/^[A-Z][A-Z0-9_]{1,90}$/.test(e?.code||'')?e.code:'RESEARCH_ADAPTER_ERROR';

// Reuses the shipped controller/task flow and validators. The browser is a fixed
// evidence replay, not a live site. No evaluator file is accessible to this API.
export function createReplayAdapter({task,arm,provider,journal,trialId,initialNow=Date.UTC(2026,10,4)}){
  validateTask(task);requireThat(ARMS.includes(arm),'Unknown arm');
  task=structuredClone(task);
  const policy=ARM_CONTRACT[arm],base=initialNow;
  let now=base,pageName='decision',pageRevision=0,typing=false,lastInputAt=base-3000,boundary=0;
  let eventId='',flow,c,asyncWork=null,externalNotice=null,noticeBefore=null;
  const counters={guidance:0,intent:0},pending=new Set(),stageRecords=[],cues=[];
  const log=(kind,data)=>journal?.append(kind,{trialId,taskId:task.id,arm,eventId,scenarioMs:now-base,...data})||Promise.resolve();
  const page=()=>task.pages[pageName];
  const pageId=()=>`${task.id}:${pageName}`;
  const key=()=>`${pageId()}:${pageRevision}:${digest(page().evidence).slice(0,16)}`;
  const selection=()=>({version:1,source:'manual',timestamp:now,confidence:1,dwellMs:0,
    page:{id:pageId(),title:page().title,evidence:page().evidence.map(({key,...e},i)=>({...e,id:'p'+i}))},
    region:{id:'overview',label:page().title,excerpt:page().evidence.map(e=>`${e.label}: ${e.text}`).join('\n').slice(0,2400)}});
  const reviewSnapshot=()=>({key:key(),scopeId:'form',geometry:page().layout,frameKey:key(),layoutKey:page().layout,
    observedAt:now,focused:true,visible:true,boundary,leftGroup:'main',lastInputAt,
    scope:page().review?.scope||'unknown',unknown:page().review?.unknown||0,
    items:structuredClone(page().review?.items||[])});
  const eagerReview=createTaskReview({now:()=>now,cooldownMs:0,idleMs:0});

  async function invoke(stage,input,messages,signal){
    const context={trialId,taskId:task.id,arm,eventId,scenarioMs:now-base};
    const callId=`${trialId}:${stage}:${++counters[stage]}`,start=performance.now();
    await journal?.append('model_start',{...context,callId,stage,inputHash:digest(messages),messages});
    const operation=(async()=>{
      try{
        const result=await provider.complete({stage,input,messages,signal});
        const latencyMs=performance.now()-start;
        stageRecords.push({callId,stage,latencyMs,usage:result.usage||{}});
        await journal?.append('model_end',{...context,callId,stage,latencyMs,model:result.model,usage:result.usage||{},raw:result.raw,aborted:signal.aborted});
        return result;
      }catch(e){
        const latencyMs=performance.now()-start;
        stageRecords.push({callId,stage,latencyMs,error:safeError(e)});
        await journal?.append('model_error',{...context,callId,stage,latencyMs,error:safeError(e)});throw e;
      }
    })();
    pending.add(operation);
    try{return await operation;}finally{pending.delete(operation);}
  }
  c=createController({now:()=>now,cooldownMs:0,automatic:false,
    guide:async(a,question,signal,context)=>{
      const extra=flow.context();
      const ctx={...context,extraEvidence:extra.evidence,taskProgress:extra.taskProgress};
      const messages=[{role:'system',content:SYSTEM_PROMPT+'\n'+STRUCTURED_GUIDANCE_PROMPT},
        {role:'user',content:buildInput(a,question,ctx)}];
      const result=await invoke('guidance',{selection:a,question,context:ctx},messages,signal);
      const guidance=validateGuidance(result.raw,{selection:a,decision:ctx.decision,extraEvidence:ctx.extraEvidence,taskTurn:ctx.taskProgress?.userTurn});
      return {text:guidance.summary,guidance,model:result.model,usage:result.usage};
    }});
  const browser={state:()=>({connected:true}),
    open:async()=>{const u=c.state().userState;c.progress({action:'update',revision:u.revision,facts:task.initialFacts,topics:[]});},
    overview:async()=>c.attention(selection()),taskPage:async()=>({key:key()}),
    taskCue:async target=>{cues.push({type:'target',target});return {shown:true};},
    clearTaskCue:async()=>{},clearHeatmap:async()=>{},openTaskTarget:async()=>{throw new Error('Replay has no browser actions');},
    reviewCue:async target=>{cues.push({type:'review',id:target.id});return {shown:true};},
    ...(policy.pageChecker===true?{reviewPage:async()=>reviewSnapshot()}:{}),
  };
  flow=createTaskFlow({controller:c,browser,intervalMs:0,now:()=>now,localRouting:policy.localRouting,
    refreshReuseMs:policy.reuseMs,modelStats:()=>({...counters}),
    interpret:async(input,signal)=>{
      const result=await invoke('intent',input,[{role:'system',content:TASK_INTENT_PROMPT},{role:'user',content:buildTaskIntentInput(input)}],signal);
      return {raw:result.raw,model:result.model};
    }});
  function effectiveNotice(){return arm==='S-no-timing'?externalNotice:flow.state().review?.notice||null;}
  function eagerSelect(){
    const fs=flow.state(),cs=c.state();
    // Only discretionary reminder timing is ablated. Cancellation, pending
    // clarification, hidden/stale context and busy-operation guards remain.
    if(!fs.active||fs.stopped||fs.busy||cs.paused||cs.userState.pending||['needs_clarification','error','interpreting'].includes(fs.turn.phase))return;
    eagerReview.update(reviewSnapshot());
    externalNotice=eagerReview.select({explicit:true,quiet:false,requirements:fs.materials});
  }
  function snapshot(){
    const fs=flow.state(),cs=c.state(),g=cs.guidance;
    const gPage=g?Object.values(task.pages).find(p=>p.title===cs.attention?.page.title&&g.pageId===cs.attention?.page.id):null;
    const targetIndex=g?.nextStep?.targetId===null?-1:Number(g?.nextStep?.targetId?.slice(1));
    return {goal:cs.goal,stopped:fs.stopped,phase:cs.phase,turn:fs.turn,facts:cs.userState.facts.map(f=>f.text),
      pendingQuestion:cs.userState.pending,guidance:g?structuredClone(g):null,
      targetKey:gPage?.evidence[targetIndex]?.key??null,
      guidanceCurrent:!!g&&g.pageId===pageId()&&!fs.stopped&&!cs.replyHistorical,
      currentStep:fs.current,reportedCompleted:fs.completed.map(s=>({status:s.status,origin:s.origin})),
      reminder:effectiveNotice(),modelCalls:{...counters},pageKey:key(),pageName,
      independentlyObservedCompletion:null};
  }
  async function dispatch(event){
    requireThat(event.atMs>=now-base,'Scenario clock cannot go backward');
    now=base+event.atMs;eventId=event.id;
    const before=flow.state(),beforeGuidance=c.state().guidance,beforeQuestion=c.state().userState.pending?.id;
    noticeBefore=effectiveNotice()?.id;
    if(event.page&&event.page!==pageName){requireThat(task.pages[event.page],'Unknown page');pageName=event.page;pageRevision++;boundary++;externalNotice=null;}
    if(typeof event.typing==='boolean'){
      if(typing&&!event.typing)boundary++;
      typing=event.typing;if(typing)lastInputAt=now;c.compose(typing);
    }
    await log('input_event',{event:structuredClone(event),pageKey:key()});
    let error=null;
    try{
      switch(event.kind){
        case 'start':await flow.start({goal:task.goal,url:'https://research.invalid/'+task.id,guide:task.guide});break;
        case 'refresh':await flow.refresh();break;
        case 'refresh_async':
          requireThat(!asyncWork,'Only one pending replay operation');
          asyncWork=flow.refresh(event.text||'重新指引').then(()=>null,e=>safeError(e));
          await new Promise(resolve=>setImmediate(resolve));break;
        case 'settle':if(asyncWork){error=await asyncWork;asyncWork=null;}break;
        case 'message':{
          const s=flow.state();await browser.overview();
          await flow.message({taskId:s.id,revision:s.revision,questionId:c.state().userState.pending?.id??null,text:event.text});break;
        }
        case 'page':case 'tick':
          if(policy.automaticTransitions)await flow.tick();
          if(arm==='S-no-timing')eagerSelect();break;
        case 'review':
          if(arm==='R')await flow.refresh('请依据当前页面和指南检查未完成项，指出实际缺失和仍不能核验的内容。');
          else if(arm==='S-no-timing')eagerSelect();
          else await flow.review();break;
        case 'stop':flow.stop();externalNotice=null;break;
        case 'resume':c.pause(false);await flow.refresh();break;
        case 'dismiss':{
          const n=effectiveNotice();if(n){if(arm==='S-no-timing'){eagerReview.dismiss(n.id);externalNotice=null;}else await flow.reviewDismiss({id:n.id});}break;
        }
        default:throw new Error('Unknown replay event');
      }
    }catch(e){error=safeError(e);await log('trial_error',{error,scope:'event'});}
    const result=snapshot(),newGuidance=!result.stopped&&result.guidanceCurrent&&!!result.guidance&&
      (c.state().guidance!==beforeGuidance||!!result.currentStep&&result.currentStep.id!==before.current?.id),
      newReminder=!!result.reminder&&result.reminder.id!==noticeBefore,
      newQuestion=!!result.pendingQuestion&&result.pendingQuestion.id!==beforeQuestion;
    if(!error&&(flow.state().error||result.phase==='error'||result.turn.phase==='error'))error='CONTROLLER_OR_FLOW_ERROR';
    const output={eventId:event.id,error,state:result,newGuidance,newReminder,newQuestion};
    await log('observation',{output});
    if(newGuidance)await log('guidance',{eventId:event.id,targetKey:result.targetKey,route:result.turn.route||'model'});
    if(newReminder)await log('reminder',{eventId:event.id,ids:result.reminder.items.map(i=>i.id),explicit:event.kind==='review'});
    return output;
  }
  return {dispatch,state:snapshot,policy,
    updatePageObservation(name,value){
      requireThat(task.pages[name],'Unknown page');
      const candidate=structuredClone(task);candidate.pages[name]=structuredClone(value);validateTask(candidate);
      task=candidate;pageRevision++;boundary++;externalNotice=null;
    },
    metrics:()=>({modelCalls:{...counters},stages:structuredClone(stageRecords)}),
    async close(){flow.stop();if(asyncWork)await asyncWork;await Promise.allSettled([...pending]);flow.close();c.close();}};
}
