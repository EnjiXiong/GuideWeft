import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTaskIntentInput,validateTaskIntent,isExplicitStop} from '../lib/task-intent.mjs';
import {createTaskFlow} from '../lib/task-flow.mjs';
import {localTaskIntent} from '../lib/task-router.mjs';
import {createController} from '../lib/controller.mjs';
import {validateGuidance} from '../lib/guidance.mjs';
import {startServer} from '../lib/server.mjs';
const plan=(action,goalQuote=null,question=null)=>({raw:JSON.stringify({action,goalQuote,question}),model:'synthetic'});
const event=()=>({version:1,source:'manual',timestamp:Date.now(),confidence:1,dwellMs:0,
 page:{id:'page',title:'Invented portal',evidence:[{id:'p0',label:'Application records',text:'Open your records',kind:'link'}]},region:{id:'overview',label:'Portal',excerpt:'New application and records'}});
function fixture({interpret=async()=>plan('follow_up'),firstQuestion=false,intentTimeoutMs=undefined,localRouting=false,refreshReuseMs=0,now=Date.now}={}) {
 let calls=[],intentInputs=[],openings=0,clears=0,key='p1',content='Open your records';
 const c=createController({cooldownMs:0,automatic:false,guide:async(a,q,signal,context)=>{
  calls.push(structuredClone({question:q,...context}));
  const clarification=firstQuestion&&calls.length===1?{slot:'route',kind:'goal',question:'申请还是查询？',neededFor:'选择入口',options:[{label:'申请',outcome:'新申请',sourceIds:['p0']},{label:'查询',outcome:'申请记录',sourceIds:['p0']}]}:null;
  return {text:'Use the observed entry',guidance:{status:clarification?'clarification_needed':'ready',summary:'Use the observed entry',clarification,
   nextStep:clarification?null:{instruction:'Open records',targetId:'p0',materials:[],preconditions:[],expectedObservation:'Records visible',sourceIds:['p0']},missing:[],references:[{id:'p0',kind:'link',label:'Records'}],pageId:'page',userStateRevision:context.decision.revision}};
 }});
 const browser={state:()=>({connected:true}),open:async()=>{openings++;},overview:async()=>{const a=event();a.page.evidence[0].text=content;return c.attention(a);},
  taskPage:async()=>({key}),taskCue:async()=>({shown:true}),clearTaskCue:async()=>{clears++;},openTaskTarget:async()=>{throw Error('No automatic navigation is allowed in an intention turn');}};
 const flow=createTaskFlow({controller:c,browser,intervalMs:0,localRouting,refreshReuseMs,now,intentTimeoutMs,interpret:async(input,signal)=>{intentInputs.push(input);return interpret(input,signal);}});
 return {c,flow,calls,intentInputs,get openings(){return openings;},get clears(){return clears;},setKey(v){key=v;},setContent(v){content=v;},
  async start(){return flow.start({goal:'申请新的计算资源',url:'https://example.org',guide:{title:'Invented rules v1',text:'# Materials\n\nUse a project summary for a new application.'}});},
  send(text,overrides={}){const s=flow.state();return flow.message({taskId:s.id,revision:s.revision,questionId:c.state().userState.pending?.id??null,text,...overrides});},
  close(){flow.close();c.close();}};
}

test('intent input excludes page/guide/model-history text; schema rejects invented goals and extra permissions',()=>{
 const input=JSON.parse(buildTaskIntentInput({text:'改成查询进度',goal:'申请',page:'UNTRUSTED',guide:'UNTRUSTED',history:['UNTRUSTED']}));
 assert.deepEqual(Object.keys(input),['latestUserMessage','currentGoal','pendingQuestion','pendingChange','facts']);
 assert.ok(!JSON.stringify(input).includes('UNTRUSTED'));
 assert.deepEqual(validateTaskIntent(plan('replace_goal','查询进度').raw,'改成查询进度'),{action:'replace_goal',goal:'查询进度',question:null});
 for(const raw of [plan('replace_goal','查询并提交').raw,JSON.stringify({action:'stop',goalQuote:null,question:null,authorized:true}),plan('follow_up','申请').raw,'not json'])
  assert.throws(()=>validateTaskIntent(raw,'改成查询进度'),/未通过/);
});
test('exact Stop bypass does not match negation or quoted instructions',()=>{
 for(const text of ['停止','请先暂停指导','stop','Please pause.'])assert.equal(isExplicitStop(text),true);
 for(const text of ['不要停止','网页写着停止','请解释停止的含义','"stop"'])assert.equal(isExplicitStop(text),false);
});
test('goal replacement clears old facts/history/progress and rotates task ID before fresh guidance',async()=>{
 const f=fixture({interpret:async()=>plan('replace_goal','查询已有申请的进度')});try{
  await f.start();const old=f.flow.state();
  f.c.progress({action:'update',revision:f.c.state().userState.revision,facts:['只申请新的 GPU 资源'],topics:[]});
  await f.flow.progress({stepId:old.current.id,status:'completed'});
  await f.send('不申请新的了，改成查询已有申请的进度');const s=f.flow.state(),context=f.calls.at(-1);
  assert.equal(s.goal,'查询已有申请的进度');assert.notEqual(s.id,old.id);
  assert.deepEqual(s.completed,[]);assert.deepEqual(context.history,[]);assert.deepEqual(context.userState.facts,[]);
  assert.equal(s.guideTitle,'Invented rules v1');assert.equal(f.openings,1);
  assert.equal(s.turn.action,'replace_goal');assert.equal(s.stopped,false);
  await assert.rejects(f.flow.open({stepId:old.current.id}),/变化/);
 }finally{f.close();}
});
test('ordinary follow-up and a completion utterance do not replace the goal or mark completion',async()=>{
 const f=fixture();try{
  await f.start();const old=f.flow.state();
  f.c.progress({action:'update',revision:f.c.state().userState.revision,facts:['用途是教学'],topics:[]});
  await f.send('如果改成查询进度，需要准备什么？');assert.equal(f.flow.state().id,old.id);
  assert.equal(f.calls.at(-1).userState.facts[0].text,'用途是教学');
  await f.send('完成了');assert.equal(f.flow.state().goal,old.goal);assert.deepEqual(f.flow.state().completed,[]);
 }finally{f.close();}
});
test('an ambiguous replacement holds automatic guidance until a literal new outcome is supplied',async()=>{
 let n=0;const f=fixture({interpret:async()=>++n===1?plan('clarify',null,'新的目标是什么？'):plan('replace_goal','查询进度')});try{
  await f.start();await f.send('换一个');assert.equal(f.flow.state().turn.phase,'needs_clarification');
  assert.equal(f.flow.state().current,null);f.setKey('p2');await f.flow.tick();assert.equal(f.calls.length,1);
  await assert.rejects(f.flow.refresh(),/先说明/);
  await f.send('查询进度');assert.equal(f.intentInputs[1].pendingChange.text,'换一个');
  assert.equal(f.flow.state().goal,'查询进度');assert.equal(f.flow.state().turn.phase,'resolved');
 }finally{f.close();}
});
test('pending ordinary answers continue clarification; an explicit new goal supersedes the old question',async()=>{
 for(const replacement of [false,true]){
  const f=fixture({firstQuestion:true,interpret:async()=>replacement?plan('replace_goal','查询进度'):plan('follow_up')});try{
   await f.start();assert.ok(f.c.state().userState.pending);
   await f.send(replacement?'不是这个，改为查询进度':'查询');
   assert.equal(f.c.state().userState.pending,null);
   assert.equal(f.flow.state().goal,replacement?'查询进度':'申请新的计算资源');
   assert.equal(f.c.state().userState.facts.length,replacement?0:1);
  }finally{f.close();}
 }
});
test('Stop aborts interpretation and ignores a late replacement without further guidance',async()=>{
 let resolve,signal;const f=fixture({interpret:async(_v,s)=>{signal=s;return new Promise(r=>resolve=r);}});try{
  await f.start();const old=f.flow.state(),work=f.send('改成查询进度');
  while(!resolve)await new Promise(r=>setImmediate(r));
  f.flow.stop();assert.equal(signal.aborted,true);await work;
  resolve(plan('replace_goal','查询进度'));await new Promise(r=>setImmediate(r));
  assert.equal(f.flow.state().goal,old.goal);assert.equal(f.flow.state().id,old.id);assert.equal(f.flow.state().stopped,true);assert.equal(f.calls.length,1);
 }finally{f.close();}
});
test('stale task/question submissions never invoke the interpreter',async()=>{
 const f=fixture({firstQuestion:true});try{
  await f.start();await assert.rejects(f.send('查询',{taskId:'old'}),/任务已变化/);
  await assert.rejects(f.send('查询',{revision:-1}),/任务已变化/);
  await assert.rejects(f.send('查询',{questionId:'old'}),/问题已变化/);
  assert.equal(f.intentInputs.length,0);
 }finally{f.close();}
});
test('schema/provider failures keep the goal and block implicit fallback; Stop permits explicit recovery',async()=>{
 for(const interpret of [async()=>plan('replace_goal','invented'),async()=>{throw Error('provider raw sensitive detail');}]){
  const f=fixture({interpret});try{
   await f.start();await assert.rejects(f.send('改成查询进度'),e=>!e.message.includes('sensitive'));
   assert.equal(f.flow.state().goal,'申请新的计算资源');assert.equal(f.flow.state().turn.phase,'error');
   assert.equal(f.flow.state().current,null);f.setKey('p2');await f.flow.tick();assert.equal(f.calls.length,1);
   f.flow.stop();await f.flow.refresh();assert.equal(f.calls.length,2);
  }finally{f.close();}
 }
});
test('timeout releases busy state even when an interpreter does not honor its abort signal',async()=>{
 const f=fixture({interpret:async()=>new Promise(()=>{}),intentTimeoutMs:15});try{
  await f.start();await assert.rejects(f.send('改成查询进度'),/超时/);
  assert.equal(f.flow.state().busy,false);assert.equal(f.flow.state().turn.phase,'error');assert.equal(f.flow.state().goal,'申请新的计算资源');
 }finally{f.close();}
});
test('stop utterance preserves the task and calls no model; semantic Stop also avoids guidance',async()=>{
 const f=fixture({interpret:async()=>plan('stop')});try{
  await f.start();await f.send('停止');assert.equal(f.intentInputs.length,0);assert.equal(f.flow.state().stopped,true);
  await f.flow.refresh();await f.send('先别再提醒我了');assert.equal(f.calls.length,2);assert.equal(f.flow.state().stopped,true);
 }finally{f.close();}
});

test('task message bridge authenticates and stops speech before interpreting',async()=>{
 const f=fixture({interpret:async()=>plan('replace_goal','查询进度')});let speechStops=0;
 const bridge=await startServer({controller:f.c,taskFlow:f.flow,speech:{stop(){speechStops++;},close(){}},root:'.'});
 const post=(body,token=bridge.token)=>fetch(bridge.origin+'/api/task/message',{method:'POST',headers:{'X-Sage-Token':token,'Content-Type':'application/json'},body:JSON.stringify(body)});
 try{
  await f.start();const s=f.flow.state(),body={taskId:s.id,revision:s.revision,text:'改成查询进度'};
  assert.equal((await post(body,'wrong')).status,401);assert.equal(f.intentInputs.length,0);assert.equal(speechStops,0);
  const response=await post(body);assert.equal(response.status,200);assert.equal((await response.json()).goal,'查询进度');assert.equal(speechStops,1);
 }finally{await bridge.close();f.close();}
});

test('answer-only policy removes task targets and preserves an unanswered clarification',async()=>{
 const selected=event(),raw={status:'ready',summary:'This is an explanation',mode:'steps',sourceIds:['p0'],nextStep:{instruction:'Open records',preconditions:[],expectedObservation:'Records visible',sourceIds:['p0'],targetId:'p0',materials:[]},clarification:null,missing:[]};
 const validated=validateGuidance(raw,{selection:selected,decision:{mode:'steps',revision:0},taskTurn:'answer_only'});
 assert.equal(validated.nextStep,null);assert.equal(validated.summary,'This is an explanation');
 const f=fixture({firstQuestion:true,interpret:async()=>plan('answer_only')});try{
  await f.start();const q=f.c.state().userState.pending;
  await f.send('申请这个选项是什么意思？');
  assert.equal(f.c.state().userState.pending.id,q.id);assert.deepEqual(f.c.state().userState.facts,[]);assert.equal(f.flow.state().current,null);
  assert.equal(f.flow.state().goal,'申请新的计算资源');assert.equal(f.calls.length,2);
 }finally{f.close();}
});
test('a held change rejects the old question choice until the new request is resolved',async()=>{
 const f=fixture({firstQuestion:true,interpret:async()=>plan('clarify',null,'新的目标是什么？')});try{
  await f.start();const q=f.c.state().userState.pending;
  await f.send('换一个');
  await assert.rejects(f.flow.clarify({id:q.id,option:0}),e=>e.code==='TASK_INTENT_PENDING');
  assert.equal(f.calls.length,1);assert.deepEqual(f.c.state().userState.facts,[]);
 }finally{f.close();}
});


test('local routes avoid classification for explanation, exact choice, deferral and completion reports',async()=>{
 const f=fixture({localRouting:true});try{
  await f.start();await f.send('申请用途是什么意思？');
  assert.equal(f.intentInputs.length,0);assert.equal(f.calls.length,2);assert.equal(f.flow.state().current,null);
  await f.flow.refresh();const before=f.flow.state();await f.send('完成了');
  assert.equal(f.calls.length,4);assert.equal(f.intentInputs.length,0);assert.notEqual(f.flow.state().current.id,before.current.id);
  assert.equal(f.flow.state().completed[0].origin,'user-confirmed');assert.equal(f.flow.state().goal,before.goal);
  assert.equal(f.flow.state().turn.route,'completion_report');
 }finally{f.close();}
 for(const answer of ['查询','不知道']){
  const g=fixture({localRouting:true,firstQuestion:true});try{
   await g.start();await g.send(answer);assert.equal(g.intentInputs.length,0);
   assert.equal(g.calls.length,answer==='查询'?2:1);assert.equal(g.c.state().userState.facts.length,answer==='查询'?1:0);
  }finally{g.close();}
 }
});
test('literal fact correction/deletion preserve unrelated facts and never restore removed text through dialogue',async()=>{
 const f=fixture({localRouting:true});try{
  await f.start();let user=f.c.state().userState;
  f.c.progress({action:'update',revision:user.revision,facts:['用途是教学','日期是周三'],topics:[]});
  await f.send('把“用途是教学”改为“用途是科研”');
  assert.deepEqual(f.c.state().userState.facts.map(x=>x.text),['用途是科研','日期是周三']);
  assert.equal(f.flow.state().goal,'申请新的计算资源');assert.deepEqual(f.calls.at(-1).history,[]);
  await f.send('删除“日期是周三”');
  assert.deepEqual(f.c.state().userState.facts.map(x=>x.text),['用途是科研']);
  assert.ok(!JSON.stringify(f.calls.at(-1)).includes('周三'));assert.equal(f.intentInputs.length,0);
  assert.deepEqual(f.flow.state().completed,[]);
 }finally{f.close();}
});
test('refresh reuse re-observes evidence and expires on changed content, facts, Stop or elapsed time',async()=>{
 let clock=1000;const f=fixture({localRouting:true,refreshReuseMs:30000,now:()=>clock});try{
  await f.start();const old=f.flow.state().current;
  await f.flow.refresh();assert.equal(f.calls.length,1);assert.notEqual(f.flow.state().current.id,old.id);
  await assert.rejects(f.flow.locate({stepId:old.id}),/变化/);
  f.setContent('Different observed route');await f.flow.refresh();assert.equal(f.calls.length,2);
  const u=f.c.state().userState;f.c.progress({action:'update',revision:u.revision,facts:['新事实'],topics:[]});
  await f.flow.refresh();assert.equal(f.calls.length,3);
  f.flow.stop();await f.flow.refresh();assert.equal(f.calls.length,4);
  clock+=31000;await f.flow.refresh();assert.equal(f.calls.length,5);
 }finally{f.close();}
});
test('complex language retains model fallback; explicit goal syntax uses the literal local path',async()=>{
 const f=fixture({localRouting:true,interpret:async()=>plan('answer_only')});try{
  await f.start();await f.send('如果换成另外一类资源会怎样？');assert.equal(f.intentInputs.length,1);
  await f.send('把目标改为查询进度');assert.equal(f.intentInputs.length,1);assert.equal(f.flow.state().goal,'查询进度');
 }finally{f.close();}
});
test('fact schema rejects unknown identities, paraphrased replacements and mixed goal edits',()=>{
 const facts=[{id:'f1',text:'用途是教学'}],raw={action:'edit_fact',goalQuote:null,question:null,factId:'f1',factQuote:'用途是科研'};
 assert.equal(validateTaskIntent(raw,'把用途是教学改为用途是科研',facts).factId,'f1');
 for(const v of [{...raw,factId:'unknown'},{...raw,factQuote:'invented'},{...raw,goalQuote:'科研'}])
  assert.throws(()=>validateTaskIntent(v,'用途是科研',facts),/未通过/);
});
test('uncooperative guidance times out and late replies cannot mutate a newer task',async()=>{
 let finish;const c=createController({requestTimeoutMs:15,cooldownMs:0,guide:()=>new Promise(r=>finish=r)});
 try{
  c.attention(event());await assert.rejects(c.ask(),e=>e.code==='ABORTED');assert.equal(c.state().phase,'error');
  c.goal('New goal');finish({text:'late old reply'});await new Promise(r=>setImmediate(r));
  assert.equal(c.state().goal,'New goal');assert.equal(c.state().reply,'');
 }finally{c.close();}
});

test('natural completion variants preserve pending answers, negation and hypotheticals',()=>{
 for(const text of ['这一步已经完成，请继续','我已经完成了这一项','这一项填好了','I have finished this step, please continue']){
  assert.equal(localTaskIntent({text}).acknowledge,true,text);
  assert.notEqual(localTaskIntent({text,pendingQuestion:{question:'是否需要帮助',options:[]}})?.acknowledge,true,text);
  assert.equal(localTaskIntent({text,pendingChange:{text:'更换目标'}}),null,text);
 }
 for(const text of ['这一步还没有完成，请继续','如果完成了这一项呢？','我没有完成','“我完成了”是什么意思？','不要把这一步标成完成'])
  assert.notEqual(localTaskIntent({text})?.acknowledge,true,text);
});

test('default guidance waits beyond the former deadline while cancellation still discards late output',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 let finish,signal,settled=false;
 const c=createController({cooldownMs:0,guide:(a,q,s)=>{signal=s;return new Promise(r=>finish=r);}});
 try{
  c.attention(event());const work=c.ask().then(result=>{settled=true;return result;});
  await new Promise(r=>setImmediate(r));t.mock.timers.tick(60000);
  await new Promise(r=>setImmediate(r));assert.equal(settled,false);assert.equal(signal.aborted,false);
  c.goal('New goal');await work;finish({text:'late old reply'});
  await new Promise(r=>setImmediate(r));assert.equal(c.state().reply,'');assert.equal(signal.aborted,true);
 }finally{c.close();}
});
test('default intent waits beyond the former deadline while Stop releases the task',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 let signal,finish,settled=false;
 const f=fixture({interpret:(input,s)=>{signal=s;return new Promise(r=>finish=r);}});
 try{
  await f.start();const work=f.send('换个目标').then(result=>{settled=true;return result;});
  await new Promise(r=>setImmediate(r));t.mock.timers.tick(60000);
  await new Promise(r=>setImmediate(r));assert.equal(settled,false);assert.equal(signal.aborted,false);
  await f.flow.stop();await work;finish(plan('replace_goal','Late goal'));
  await new Promise(r=>setImmediate(r));assert.equal(f.flow.state().goal,'申请新的计算资源');
  assert.equal(f.flow.state().busy,false);assert.equal(signal.aborted,true);
 }finally{f.close();}
});
