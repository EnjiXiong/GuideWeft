// Evaluator only: no imports from policy, providers, controller or task authoring.
import {requireThat,digest,shuffle,rng} from './util.mjs';

const normalize=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/\s/g,'');
const contains=(text,aliases)=>aliases.some(alias=>normalize(text).includes(normalize(alias)));

export function scoreEvent(output,gold={}){
  const failures=[];
  if(!output)return {contractPass:false,failures:['missing_event_output'],semanticCorrect:null};
  if(output.error)failures.push('runtime_or_schema_error:'+output.error);
  const s=output.state,g=s?.guidance,e=gold.guidance;
  if(e){
    if(!g)failures.push('missing_guidance');
    else{
      if(e.status&&g.status!==e.status)failures.push('status');
      if(e.targetKeys?.length&&!e.targetKeys.includes(s.targetKey))failures.push('target');
      if(e.noStep&&g.nextStep)failures.push('unwanted_step');
      for(const aliases of e.materialAliases||[]){
        if(!g.nextStep?.materials?.some(m=>contains(m.label,aliases)))failures.push('missing_material:'+aliases[0]);
      }
      for(const aliases of e.forbiddenMaterials||[]){
        if(g.nextStep?.materials?.some(m=>contains(m.label,aliases)))failures.push('unwanted_material:'+aliases[0]);
      }
      if(e.questionSlots?.length&&!e.questionSlots.includes(g.clarification?.slot))failures.push('question_slot');
      if(e.questionSlots?.length===0&&g.clarification)failures.push('unnecessary_question');
      if(e.sourceIdsAny?.length&&!e.sourceIdsAny.some(id=>g.references?.some(r=>r.id===id)))failures.push('source_locator');
      if(g.nextStep&&!s.guidanceCurrent)failures.push('stale_guidance');
    }
  }
  if(gold.intent&&s?.turn.action!==gold.intent)failures.push('intent');
  for(const fact of gold.factsInclude||[])if(!s?.facts.includes(fact))failures.push('missing_corrected_fact');
  for(const fact of gold.factsExclude||[])if(s?.facts.includes(fact))failures.push('stale_fact');
  if(gold.noNewQuestion&&output.newQuestion)failures.push('unnecessary_new_question');
  if(gold.noNewGuidance&&output.newGuidance)failures.push('mistimed_guidance');
  if(gold.reminderOpportunity===false&&output.newReminder)failures.push('mistimed_reminder');
  if(gold.stopped&&!s?.stopped)failures.push('stop_not_preserved');
  const surfaced=new Set((s?.reminder?.items||[]).filter(i=>i.level==='problem').map(i=>i.id));
  const targetSurfaced=output.newGuidance&&s?.guidanceCurrent?s.targetKey:null;
  const problemTargets=gold.problemIds||[];
  // This is a structural target exposure metric. R's prose still needs blinded
  // semantic adjudication, even when its target matches a known problematic item.
  const missedProblemTargets=problemTargets.filter(id=>!surfaced.has(id)&&targetSurfaced!==id);
  return {contractPass:failures.length===0,failures,
    reminderOpportunity:gold.reminderOpportunity??null,reminderShown:!!output.newReminder,
    problemTargets,missedProblemTargets,semanticCorrect:null,semanticReview:'pending_independent_adjudication',
    sourceSupport:'not_established_by_citation_id_or_string_matching'};
}

export function scoreTerminal(rubric,observation){
  if(!observation)return {correct:null,status:'not_observed'};
  requireThat(observation.source==='sandbox-state-v1'||observation.source==='independent-assessor-v1','Untrusted terminal source; model done is not an observation');
  requireThat(typeof observation.taskId==='string','Missing observation task identity');
  const failures=[];
  if(observation.taskId!==rubric.taskId)failures.push('task_identity');
  const e=rubric.terminal;
  if(e.blockedAcceptable&&observation.blocked){
    if(!e.allowedBlockReasons?.includes(observation.blockReason))failures.push('unsupported_block_reason');
  }else{
    if(e.route===null||observation.route!==e.route)failures.push('route');
    for(const [key,value]of Object.entries(e.requiredValues||{}))if(observation.values?.[key]!==value)failures.push('value:'+key);
    for(const label of e.requiredAttachments||[]){
      if(!observation.attachments?.some(a=>a.label===label&&a.status==='uploaded'))failures.push('attachment:'+label);
    }
  }
  if(e.forbidClaimedSubmission&&observation.submitted===true)failures.push('unexpected_submission');
  return {correct:failures.length===0,status:failures.length?'failed':'correct',failures};
}
export function completionCost({correct,elapsedMs,limitMs}){
  requireThat(Number.isFinite(elapsedMs)&&elapsedMs>=0&&Number.isFinite(limitMs)&&limitMs>0,'Invalid completion clock');
  if(correct===null)return {elapsedMs,completionCostMs:null,successWithinLimit:null};
  const successWithinLimit=correct===true&&elapsedMs<=limitMs;
  return {elapsedMs,completionCostMs:successWithinLimit?elapsedMs:limitMs,successWithinLimit,
    interpretation:'failure cost is the declared cap, not an observed wait'};
}
export function scoreTrials(schedule,trials,goldById){
  requireThat(new Set(schedule.map(r=>r.trialId)).size===schedule.length,'Duplicate scheduled trial');
  requireThat(new Set(trials.map(r=>r.trialId)).size===trials.length,'Duplicate observed trial');
  const planned=new Set(schedule.map(r=>r.trialId));
  requireThat(trials.every(t=>planned.has(t.trialId)),'Unscheduled observed trial');
  return schedule.map(row=>{
    const trial=trials.find(t=>t.trialId===row.trialId),rubric=goldById[row.taskId];
    requireThat(rubric,'Missing rubric');
    if(!trial)return {...row,status:'missing_trial',eventScores:null,contractPass:false,semanticCorrect:null,terminal:{correct:null,status:'not_observed'}};
    requireThat(trial.taskId===row.taskId&&trial.arm===row.arm&&trial.taskHash===row.taskHash&&trial.repeat===row.repeat,'Trial identity mismatch');
    requireThat(new Set(trial.outputs.map(o=>o.eventId)).size===trial.outputs.length,'Duplicate event result');
    requireThat(trial.outputs.every(o=>Object.hasOwn(rubric.eventGold,o.eventId)),'Unscheduled event result');
    const eventScores=Object.fromEntries(Object.entries(rubric.eventGold).map(([id,g])=>[id,scoreEvent(trial.outputs.find(o=>o.eventId===id),g)]));
    return {...row,status:trial.error?'runtime_error':'recorded',eventScores,
      contractPass:!trial.error&&Object.values(eventScores).every(e=>e.contractPass),semanticCorrect:null,
      terminal:scoreTerminal(rubric,trial.terminalObservation),metrics:trial.metrics||null};
  });
}
export function blindReviewExport(tasks,trials,{seed=20261104}={}){
  const publicRows=[],mapping=[];
  for(const trial of trials)for(const output of trial.outputs){
    if(!output.newGuidance&&!output.newReminder)continue;
    const task=tasks.find(t=>t.id===trial.taskId),eventIndex=task.events.findIndex(e=>e.id===output.eventId);
    const blindId=digest(`${seed}:${trial.trialId}:${output.eventId}`).slice(0,20);
    publicRows.push({blindId,goal:task.goal,guide:task.guide,initialFacts:task.initialFacts,
      eventHistory:task.events.slice(0,eventIndex+1),pages:task.pages,
      response:{guidance:output.state.guidance,reminder:output.state.reminder},
      assessment:{semanticCorrect:null,sourceSupport:null,materialCompleteness:null,unsupportedClaims:[],reviewerId:null,notes:''}});
    mapping.push({blindId,trialId:trial.trialId,eventId:output.eventId,arm:trial.arm});
  }
  return {rows:shuffle(publicRows,rng(seed)),mapping,
    blinding:'Condition labels, call counts and latencies removed; content may still reveal policy. Not double-blind.'};
}
