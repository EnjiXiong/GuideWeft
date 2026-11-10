import test from 'node:test';
import assert from 'node:assert/strict';
import {dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {GOAL_MAX,QUESTION_MAX,TASK_START_BODY_MAX,JSON_BODY_MAX} from '../lib/input-limits.mjs';
import {validateGoal,validateQuestion,buildInput} from '../lib/attention.mjs';
import {createController} from '../lib/controller.mjs';
import {createTaskFlow} from '../lib/task-flow.mjs';
import {localTaskIntent} from '../lib/task-router.mjs';
import {TASK_INTENT_PROMPT,validateTaskIntent} from '../lib/task-intent.mjs';
import {taskIntentModel} from '../lib/task-intent-model.mjs';
import {startServer} from '../lib/server.mjs';

const root=dirname(dirname(fileURLToPath(import.meta.url)));
const goal=n=>'核对'.repeat(Math.floor((n-1)/2))+'案'.repeat((n-1)%2)+'末';
const page=()=>({version:1,source:'manual',timestamp:Date.now(),confidence:1,dwellMs:0,
 page:{id:'page',title:'Synthetic archive',evidence:[]},region:{id:'overview',label:'Overview',excerpt:'Archive workspace'}});
function fixture({interpret}={}){
 const calls=[],opened=[];let flow;
 const c=createController({automatic:false,cooldownMs:0,guide:async(a,question,signal,context)=>{
  calls.push({question,context:structuredClone(context),input:JSON.parse(buildInput(a,question,context))});
  return {text:'已收到当前任务。'};
 }});
 const browser={state:()=>({connected:true}),open:async value=>opened.push(value),overview:async()=>c.attention(page()),
  taskPage:async()=>({key:'document'}),clearTaskCue:async()=>{}};
 flow=createTaskFlow({controller:c,browser,interpret,intervalMs:0,refreshReuseMs:0});
 return {c,flow,calls,opened,start:(text,guide={})=>flow.start({goal:text,url:'https://example.org',guide}),
  send:text=>{const s=flow.state();return flow.message({text,taskId:s.id,revision:s.revision,questionId:null});},
  close(){flow.close();c.close();}};
}
test('goal and message boundaries preserve full UTF-16 text and reject one unit over',()=>{
 assert.equal(GOAL_MAX,1000);assert.equal(QUESTION_MAX,1200);
 for(const text of [goal(201),goal(307),goal(1000),'😀'.repeat(500)]){
  assert.equal(validateGoal(text),text);assert.equal(validateGoal(' '+text+' '),text);
 }
 for(const text of [goal(1001),'😀'.repeat(501)])assert.throws(()=>validateGoal(text),/1000/);
 assert.equal(validateQuestion(goal(1200)),goal(1200));assert.throws(()=>validateQuestion(goal(1201)),/1200/);
 assert.equal(validateGoal(''),'');for(const value of [null,false,7,[]])assert.throws(()=>validateGoal(value));
});
test('long start reaches normal guidance with the complete goal and overlong replacement preserves the old task',async()=>{
 const f=fixture();try{
  for(const length of [201,307,1000]){
   const text=goal(length);const started=await f.start(text,{title:'Synthetic instructions',text:'Keep the original archive.'});
   assert.equal(started.goal,text);assert.equal(f.calls.at(-1).context.goal,text);assert.equal(f.calls.at(-1).input.explicitGoal,text);
  }
  const before=f.flow.state(),calls=f.calls.length,opened=f.opened.length;
  await assert.rejects(f.start(goal(1001)),/1000/);
  await assert.rejects(f.flow.start(null),/任务/);
  assert.equal(f.flow.state().id,before.id);assert.equal(f.flow.state().goal,before.goal);
  assert.equal(f.calls.length,calls);assert.equal(f.opened.length,opened);
 }finally{f.close();}
});
test('automatic initial goals are never sliced and a longer general question is retained without a partial goal',async()=>{
 for(const length of [307,1000,1200]){
  const f=fixture();try{
   f.c.attention(page());const text=goal(length);await f.c.ask({question:text,pin:true});
   assert.equal(f.calls[0].question,text);assert.equal(f.calls[0].input.question,text);
   assert.equal(f.c.state().goal,length<=GOAL_MAX?text:'');
  }finally{f.close();}
 }
});
test('literal and model-routed goal changes preserve the exact long outcome, punctuation and supplied-source guard',async()=>{
 for(const local of [true,false]){
  const text=goal(999)+'。',message=(local?'目标改为：':'这次不做原来的安排，改成')+text;
  const f=fixture({interpret:async()=>({raw:JSON.stringify({action:'replace_goal',goalQuote:text,question:null}),model:'synthetic'})});
  try{
   await f.start('Original request');await f.send(message);
   assert.equal(f.flow.state().goal,text);assert.equal(f.calls.at(-1).context.goal,text);
   const before=f.flow.state(),calls=f.calls.length;
   await assert.rejects(f.send('目标改为：'+goal(1001)),/1000/);
   assert.equal(f.flow.state().id,before.id);assert.equal(f.flow.state().goal,text);assert.equal(f.calls.length,calls);
  }finally{f.close();}
 }
 assert.match(TASK_INTENT_PROMPT,/1000 UTF-16/);
 const text=goal(1000),valid={action:'replace_goal',goalQuote:text,question:null};
 assert.equal(validateTaskIntent(valid,'改为'+text).goal,text);
 assert.throws(()=>validateTaskIntent({...valid,goalQuote:goal(1001)},goal(1001)),/未通过/);
 assert.throws(()=>validateTaskIntent({...valid,goalQuote:'NOT SUPPLIED'},text),/未通过/);
 assert.equal(JSON.parse(localTaskIntent({text:'目标改为：'+text}).raw).goalQuote,text);
});
test('intent output budget supports a complete long goal echo while tools and request count remain unchanged',async()=>{
 const requests=[];let config;
 const text=goal(1000),raw=JSON.stringify({action:'replace_goal',goalQuote:text,question:null});
 const ctx={agentDefaultModel:{currentSelection:()=>({provider:'deepseek',model:'synthetic'})},
 llm:{prepareCall:async value=>{config=value;return {config:value,stream:async function*(request){requests.push(request);
  yield {type:'text-delta',index:0,text:raw};yield {type:'finish',reason:{kind:'stop'}};}};}},
 sessions:{create:()=>({id:'synthetic',append(){},deriveMessages:()=>[]}),flush:async()=>{}}};
 const result=await taskIntentModel(ctx,'/synthetic')({text:'改为'+text,goal:'Old',facts:[]},new AbortController().signal);
 assert.equal(config.maxTokens,2400);assert.equal(requests.length,1);assert.equal(validateTaskIntent(result.raw,'改为'+text).goal,text);
 assert.equal(requests[0].tools,undefined);
});
test('goal API validates before resetting the task or stopping execution and preserves an invalid draft',async()=>{
 const f=fixture();let stops=0,speechStops=0;const bridge=await startServer({controller:f.c,taskFlow:f.flow,root,
  executor:{stop(){stops++;},close(){}},speech:{stop(){speechStops++;},close(){}}});
 const headers={'X-Sage-Token':bridge.token,'Content-Type':'application/json'};
 const post=body=>fetch(bridge.origin+'/api/goal',{method:'POST',headers,body:JSON.stringify(body)});
 try{
  await f.start('Retain this task');const before=f.flow.state();
  for(const body of [{goal:goal(1001)},{goal:'😀'.repeat(501)},{goal:null},{},null]){
   const response=await post(body);assert.equal(response.status,400);assert.equal((await response.json()).code,'INVALID_INPUT');
   assert.equal(f.flow.state().id,before.id);assert.equal(f.flow.state().active,true);assert.equal(f.c.state().goal,before.goal);
  }
  assert.equal(stops,0);assert.equal(speechStops,0);
  assert.equal((await post({goal:goal(1000)})).status,200);assert.equal(f.c.state().goal,goal(1000));assert.equal(f.flow.state().active,false);
 }finally{await bridge.close();f.close();}
});
test('only task/start accepts the larger bounded JSON payload needed for full multilingual goal and guide',async()=>{
 const f=fixture(),bridge=await startServer({controller:f.c,taskFlow:f.flow,root});
 const headers={'X-Sage-Token':bridge.token,'Content-Type':'application/json'};
 const post=(path,body)=>fetch(bridge.origin+path,{method:'POST',headers,body});
 try{
  const body=JSON.stringify({goal:goal(1000),url:'https://example.org/'+'中'.repeat(2000),
   guide:{title:'章'.repeat(120),text:'文'.repeat(3000)}});
  assert.ok(Buffer.byteLength(body)>JSON_BODY_MAX);assert.ok(Buffer.byteLength(body)<TASK_START_BODY_MAX);
  assert.equal((await post('/api/task/start',body)).status,200);assert.equal(f.calls.length,1);
  assert.equal(f.flow.state().goal,goal(1000));assert.equal(f.flow.state().guideText,'文'.repeat(3000));
  const before=f.flow.state();
  const atLimit=JSON.stringify({goal:'Bounded',url:'https://example.org',unused:''});
  const padded=atLimit.replace('"unused":""','"unused":"'+ 'x'.repeat(TASK_START_BODY_MAX-Buffer.byteLength(atLimit))+'"');
  assert.equal(Buffer.byteLength(padded),TASK_START_BODY_MAX);assert.equal((await post('/api/task/start',padded)).status,200);
  const current=f.flow.state();
  assert.equal((await post('/api/task/start',padded+' ')).status,413);
  assert.equal(f.flow.state().id,current.id);assert.equal(f.flow.state().goal,current.goal);
  assert.equal((await post('/api/goal',' '.repeat(JSON_BODY_MAX+1))).status,413);
  assert.equal((await post('/api/task/start',JSON.stringify({goal:'Keep',url:'https://example.org',guide:{title:'X',text:'x'.repeat(3001)}}))).status,400);
  assert.equal(f.flow.state().id,current.id);assert.notEqual(current.id,before.id);
 }finally{await bridge.close();f.close();}
});
