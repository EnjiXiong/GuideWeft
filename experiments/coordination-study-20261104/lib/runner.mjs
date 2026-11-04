import {mkdir} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {performance} from 'node:perf_hooks';
import {loadTasks,makeSchedule,ARMS,validateDataset} from './data.mjs';
import {createReplayAdapter,ARM_CONTRACT} from './adapter.mjs';
import {createJournal,readJournal,intervalSummary} from './journal.mjs';
import {mockProvider,apiProvider} from './providers.mjs';
import {sourceInventory,verifyFreeze,DEFAULT_ENDPOINT,checkEndpoint} from './freeze.mjs';
import {scoreTrials,blindReviewExport} from './scorer.mjs';
import {readJSON,writeJSON,requireThat,digest} from './util.mjs';

export async function runStudy(root,{out,mode='smoke',split='development',repeats=1,seed=20261104,arms=ARMS,freezePath,apiConfig,onProgress=()=>{}}){
  requireThat(['smoke','development','formal'].includes(mode),'Unknown run mode');
  requireThat(out,'Output directory required');await validateDataset(root);
  let freeze=null;
  const endpoint=mode==='smoke'?null:checkEndpoint(apiConfig?.endpoint||DEFAULT_ENDPOINT);
  if(mode==='formal'){
    requireThat(split==='test'&&freezePath,'Formal runs require test split and reviewed freeze');
    freeze=await verifyFreeze(root,freezePath,{model:apiConfig?.model,endpoint});
    requireThat(repeats===freeze.repeats&&seed===freeze.seed&&digest(arms)===digest(freeze.arms),'Run differs from frozen design');
  }else if(mode==='development')requireThat(split==='development','Model development cannot use candidate test split');
  const provider=mode==='smoke'?mockProvider():apiProvider({...apiConfig,endpoint,maxTokens:1600,timeoutMs:60000});
  const tasks=await loadTasks(root,split),schedule=makeSchedule(tasks,{repeats,seed,arms});
  await mkdir(dirname(out),{recursive:true});await mkdir(out); // fail rather than overwrite
  const evidenceKind=mode==='smoke'?'software_smoke':mode==='formal'?'synthetic_model_formal':'synthetic_model_development';
  const manifest={schemaVersion:1,runId:randomUUID(),createdAt:new Date().toISOString(),mode,evidenceKind,
    studyPurpose:'optional_component_diagnostics_not_primary_system_evaluation',
    split,seed,repeats,arms,armContract:ARM_CONTRACT,requestedModel:provider.model,
    nodeVersion:process.version,productionVersion:(await readJSON(join(root,'../../prototypes/aoi-companion/package.json'))).version,
    modelSettings:mode==='smoke'?null:{endpoint,temperature:0,maxTokens:1600,thinking:'disabled',requestTimeoutMs:60000,retries:0},
    scheduleHash:digest(schedule),taskHashes:Object.fromEntries(tasks.map(t=>[t.id,digest(t)])),
    goldHash:digest(await readJSON(join(root,'gold',split+'.json'))),sourceHashes:await sourceInventory(root),freezeHash:freeze?.hash||null,
    plannedTrials:schedule.length,independentCompletionObserved:false,
    interpretation:mode==='smoke'?'Software fixture only; not model or human evidence':'Fixed-event replay; not closed-loop task completion or human time'};
  await writeJSON(join(out,'manifest.json'),manifest,{exclusive:true});await writeJSON(join(out,'schedule.json'),schedule,{exclusive:true});
  const journal=await createJournal(join(out,'events.jsonl'),manifest),trials=[];
  try{
    for(const row of schedule){
      const task=tasks.find(t=>t.id===row.taskId),started=performance.now();
      const trial={...row,outputs:[],error:null,terminalObservation:null};let adapter;
      await journal.append('trial_start',row);
      try{
        adapter=createReplayAdapter({task,arm:row.arm,provider,journal,trialId:row.trialId});
        for(const event of task.events)trial.outputs.push(await adapter.dispatch(event));
      }catch{trial.error='TRIAL_RUNTIME_ERROR';await journal.append('trial_error',{...row,error:trial.error});}
      finally{if(adapter){await adapter.close();trial.metrics=adapter.metrics();}}
      trial.wallElapsedMs=performance.now()-started;
      trial.scenarioDurationMs=task.events.at(-1).atMs;trial.userBlockedMs=null;
      await journal.append('trial_end',{...row,error:trial.error,eventErrors:trial.outputs.filter(o=>o.error).length,metrics:trial.metrics,trialHash:digest(trial)});
      await writeJSON(join(out,'trials',row.trialId+'.json'),trial,{exclusive:true});trials.push(trial);
      onProgress({completed:trials.length,total:schedule.length,trialId:row.trialId});
    }
    await journal.append('run_end',{completed:trials.length,planned:schedule.length,status:'finished'});
  }finally{await journal.close();}
  await writeJSON(join(out,'trials.json'),trials,{exclusive:true});
  const result=await scoreRun(root,out);return {out,...result.summary};
}

export async function scoreRun(root,out){
  const manifest=await readJSON(join(out,'manifest.json')),schedule=await readJSON(join(out,'schedule.json'));
  const tasks=await loadTasks(root,manifest.split),gold=await readJSON(join(root,'gold',manifest.split+'.json'));
  requireThat(manifest.scheduleHash===digest(schedule),'Schedule changed');
  requireThat(digest(manifest.sourceHashes)===digest(await sourceInventory(root)),'Code/protocol changed since run; use a labelled re-analysis');
  requireThat(manifest.goldHash===digest(gold),'Gold changed since run; fork a labelled re-analysis');
  for(const task of tasks)requireThat(manifest.taskHashes[task.id]===digest(task),'Task changed since run');
  // Read individual files so interrupted runs retain missing trials in denominators.
  const trials=[];
  for(const row of schedule){try{trials.push(await readJSON(join(out,'trials',row.trialId+'.json')));}catch(e){if(e.code!=='ENOENT')throw e;}}
  const events=await readJournal(join(out,'events.jsonl'));
  requireThat(events[0].runId===manifest.runId&&events[0].evidenceKind===manifest.evidenceKind&&digest(events[0].data)===digest(manifest),'Journal and manifest mismatch');
  for(const trial of trials){
    const end=events.find(e=>e.kind==='trial_end'&&e.data.trialId===trial.trialId);
    requireThat(end?.data.trialHash===digest(trial),'Trial file differs from journal: '+trial.trialId);
  }
  const scores=scoreTrials(schedule,trials,Object.fromEntries(gold.map(g=>[g.taskId,g])));
  const starts=new Map(),ended=new Set(),intervals=[];
  for(const e of events){
    if(e.kind==='model_start')starts.set(e.data.callId,e.wallMs);
    if(['model_end','model_error'].includes(e.kind)&&starts.has(e.data.callId)){
      intervals.push({kind:'model',start:starts.get(e.data.callId),end:e.wallMs});ended.add(e.data.callId);
    }
  }
  const byArm=Object.fromEntries(manifest.arms.map(arm=>{
    const rows=scores.filter(s=>s.arm===arm),calls=events.filter(e=>e.kind==='model_start'&&e.data.arm===arm),
      finished=events.filter(e=>['model_end','model_error'].includes(e.kind)&&e.data.arm===arm).map(e=>e.data);
    return [arm,{planned:rows.length,recorded:rows.filter(r=>r.status!=='missing_trial').length,
      contractPasses:rows.filter(r=>r.contractPass).length,modelCalls:calls.length,
      modelErrors:finished.filter(c=>c.error).length,unsettledCalls:calls.filter(c=>!ended.has(c.data.callId)).length,
      modelLatencySumMs:finished.reduce((s,c)=>s+c.latencyMs,0),
      callsWithTokenUsage:finished.filter(c=>Number.isFinite(c.usage?.promptTokens)&&Number.isFinite(c.usage?.completionTokens)).length,
      reportedPromptTokens:finished.reduce((s,c)=>s+(c.usage?.promptTokens||0),0),reportedCompletionTokens:finished.reduce((s,c)=>s+(c.usage?.completionTokens||0),0)}];
  }));
  const summary={evidenceKind:manifest.evidenceKind,studyPurpose:manifest.studyPurpose,planned:schedule.length,recorded:trials.length,
    rubricReviewStatus:manifest.freezeHash?'human_reviewed_frozen':'pending_independent_review',
    completeJournal:events.at(-1)?.kind==='run_end',semanticCorrect:null,independentTaskSuccess:null,
    timing:intervalSummary(intervals),byArm,
    warning:'Contract checks are provisional authored rubric checks; semantic correctness needs blinded human review. Replays contain no participant completion/wait time.'};
  await writeJSON(join(out,'scores.json'),{summary,scores});
  const blind=blindReviewExport(tasks,trials,{seed:manifest.seed});
  await writeJSON(join(out,'review','responses.json'),{blinding:blind.blinding,rows:blind.rows});
  await writeJSON(join(out,'private','blinding-key.json'),blind.mapping);
  return {summary,scores};
}
