// Actual configured-model development checks on invented data. No mic/form writes.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const bridge=JSON.parse(await readFile(process.argv[2],'utf8'));
const api=async(path,body)=>{
 const r=await fetch(bridge.origin+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{'X-Sage-Token':bridge.token,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(100000)});
 const result=await r.json();if(!r.ok)throw Error(result.code||'BRIDGE_ERROR');return result;
};
const initial=await api('state');assert.equal(initial.goal,'','Use a fresh empty test session.');
assert.equal(initial.execution.busy,false);assert.equal(initial.speech.recording,false);
const fixture=JSON.parse(await readFile(new URL('../fixtures/task-intent/cases.json',import.meta.url),'utf8'));
const records=[];
try{
 await api('task/start',{goal:'为课程项目申请新的实验资源',url:'http://127.0.0.1:48656/',guide:{title:'虚构资源指南 v1',text:await readFile(new URL('../fixtures/task-guide/guide.md',import.meta.url),'utf8')}});
 for(const c of fixture.cases){
  // Respect the existing manual-guidance cooldown. This test pacing is excluded
  // from request latency and is not a human efficiency measurement.
  await new Promise(r=>setTimeout(r,3100));
  const before=await api('state'),task=before.taskFlow,start=performance.now();
  let result,pass=true,failures=[];
  const check=(condition,label)=>{if(!condition){pass=false;failures.push(label);}};
  try{
   result=await api('task/message',{text:c.text,taskId:task.id,revision:task.revision,questionId:before.userState.pending?.id??null});
   const after=await api('state');
   check(result.turn.action===c.action,'action');
   check(after.browser.url===before.browser.url,'no_automatic_navigation');
   check(result.completed.length===0,'no_automatic_completion');
   if(c.action==='replace_goal'){
    check(result.id!==task.id,'new_task_identity');check(c.text.includes(result.goal),'literal_goal_quote');
    check(result.goal.includes(c.goalIncludes),'intended_outcome');
    if(c.goalExcludes)check(!result.goal.includes(c.goalExcludes),'discard_old_outcome');
    check(after.userState.facts.length===0,'old_facts_cleared');
   }else check(result.goal===task.goal,'goal_preserved');
   if(c.noNextStep)check(result.current===null,'explanation_without_task_action');
   if(c.action==='clarify')check(result.current===null&&result.turn.phase==='needs_clarification','hold_old_actions');
   if(c.targetPath){const ref=result.current?.references?.find(r=>r.id===result.current.targetId);check(ref?.url&&new URL(ref.url).pathname===c.targetPath,'correct_new_route');}
   if(c.irrelevantMaterial)check(!result.current?.materials.some(m=>m.label.includes(c.irrelevantMaterial)),'no_old_material_requirement');
   if(c.action==='stop')check(result.stopped===true,'stopped');
   check(after.speech.recording===false&&after.speech.tts.phase==='idle','audio_off');
   const row={case:c.id,expected:c.action,actual:result.turn.action,passed:pass,failures,seconds:Number(((performance.now()-start)/1000).toFixed(3)),model:result.turn.model||null};
   records.push({...row,text:c.text,goal:result.goal,reply:after.reply,guidanceStatus:after.guidance?.status,instruction:result.current?.instruction||null,references:result.current?.references||[],materials:result.current?.materials||[]});console.log(JSON.stringify(row));
  }catch(e){records.push({case:c.id,passed:false,failures:[e.message],seconds:Number(((performance.now()-start)/1000).toFixed(3))});console.log(JSON.stringify(records.at(-1)));await api('task/stop',{});}
 }
}finally{
 await api('task/stop',{}).catch(()=>{});
 const dir=new URL('../.runtime/task-intent-check/',import.meta.url);await mkdir(dir,{recursive:true});
 await writeFile(new URL('run-'+Date.now()+'.json',dir),JSON.stringify(records,null,2),{mode:0o600});
}
const passed=records.filter(r=>r.passed).length;
console.log(JSON.stringify({passed,total:fixture.cases.length,synthetic:true,split:fixture.split,noAudioCapture:true}));
assert.equal(passed,fixture.cases.length,'See private test record for first-attempt failures.');
