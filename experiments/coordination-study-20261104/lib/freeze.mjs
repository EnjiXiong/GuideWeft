import {readdir,readFile} from 'node:fs/promises';
import {join,relative,resolve} from 'node:path';
import {readJSON,digest,requireThat,writeJSON} from './util.mjs';
import {loadTasks,ARMS,validateDataset} from './data.mjs';
import {ARM_CONTRACT} from './adapter.mjs';

export async function sourceInventory(root){
  const paths=[];
  async function walk(dir){
    for(const entry of await readdir(dir,{withFileTypes:true})){
      if(['.runtime','node_modules','.git'].includes(entry.name))continue;
      const path=join(dir,entry.name);
      if(entry.isDirectory())await walk(path);
      else if(/\.(mjs|js|html|css)$/.test(entry.name))paths.push(path);
    }
  }
  await walk(root);await walk(resolve(root,'../../prototypes/aoi-companion/lib'));
  const result={};
  for(const path of paths.sort())result[relative(root,path)]=digest(await readFile(path,'utf8'));
  for(const name of ['PROTOCOL.md','package.json'])result[name]=digest(await readFile(join(root,name),'utf8'));
  return result;
}
export function checkReview(tasks,gold,review){
  requireThat(Array.isArray(review.cases),'Review cases required');
  requireThat(new Set(review.cases.map(r=>r.taskId)).size===review.cases.length,'Duplicate review case');
  for(const task of tasks){
    const r=review.cases.find(r=>r.taskId===task.id),g=gold.find(g=>g.taskId===task.id);
    requireThat(r?.decision==='approved'&&r.humanAttestation===true,'Independent human review pending: '+task.id);
    requireThat(typeof r.reviewerId==='string'&&r.reviewerId.trim()&&!/assistant|codex|mock|fixture/i.test(r.reviewerId),'Human reviewer identity required');
    requireThat(r.taskHash===digest(task)&&r.goldHash===digest(g),'Review does not match current task/gold: '+task.id);
  }
}
export const DEFAULT_ENDPOINT='https://api.deepseek.com/chat/completions';
export function checkEndpoint(endpoint){
  const url=new URL(endpoint);
  requireThat(url.protocol==='https:'&&!url.username&&!url.password&&!url.search&&!url.hash,'Expected credential-free HTTPS endpoint');
  return url.href;
}
export async function createFreeze(root,{reviewPath,model,out,seed=20261104,endpoint=DEFAULT_ENDPOINT}){
  requireThat(typeof model==='string'&&model.trim(),'Explicit model required');
  requireThat(Number.isSafeInteger(seed)&&seed>0&&seed<=4294967295,'Invalid seed');
  endpoint=checkEndpoint(endpoint);
  await validateDataset(root);
  const tasks=await loadTasks(root,'test'),gold=await readJSON(join(root,'gold/test.json')),review=await readJSON(reviewPath);
  checkReview(tasks,gold,review);
  const manifest={schemaVersion:1,status:'reviewed_and_frozen',createdAt:new Date().toISOString(),
    study:'coordination-study-20261104',studyPurpose:'optional_component_diagnostics_not_primary_system_evaluation',kind:'fixed_event_replay',seed,arms:ARMS,armContract:ARM_CONTRACT,repeats:3,
    modelSettings:{requestedModel:model,endpoint,temperature:0,maxTokens:1600,thinking:'disabled',requestTimeoutMs:60000,retries:0},
    taskHashes:Object.fromEntries(tasks.map(t=>[t.id,digest(t)])),goldHashes:Object.fromEntries(gold.map(g=>[g.taskId,digest(g)])),
    reviewHash:digest(review),review,sourceHashes:await sourceInventory(root)};
  manifest.hash=digest(manifest);await writeJSON(out,manifest,{exclusive:true});return manifest;
}
export async function verifyFreeze(root,path,{model,endpoint}={}){
  const manifest=await readJSON(path),{hash,...body}=manifest;
  requireThat(manifest.status==='reviewed_and_frozen'&&digest(body)===hash,'Invalid freeze');
  requireThat(!model||manifest.modelSettings.requestedModel===model,'Model differs from freeze');
  requireThat(!endpoint||manifest.modelSettings.endpoint===checkEndpoint(endpoint),'Endpoint differs from freeze');
  requireThat(manifest.modelSettings.temperature===0&&manifest.modelSettings.maxTokens===1600&&manifest.modelSettings.thinking==='disabled'&&manifest.modelSettings.requestTimeoutMs===60000&&manifest.modelSettings.retries===0,'Model settings differ from implementation');
  requireThat(digest(manifest.arms)===digest(ARMS)&&digest(manifest.armContract)===digest(ARM_CONTRACT)&&manifest.repeats===3,'Condition design differs from implementation');
  requireThat(digest(await sourceInventory(root))===digest(manifest.sourceHashes),'Code or protocol changed after freeze');
  const tasks=await loadTasks(root,'test'),gold=await readJSON(join(root,'gold/test.json'));
  requireThat(digest(Object.fromEntries(tasks.map(t=>[t.id,digest(t)])))===digest(manifest.taskHashes),'Tasks changed after freeze');
  requireThat(digest(Object.fromEntries(gold.map(g=>[g.taskId,digest(g)])))===digest(manifest.goldHashes),'Gold changed after freeze');
  requireThat(digest(manifest.review)===manifest.reviewHash,'Review changed');
  checkReview(tasks,gold,manifest.review);
  return manifest;
}
