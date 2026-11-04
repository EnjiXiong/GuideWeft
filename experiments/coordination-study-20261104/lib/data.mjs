import {join} from 'node:path';
import {readJSON,requireThat,digest,shuffle,rng} from './util.mjs';
import {parseGuide} from '../../../prototypes/aoi-companion/lib/task-flow.mjs';

export const ARMS=Object.freeze(['R','S','S-no-local','S-no-timing']);
export async function loadTasks(root,split='development') {
  requireThat(['development','test'].includes(split),'Unknown split');
  const tasks=await readJSON(join(root,'tasks',split+'.json'));
  for(const task of tasks)validateTask(task);
  return tasks;
}
export function validateTask(t) {
  requireThat(t.schemaVersion===1&&typeof t.id==='string','Invalid task identity');
  requireThat(['development','test'].includes(t.split),'Invalid split');
  requireThat(typeof t.goal==='string'&&t.goal.length<=200,'Invalid goal');
  requireThat(Array.isArray(t.initialFacts)&&t.initialFacts.length<=12,'Invalid facts');
  requireThat(t.initialFacts.every(f=>typeof f==='string'&&f.length<=400),'Invalid fact text');
  parseGuide(t.guide);
  requireThat(t.events.length>=4&&t.events.length<=8,'Expected 4–8 events');
  requireThat(new Set(t.events.map(e=>e.id)).size===t.events.length,'Duplicate event');
  let at=-1;
  for(const e of t.events){
    requireThat(Number.isFinite(e.atMs)&&e.atMs>=at,'Invalid event clock');at=e.atMs;
    requireThat(['start','message','refresh','refresh_async','settle','page','tick','review','stop','resume','dismiss'].includes(e.kind),'Unknown event kind');
    if(e.page)requireThat(t.pages[e.page],'Unknown page');
  }
  for(const p of Object.values(t.pages)){
    requireThat(p.evidence.length>0&&p.evidence.length<=24,'Invalid evidence count');
    requireThat(new Set(p.evidence.map(e=>e.key)).size===p.evidence.length,'Duplicate page keys');
    for(const e of p.evidence)requireThat(e.label&&e.label.length<=160&&e.text.length<=700,'Invalid evidence');
  }
  // Runtime tasks contain observations/instructions, never scoring rubrics.
  const keys=new Set(['schemaVersion','id','split','domain','templateGroup','layoutGroup','provenance','goal','guide','initialFacts','pages','events']);
  requireThat(Object.keys(t).every(k=>keys.has(k)),'Evaluator data in runtime task');
  for(const e of t.events)requireThat(!('expected'in e)&&!('gold'in e)&&!('answer'in e),'Gold in event');
  const scan=value=>{if(value&&typeof value==='object')for(const [key,v]of Object.entries(value)){
    requireThat(!['gold','eventGold','terminal','expected','answer','reviewerId','correctRoute'].includes(key),'Evaluator field in runtime task: '+key);scan(v);
  }};scan(t);
  return t;
}
export async function validateDataset(root) {
  const dev=await loadTasks(root,'development'),test=await loadTasks(root,'test');
  requireThat(dev.length===12&&test.length===24,'Wrong split counts');
  const all=[...dev,...test];requireThat(new Set(all.map(t=>t.id)).size===36,'Duplicate task ID');
  const manifest=await readJSON(join(root,'tasks/manifest.json'));
  requireThat(manifest.count===all.length&&all.every(t=>manifest.taskHashes[t.id]===digest(t)),'Task manifest differs from dataset');
  for(const key of ['templateGroup','layoutGroup']){
    const seen=new Set(dev.map(t=>t[key]));
    requireThat(test.every(t=>!seen.has(t[key])),'Development/test '+key+' overlap');
  }
  for(const split of ['development','test']){
    const tasks=split==='development'?dev:test;
    const gold=await readJSON(join(root,'gold',split+'.json'));
    requireThat(gold.length===tasks.length&&new Set(gold.map(g=>g.taskId)).size===tasks.length,'Gold count mismatch');
    for(const t of tasks){
      const g=gold.find(g=>g.taskId===t.id);requireThat(g,'Missing gold');
      requireThat(Object.keys(g.eventGold).length===t.events.length&&Object.keys(g.eventGold).every(id=>t.events.some(e=>e.id===id)),'Gold event mismatch');
    }
  }
  return {development:12,test:24,domains:Object.fromEntries(['reimbursement','booking','borrowing'].map(d=>[d,all.filter(t=>t.domain===d).length])),
    status:'structural_validation_only; semantic_review_pending'};
}
export function makeSchedule(tasks,{repeats=3,seed=20261104,arms=ARMS}={}) {
  requireThat(Number.isSafeInteger(repeats)&&repeats>0&&repeats<=10,'Invalid repeats');
  requireThat(arms.length>0&&arms.every(a=>ARMS.includes(a))&&new Set(arms).size===arms.length,'Invalid arms');
  requireThat(Number.isSafeInteger(seed)&&seed>0&&seed<=4294967295,'Invalid seed');
  const random=rng(seed),rows=[];
  for(let repeat=1;repeat<=repeats;repeat++)for(const t of shuffle(tasks,random))for(const arm of shuffle(arms,random)){
    rows.push({trialId:`${t.id}__${arm}__${repeat}`,taskId:t.id,taskHash:digest(t),arm,repeat,order:rows.length+1});
  }
  return rows;
}
