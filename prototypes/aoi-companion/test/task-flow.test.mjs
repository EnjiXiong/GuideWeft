import {QUESTION_MAX} from '../lib/input-limits.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createTaskFlow,parseGuide} from '../lib/task-flow.mjs';
import {createController} from '../lib/controller.mjs';
import {validateGuidance} from '../lib/guidance.mjs';
import {InputError} from '../lib/attention.mjs';
const page={version:1,source:'manual',timestamp:Date.now(),confidence:1,dwellMs:0,page:{id:'page',title:'Synthetic portal',evidence:[{label:'Request purpose',kind:'form-field',text:'Describe your goal'}]},region:{id:'overview',label:'Overview',excerpt:'Request purpose'}};
const guide={title:'Invented guide v1',text:'# Materials\n\nPrepare a fictional project summary.'};
function fixture({reply,opening,pageControl,interpret,guidanceFor}={}){
 let count=0,key='page-one',openings=0;
 const c=createController({cooldownMs:0,automatic:false,guide:async(a,q,signal,context)=>{
  count++;await reply?.(signal);
  const custom=guidanceFor?.({count,attention:a,question:q,context});
  if(custom)return {text:custom.summary,guidance:{...custom,pageId:'page',userStateRevision:context.decision.revision}};
  return {text:'Fill purpose',guidance:{status:'ready',summary:'Fill purpose',nextStep:{instruction:'Fill purpose',targetId:'p0',...(pageControl?{pageControl}:{}),materials:[],preconditions:[],expectedObservation:'Purpose entered',sourceIds:['p0']},missing:[],references:[{id:'p0',kind:'form-field',label:'Request purpose'}],pageId:'page',userStateRevision:context.decision.revision}};
 }});
 const browser={state:()=>({connected:true}),open:async(v,signal)=>{openings++;await opening?.(signal);},
  overview:async()=>c.attention({...page,timestamp:Date.now()}),taskPage:async()=>({key}),
  taskCue:async()=>({shown:true}),clearTaskCue:async()=>{},openTaskTarget:async()=>{}};
 const flow=createTaskFlow({controller:c,browser,interpret,intervalMs:0,refreshReuseMs:0});
 return {flow,c,browser,setKey:v=>key=v,calls:()=>count,openings:()=>openings,close(){flow.close();c.close();}};
}
test('guide locators retain supplied headings and reject oversized/untitled input',()=>{
 const g=parseGuide(guide);assert.equal(g.evidence[0].id,'d0');assert.match(g.evidence[0].label,/Materials/);
 assert.throws(()=>parseGuide({text:'some rule'}),/标题/);
 assert.throws(()=>parseGuide({title:'x',text:'x'.repeat(3001)}),/3000/);
 assert.equal(parseGuide().evidence.length,0);
});
test('task opens a page, starts guidance without dwell, and attributes completion to user',async()=>{
 const f=fixture();try{
  await f.flow.start({goal:'Prepare a request',url:'https://example.org',guide});
  assert.equal(f.calls(),1);assert.equal(f.c.state().automatic,false);
  const step=f.flow.state().current;assert.equal(step.origin,'suggested');
  await f.flow.progress({stepId:step.id,status:'completed'});
  assert.equal(f.flow.state().completed[0].origin,'user-confirmed');assert.equal(f.calls(),2);
  await assert.rejects(f.flow.locate({stepId:step.id}),/变化/);
 }finally{f.close();}
});
test('a page transition waits while typing, then refreshes exactly once',async()=>{
 const f=fixture();try{
  await f.flow.start({goal:'Prepare',url:'https://example.org'});
  f.c.compose(true);f.setKey('page-two');await f.flow.tick();assert.equal(f.calls(),1);
  f.c.compose(false);await f.flow.tick();assert.equal(f.calls(),2);
  await f.flow.tick();assert.equal(f.calls(),2);
 }finally{f.close();}
});
test('Stop during opening prevents late guidance and cancels the navigation signal',async()=>{
 let release,signal;
 const f=fixture({opening:s=>{signal=s;return new Promise(r=>release=r);}});
 try{
  const work=f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  await new Promise(r=>setImmediate(r));f.flow.stop();assert.equal(signal.aborted,true);release();await work;
  assert.equal(f.calls(),0);assert.equal(f.flow.state().busy,false);
 }finally{f.close();}
});
test('Stop during model output discards the late task card; reset erases guide and completion data',async()=>{
 let release;
 const f=fixture({reply:()=>new Promise(r=>release=r)});
 try{
  const work=f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  while(!release)await new Promise(r=>setImmediate(r));
  f.flow.stop();release();await work;assert.equal(f.flow.state().current,null);
  f.flow.reset();assert.equal(f.flow.context().evidence.length,0);assert.equal(f.flow.state().guideText,'');
 }finally{f.close();}
});
test('guide sources can support materials but cannot become executable page targets',()=>{
 const selection={page:{id:'page',evidence:[{id:'p0',label:'Purpose',text:'Purpose',kind:'form-field'}]},region:{id:'region',label:'Overview',excerpt:'Purpose'}};
 const extraEvidence=parseGuide(guide).evidence,decision={mode:'steps',revision:1};
 const raw={status:'ready',summary:'Prepare the summary',mode:'steps',sourceIds:['d0'],nextStep:{instruction:'Prepare summary',expectedObservation:'Ready for review',preconditions:[],sourceIds:['p0','d0'],targetId:'p0',materials:[{label:'Project summary',sourceIds:['d0']}]},missing:[],clarification:null};
 assert.equal(validateGuidance(raw,{selection,decision,extraEvidence}).nextStep.materials.length,1);
 raw.nextStep.targetId='d0';assert.throws(()=>validateGuidance(raw,{selection,decision,extraEvidence}),/检查/);
 raw.nextStep.targetId='p999';assert.throws(()=>validateGuidance(raw,{selection,decision,extraEvidence}),/检查/);
});

test('pausing a task retains user facts and the supplied guide for resumption',async()=>{
 const f=fixture();try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  const u=f.c.state().userState;
  f.c.progress({action:'update',revision:u.revision,facts:['Project type is course work'],topics:[]});
  f.c.pause(true);assert.equal(f.c.state().userState.facts[0].text,'Project type is course work');
  assert.equal(f.flow.context().evidence.length,1);
  f.c.pause(false);await f.flow.refresh();assert.ok(f.flow.state().current);
 }finally{f.close();}
});

test('a cited guide requirement survives an omitted material field, but expires without current support',async()=>{
 let calls=0;
 const c=createController({cooldownMs:0,automatic:false,guide:async(a,q,signal,context)=>{
  calls++;
  return {text:'Continue',guidance:{status:'ready',summary:'Continue',nextStep:{
   instruction:'Fill purpose',targetId:'p0',materials:calls===1?[{label:'Project summary',sourceIds:['d0']}]:[],
   preconditions:[],expectedObservation:'Ready',sourceIds:['p0']},missing:[],
   references:[{id:'p0',kind:'form-field',label:'Request purpose'},...(calls<3?[{id:'d0',kind:'guide-excerpt',label:'Guide'}]:[])],
   pageId:'page',userStateRevision:context.decision.revision}};
 }});
 const browser={state:()=>({connected:true}),open:async()=>{},overview:async()=>c.attention({...page,timestamp:Date.now()}),
  taskPage:async()=>({key:'page'}),taskCue:async()=>({shown:true}),clearTaskCue:async()=>{}};
 const flow=createTaskFlow({controller:c,browser,intervalMs:0,refreshReuseMs:0});
 try{
  await flow.start({goal:'Prepare',url:'https://example.org',guide});
  await flow.refresh();assert.equal(flow.state().current.materials[0].label,'Project summary');
  await flow.refresh();assert.equal(flow.state().materials.length,0);
 }finally{flow.close();c.close();}
});

test('HUD receives explicit stopped state until a fresh guidance request',async()=>{
 const f=fixture();try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  const before=f.flow.state();assert.equal(before.stopped,false);
  f.flow.stop();const stopped=f.flow.state();
  assert.equal(stopped.stopped,true);assert.equal(stopped.active,true);
  assert.equal(stopped.current.id,before.current.id);
  await f.flow.refresh();assert.equal(f.flow.state().stopped,false);
  assert.notEqual(f.flow.state().current.id,before.current.id);
 }finally{f.close();}
});

test('explicit review uses fresh page state with no additional model call or completion claim',async()=>{
 const f=fixture();let cues=0;
 f.browser.reviewPage=async()=>({key:'page-one',geometry:'one',scopeId:'form',scope:'form',items:[{id:'name',label:'联系人',problem:'required_empty',signature:'empty',target:{reviewNode:'name'},group:'g'}],unknown:0,focused:false,visible:true});
 f.browser.reviewCue=async()=>{cues++;return {shown:true};};
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org'});f.c.compose(true);
  let task=f.flow.state();await f.flow.message({taskId:task.id,revision:task.revision,text:'帮我检查一下',questionId:null});
  task=f.flow.state();assert.equal(f.calls(),1);assert.equal(task.completed.length,0);assert.equal(task.turn.route,'local_review');
  assert.equal(task.review.notice.items[0].level,'problem');assert.equal(cues,1);
  await f.flow.reviewDismiss({id:task.review.notice.id});assert.equal(f.flow.state().review.notice,null);
  assert.equal(f.flow.state().completed.length,0);
 }finally{f.close();}
});

test('Stop and task changes discard an in-flight review result',async()=>{
 const f=fixture();let resolve;
 f.browser.reviewPage=()=>new Promise(r=>resolve=r);
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org'});const pending=f.flow.review();
  await new Promise(r=>setImmediate(r));f.flow.stop();
  resolve({key:'page-one',scope:'form',items:[],unknown:0});await pending;
  assert.equal(f.flow.state().review,null);assert.equal(f.calls(),1);
 }finally{f.close();}
});

test('guidance hold suppresses old actions and local cues until recovery, and reset clears it',async()=>{
 const f=fixture({reply:()=>{throw new Error('synthetic provider unavailable');}});
 f.browser.reviewPage=async()=>({key:'page-one',geometry:'one',scopeId:'form',scope:'form',items:[{id:'name',label:'联系人',problem:'required_empty',signature:'empty',target:{reviewNode:'name'},group:'g'}],unknown:0,focused:true,visible:true});
 f.browser.reviewCue=async()=>({shown:true});
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org'});
  const failed=f.flow.state();assert.ok(failed.active&&failed.error);assert.equal(failed.current,null);
  const reviewed=await f.flow.message({taskId:failed.id,revision:failed.revision,questionId:null,text:'帮我检查一下'});
  assert.deepEqual(reviewed.continuationHold,{code:'GUIDANCE_UNAVAILABLE'});assert.equal(reviewed.review,null);assert.equal(reviewed.current,null);
  assert.equal(f.calls(),1);assert.equal(reviewed.completed.length,0);
  f.flow.reset();assert.equal(f.flow.state().error,'');assert.equal(f.flow.state().review,null);
 }finally{f.close();}
});

test('on-demand heatmap uses form regions without model calls or task completion, and Stop cancels a pending read',async()=>{
 const f=fixture();let renders=0,release;
 const snap={key:'page-one',scopeId:'form',scope:'form',items:[{id:'a',label:'Purpose',empty:false,signature:'a',
   attentionRegion:{id:'a',label:'Purpose',contentKey:'v1',rect:{x:0,y:0,right:500,bottom:200},exposed:true,visibleFraction:1}}],observedAt:Date.now()};
 f.browser.reviewPage=async()=>snap;
 f.browser.reviewHeatmap=async(regions,current)=>{assert.ok(current());assert.equal(regions[0].status,'unknown');renders++;return {shown:true};};
 try{
  await f.flow.start({goal:'Prepare a request',url:'https://example.org'});const calls=f.calls();
  assert.equal((await f.flow.heatmap()).shown,true);assert.equal(renders,1);assert.equal(f.calls(),calls);assert.equal(f.flow.state().completed.length,0);
  f.browser.reviewPage=()=>new Promise(r=>{release=r;});
  const pending=f.flow.heatmap();while(!release)await new Promise(r=>setImmediate(r));f.flow.stop();release(snap);
  await assert.rejects(pending,/改变/);assert.equal(renders,1);
 }finally{f.close();}
});

function shortcutValue(flow,action='next') {
 const task=flow.state();return {action,taskId:task.id,revision:task.revision,stepId:task.current?.id??null,stopped:task.stopped};
}
test('task shortcuts bind identity, attribute one confirmation and never open or submit a target',async()=>{
 const f=fixture();let opens=0,stops=0;f.browser.openTaskTarget=async()=>{opens++;};
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org'});
  const request=shortcutValue(f.flow);
  await f.flow.shortcut(request,()=>{stops++;});
  assert.equal(f.flow.state().completed.length,1);assert.equal(f.flow.state().completed[0].origin,'user-confirmed');
  assert.equal(stops,1);assert.equal(opens,0);
  await assert.rejects(f.flow.shortcut(request,()=>{stops++;}),e=>e.code==='STALE_TASK');
  assert.equal(stops,1);assert.equal(f.flow.state().completed.length,1);
  const before=f.calls();await f.flow.shortcut(shortcutValue(f.flow,'refresh'));
  assert.equal(f.flow.state().completed.length,1);assert.equal(f.calls(),before+1);
 }finally{f.close();}
});
test('a queued shortcut cannot resume a task after Stop or after its revision changes',async()=>{
 const f=fixture();let stops=0;
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org'});
  const request=shortcutValue(f.flow,'refresh');f.flow.stop();
  await assert.rejects(f.flow.shortcut(request,()=>{stops++;}),e=>e.code==='STALE_TASK');
  assert.equal(stops,0);assert.equal(f.flow.state().stopped,true);
  await f.flow.shortcut(shortcutValue(f.flow,'refresh'));
  assert.equal(f.flow.state().stopped,false);
  await assert.rejects(f.flow.shortcut({...shortcutValue(f.flow),taskId:'old-task'}),e=>e.code==='STALE_TASK');
  await assert.rejects(f.flow.shortcut({...shortcutValue(f.flow),action:'submit'}),/无效/);
 }finally{f.close();}
});
test('a review notice blocks completion shortcuts without stopping speech or changing progress',async()=>{
 const f=fixture();let stopped=0;
 f.browser.reviewPage=async()=>({key:'page-one',geometry:'one',scopeId:'form',scope:'form',items:[{id:'name',label:'联系人',problem:'required_empty',signature:'empty',target:{reviewNode:'name'},group:'g'}],unknown:0,focused:true,visible:true});
 f.browser.reviewCue=async()=>({shown:true});
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org'});await f.flow.review();
  await assert.rejects(f.flow.shortcut(shortcutValue(f.flow),()=>{stopped++;}),e=>e.code==='TASK_HELD');
  assert.equal(stopped,0);assert.equal(f.flow.state().completed.length,0);
  assert.ok(f.flow.state().review.notice);
  f.c.pause(true);
  await assert.rejects(f.flow.shortcut(shortcutValue(f.flow,'refresh')),e=>e.code==='PAUSED');
 }finally{f.close();}
});
test('shortcut dispatch rejects pending clarification, execution and speech work before side effects',async()=>{
 let pending=null, speech={}, stopped=0;
 const f=fixture();
 const flow=createTaskFlow({controller:f.c,browser:f.browser,intervalMs:0,executor:{state:()=>({pending})},speechState:()=>speech});
 try{
  await flow.start({goal:'Prepare',url:'https://example.org'});
  for(const state of [{busy:true},{recording:{id:'r'}}]){
   speech=state;await assert.rejects(flow.shortcut(shortcutValue(flow),()=>{stopped++;}),e=>e.code==='TASK_HELD');
  }
  speech={};pending={id:'approval'};
  await assert.rejects(flow.shortcut(shortcutValue(flow),()=>{stopped++;}),e=>e.code==='TASK_HELD');
  pending=null;
  const c=f.c.state.bind(f.c);f.c.state=()=>({...c(),userState:{...c().userState,pending:{id:'question'}}});
  await assert.rejects(flow.shortcut(shortcutValue(flow),()=>{stopped++;}),e=>e.code==='TASK_HELD');
  assert.equal(stopped,0);assert.equal(flow.state().completed.length,0);
 }finally{flow.close();f.close();}
});


test('user expansion triggers one fresh guide-backed menu observation without recording completion',async()=>{
 const f=fixture({pageControl:{label:'Services',expanded:false}});
 let opened=false;
 const observations=[];
 f.browser.overview=async options=>{
  observations.push(options.exploreMenus);
  f.c.attention({...page,timestamp:Date.now()});
 };
 f.browser.taskPage=async step=>({key:'home',targetCurrent:!opened,disclosureOpened:!!step && opened});
 try{
  await f.flow.start({goal:'Look up the entry',url:'https://example.org',guide});
  opened=true; f.c.compose(true);
  await f.flow.tick(); assert.equal(f.calls(),1);
  opened=false; f.c.compose(false);
  await f.flow.tick(); await f.flow.tick();
  assert.deepEqual(observations,[true,true]);
  assert.equal(f.calls(),2);assert.equal(f.flow.state().completed.length,0);
 }finally{f.close();}
});

test('natural completion keeps the original goal and obtains a new step without another confirmation',async()=>{
 const f=fixture();
 try{
  await f.flow.start({goal:'Prepare the whole request',url:'https://example.org',guide});
  for(const text of ['我完成了','我填好了','我已经上传好了','done']){
   const before=f.flow.state();
   await f.flow.message({text,taskId:before.id,revision:before.revision,questionId:null});
   const after=f.flow.state();
   assert.equal(after.goal,'Prepare the whole request');
   assert.equal(after.completed.at(-1).id,before.current.id);
   assert.equal(after.completed.at(-1).origin,'user-confirmed');
   assert.notEqual(after.current.id,before.current.id);
   await assert.rejects(f.flow.message({text,taskId:before.id,revision:before.revision,questionId:null}),e=>e.code==='STALE_TASK');
  }
  assert.equal(f.calls(),5);
 }finally{f.close();}
});

test('a completion report cannot clear an observed empty or invalid current field',async()=>{
 let context;
 const control={label:'Request purpose',section:'Request',widget:'text',naming:'visible'};
 const f=fixture({pageControl:control,reply:()=>{context=f.flow.context();}});
 let fieldState={empty:true,invalid:false,required:true};
 f.browser.overview=async()=>f.c.attention({...page,timestamp:Date.now(),page:{...page.page,evidence:[
  {...page.page.evidence[0],ui:{...control,enabled:true,readOnly:false,options:[],fieldState}}]}});
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  for(const expected of ['empty','invalid','present']){
   const before=f.flow.state();
   await f.flow.message({text:'我完成了',taskId:before.id,revision:before.revision,questionId:null});
   assert.equal(context.taskProgress.completionReport.observation,expected);
   assert.equal(context.taskProgress.current.id,before.current.id);
   assert.equal(f.flow.state().completed.length,expected==='present'?1:0);
   fieldState=expected==='empty'?{empty:false,invalid:true,required:true}:{empty:false,invalid:false,required:true};
  }
 }finally{f.close();}
});

test('menu exploration respects explicit no-click instructions while permitting a stop-before-submit goal',async()=>{
 for(const [goal,allowed] of [['只定位，不要点击任何栏目',false],['Prepare a draft. Do not click any menu.',false],['准备草稿，不要点击提交',true],['准备草稿。任何Submit/提交按钮都不要点击，包括服务确认单的Submit。',true],['Do not click Submit. Prepare the draft.',true],['不得提交也不要打开任何菜单',false]]){
  const f=fixture();let options;
  f.browser.overview=async v=>{options=v;f.c.attention({...page,timestamp:Date.now()});};
  try{
   await f.flow.start({goal,url:'https://example.org',guide});
   assert.equal(options.exploreMenus,allowed);
   assert.ok(options.signal instanceof AbortSignal);
  }finally{f.close();}
 }
});

test('Stop aborts the completion observation without recording progress or reviving a cue',async()=>{
 const f=fixture();let resolve,signal;
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  const before=f.flow.state();
  f.browser.overview=opts=>{signal=opts.signal;return new Promise(r=>resolve=r);};
  const work=f.flow.message({text:'我完成了',taskId:before.id,revision:before.revision,questionId:null});
  while(!resolve)await new Promise(r=>setImmediate(r));
  f.flow.stop();assert.equal(signal.aborted,true);resolve();await work;
  assert.equal(f.flow.state().completed.length,0);
  assert.equal(f.flow.state().stopped,true);
  assert.equal(f.calls(),1);
 }finally{f.close();}
});

test('guidance opens a selected disclosure then observes again without confirming task completion',async()=>{
 const f=fixture({pageControl:{label:'Service menu',section:'',widget:'button',naming:'visible',expanded:false}});
 let expansions=0;
 const modes=[];
 f.browser.overview=async options=>{modes.push(options.exploreMenus);f.c.attention({...page,timestamp:Date.now()});};
 f.browser.expandTaskTarget=async()=>{expansions++;return {expanded:true};};
 try{
  await f.flow.start({goal:'Prepare the request',url:'https://example.org',guide});
  assert.equal(expansions,1);
  assert.equal(f.calls(),2);
  assert.deepEqual(modes,[true,false]);
  assert.equal(f.flow.state().completed.length,0);
 }finally{f.close();}
});

test('Stop during page identity reading cannot append completion or call guidance',async()=>{
 const f=fixture();let release;
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  const before=f.flow.state();
  f.browser.taskPage=()=>new Promise(r=>release=r);
  const work=f.flow.message({text:'我完成了',taskId:before.id,revision:before.revision,questionId:null});
  while(!release)await new Promise(r=>setImmediate(r));
  f.flow.stop();release({key:'page-one'});await work;
  assert.equal(f.calls(),1);
  assert.equal(f.flow.state().completed.length,0);
  assert.equal(f.flow.state().stopped,true);
 }finally{f.close();}
});

test('an explanation request reads the current page without opening menus',async()=>{
 const f=fixture();let mode;
 f.browser.overview=async options=>{mode=options.exploreMenus;f.c.attention({...page,timestamp:Date.now()});};
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  const before=f.flow.state();
  await f.flow.message({text:'解释一下这个字段',taskId:before.id,revision:before.revision,questionId:null});
  assert.equal(mode,false);
  assert.equal(f.flow.state().completed.length,0);
 }finally{f.close();}
});

test('classified follow-up guidance receives the prior step without marking it completed',async()=>{
 let context;
 const f=fixture({interpret:async()=>({raw:JSON.stringify({action:'follow_up',goalQuote:null,question:null})}),
  reply:()=>{context=f.flow.context().taskProgress;}});
 try{
  await f.flow.start({goal:'Prepare the whole request',url:'https://example.org',guide});
  const before=f.flow.state();
  await f.flow.message({text:'请结合刚才那项再看看',taskId:before.id,revision:before.revision,questionId:null});
  assert.equal(context.current.id,before.current.id);
  assert.equal(context.completionReport,null);
  assert.equal(f.flow.state().completed.length,0);
  assert.equal(f.flow.state().goal,before.goal);
 }finally{f.close();}
});
test('completion survives a transient page-read failure and is rechecked once on refresh',async()=>{
 let context;
 const f=fixture({reply:()=>{context=f.flow.context().taskProgress;}});
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  const before=f.flow.state(),overview=f.browser.overview;
  f.browser.overview=async()=>{throw Error('temporary read failure');};
  await assert.rejects(f.flow.message({text:'我已经完成了这一项',taskId:before.id,revision:before.revision,questionId:null}));
  assert.equal(f.flow.state().current.id,before.current.id);
  assert.equal(f.flow.state().completed.length,0);
  f.browser.overview=overview;
  await f.flow.refresh();
  assert.equal(context.current.id,before.current.id);
  assert.equal(context.completionReport.step.id,before.current.id);
  assert.equal(context.userTurn,'completion_report');
  assert.equal(f.flow.state().completed.length,1);
  await f.flow.refresh();
  assert.equal(f.flow.state().completed.length,1);
  assert.equal(context.completionReport,null);
 }finally{f.close();}
});
test('a failed guidance call rolls back provisional completion before retry',async()=>{
 let failing=false,context;
 const f=fixture({reply:()=>{context=f.flow.context().taskProgress;if(failing)throw Error('temporary provider error');}});
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  const before=f.flow.state();failing=true;
  const held=await f.flow.message({text:'这一步已经完成，请继续',taskId:before.id,revision:before.revision,questionId:null});
  assert.deepEqual(held.continuationHold,{code:'GUIDANCE_UNAVAILABLE'});assert.equal(held.busy,false);
  assert.equal(f.flow.state().completed.length,0);
  assert.equal(f.flow.state().current,null);
  failing=false;await f.flow.refresh();
  assert.equal(context.completionReport.step.id,before.current.id);
  assert.equal(f.flow.state().completed.length,1);
 }finally{f.close();}
});
test('Stop discards a failed read and its pending completion before resuming',async()=>{
 const f=fixture();let reject;
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  const before=f.flow.state(),overview=f.browser.overview;
  f.browser.overview=()=>new Promise((resolve,fail)=>reject=fail);
  const pending=f.flow.message({text:'我完成了',taskId:before.id,revision:before.revision,questionId:null});
  while(!reject)await new Promise(r=>setImmediate(r));
  f.flow.stop();reject(Error('read cancelled'));await assert.rejects(pending);
  assert.equal(f.flow.state().current,null);
  assert.equal(f.flow.state().completed.length,0);
  f.browser.overview=overview;await f.flow.refresh();
  assert.equal(f.flow.state().completed.length,0);
 }finally{f.close();}
});
test('completion context identifies a new page without requiring an old control to remain',async()=>{
 let context;
 const f=fixture({reply:()=>{context=f.flow.context().taskProgress;}});
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  const before=f.flow.state();
  f.browser.overview=async()=>f.c.attention({...page,timestamp:Date.now(),page:{id:'other-page',title:'New form',evidence:[]}});
  await f.flow.message({text:'我完成了',taskId:before.id,revision:before.revision,questionId:null});
  assert.equal(context.completionReport.pageChanged,true);
  assert.equal(context.completionReport.targetPresent,false);
  assert.equal(context.completionReport.observation,'unknown');
  assert.equal(f.flow.state().completed[0].origin,'user-confirmed');
 }finally{f.close();}
});

test('embedded document loading retires the old cue and guides once after readiness',async()=>{
 const f=fixture();let ready=true,key='page-one';
 f.browser.taskPage=async()=>({key,ready});
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  key='same-shell-new-frame';ready=false;
  await f.flow.tick();await f.flow.tick();
  assert.equal(f.calls(),1);assert.equal(f.flow.state().current,null);
  ready=true;await f.flow.tick();assert.equal(f.calls(),2);
  await f.flow.tick();assert.equal(f.calls(),2);
 }finally{f.close();}
});
test('a page becoming busy during overview retries when ready, with no model call on partial evidence',async()=>{
 const f=fixture();let loading=false;
 const overview=f.browser.overview;
 f.browser.overview=async()=>{if(loading)throw new InputError('Loading','PAGE_LOADING',409);return overview();};
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  loading=true;f.setKey('frame-two');await f.flow.tick();
  assert.equal(f.calls(),1);assert.equal(f.flow.state().current,null);
  loading=false;await f.flow.tick();assert.equal(f.calls(),2);
  await f.flow.tick();assert.equal(f.calls(),2);
 }finally{f.close();}
});
test('Stop prevents a loading frame from resuming guidance when it becomes ready',async()=>{
 const f=fixture();let ready=true;
 f.browser.taskPage=async()=>({key:'frame',ready});
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  ready=false;await f.flow.tick();f.flow.stop();
  ready=true;await f.flow.tick();assert.equal(f.calls(),1);
 }finally{f.close();}
});

test('Stop while a page-change tick clears the cue prevents its late refresh',async()=>{
 for(const change of ['navigation','disclosure','loading']){
  const control={label:'Request purpose',section:'',widget:'button',expanded:false};
  const f=fixture({pageControl:control});let release,clearing;
  try{
   await f.flow.start({goal:'Prepare',url:'https://example.org',guide});
   f.browser.clearTaskCue=()=>clearing ||=new Promise(r=>release=r);
   f.browser.taskPage=async()=>change==='navigation'?{key:'page-two'}:
    change==='loading'?{key:'page-one',ready:false}:{key:'page-one',targetCurrent:false,disclosureOpened:true};
   const pending=f.flow.tick();
   while(!release)await new Promise(r=>setImmediate(r));
   const stopped=f.flow.stop();release();await pending;
   assert.equal(f.calls(),1,change);
   assert.equal(f.flow.state().stopped,true,change);
   assert.equal(f.flow.state().note,stopped.note,change);
  }finally{f.close();}
 }
});
test('a stale tick cannot refresh or overwrite a task started after Stop',async()=>{
 const f=fixture();let release;
 try{
  await f.flow.start({goal:'Old request',url:'https://example.org',guide});
  f.setKey('page-two');
  f.browser.clearTaskCue=()=>release?Promise.resolve():new Promise(r=>release=r);
  const oldTick=f.flow.tick();
  while(!release)await new Promise(r=>setImmediate(r));
  f.flow.stop();
  const next=await f.flow.start({goal:'New request',url:'https://example.org',guide});
  release();await oldTick;
  assert.equal(f.calls(),2);
  assert.equal(f.flow.state().current.id,next.current.id);
  assert.equal(f.flow.state().goal,'New request');
  assert.equal(f.flow.state().note,next.note);
 }finally{f.close();}
});
test('Stop while refresh clears its cue prevents subsequent page observation',async()=>{
 const f=fixture();let release,observations=0;
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  f.browser.clearTaskCue=()=>release?Promise.resolve():new Promise(r=>release=r);
  f.browser.overview=async()=>{observations++;};
  const pending=f.flow.refresh();
  while(!release)await new Promise(r=>setImmediate(r));
  f.flow.stop();release();await pending;
  assert.equal(observations,0);
  assert.equal(f.calls(),1);
  assert.equal(f.flow.state().stopped,true);
 }finally{f.close();}
});
function replanGuidance(reason,targetIds=['p0']){
 return {status:'insufficient_evidence',summary:'Current fields need another look',nextStep:null,
  missing:[],references:[],replan:{reason,targetIds}};
}
test('a guarded suggestion re-observes and guides the remaining field without changing the goal',async()=>{
 for(const reason of ['already_satisfied','unfinished_fields','incomplete_observation','insufficient_step_detail','unconfirmed_review','unresolved_facts','unsupported_action']){
  let observations=0;const questions=[],states=[],modes=[];
  const f=fixture({guidanceFor:({count,question,attention})=>{
   questions.push(question);states.push(attention.page.evidence[0].text);
   return count===1?replanGuidance(reason):null;
  }});
  f.browser.overview=async options=>{
   observations++;modes.push(options.exploreMenus);
   f.c.attention({...page,timestamp:Date.now(),page:{...page.page,
    evidence:[{...page.page.evidence[0],text:observations===1?'Earlier state':'Fresh state'}]}});
  };
  try{
   await f.flow.start({goal:'Prepare the whole request',url:'https://example.org',guide});
   assert.equal(f.calls(),2,reason);assert.equal(observations,2,reason);
   assert.deepEqual(states,['Earlier state','Fresh state']);
   assert.deepEqual(modes,[true,false]);
   assert.match(questions[1],/保留原目标/);
   assert.ok(f.flow.state().current);
   assert.equal(f.flow.state().goal,'Prepare the whole request');
   assert.equal(f.flow.state().completed.length,0);
  }finally{f.close();}
 }
});
test('replanning preserves the user follow-up and does not discard original task facts',async()=>{
 let enabled=false;const questions=[];
 const f=fixture({guidanceFor:({count,question})=>{
  questions.push(question);
  return enabled&&count===2?replanGuidance('unfinished_fields'):null;
 }});
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});enabled=true;
  await f.flow.refresh('The supplied reference is R-72.');
  assert.equal(f.calls(),3);
  assert.match(questions[2],/The supplied reference is R-72\./);
  assert.match(questions[2],/仍有必填或无效项/);
  assert.equal(f.flow.state().completed.length,0);
 }finally{f.close();}
});
test('an identical same-page replan stops at a visible gap instead of looping or completing',async()=>{
 const f=fixture({guidanceFor:()=>replanGuidance('unfinished_fields',['p1','p0'])});
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  assert.equal(f.calls(),2);
  assert.equal(f.flow.state().current,null);
  assert.equal(f.flow.state().completed.length,0);
  assert.equal(f.flow.state().busy,false);
  assert.equal(f.c.state().guidance.status,'insufficient_evidence');
 }finally{f.close();}
});
test('changed replan targets or fresh field state can proceed beyond repeated-state protection',async()=>{
 let observations=0;
 const f=fixture({guidanceFor:({count})=>{
  if(count<3)return replanGuidance('unfinished_fields',count===1?['p0']:['p1']);
  if(count===3)return replanGuidance('unfinished_fields',['p1']);
  return null;
 }});
 f.browser.overview=async()=>{
  observations++;
  f.c.attention({...page,timestamp:Date.now(),page:{...page.page,evidence:[{...page.page.evidence[0],
   ui:{widget:'text',section:'',naming:'visible',enabled:true,readOnly:false,options:[],
    fieldState:{empty:true,invalid:observations>=3,required:true}}}]}});
 };
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  assert.equal(f.calls(),4);
  assert.ok(f.flow.state().current);
  assert.equal(f.flow.state().completed.length,0);
 }finally{f.close();}
});
test('unchanged incomplete coverage retries from observed controls once then retains its gap',async()=>{
 const questions=[];
 const f=fixture({guidanceFor:({question})=>{questions.push(question);return replanGuidance('incomplete_observation',[]);}});
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  assert.equal(f.calls(),2);
  assert.match(questions[1],/已经观察到的控件/);
  assert.match(questions[1],/不要虚构目标/);
  assert.equal(f.flow.state().current,null);
  assert.equal(f.flow.state().completed.length,0);
 }finally{f.close();}
});
test('new coverage is fresh evidence even when the observed fields and replan targets are unchanged',async()=>{
 let observations=0;
 const f=fixture({guidanceFor:({count})=>count<3?replanGuidance('incomplete_observation',[]):null});
 f.browser.overview=async()=>{
  observations++;
  f.c.attention({...page,timestamp:Date.now(),page:{...page.page,
   coverage:{scope:'visible_declared_fields',complete:false,truncated:false,visibleControls:1,
    visibleFields:1,namedFields:1,unnamedFields:0,unsupportedFields:0,returnedFields:1,
    unsupportedFrames:0,unsupportedGroups:observations===1?2:1,observedRequiredEmpty:0,observedInvalid:0}}});
 };
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  assert.equal(f.calls(),3);
  assert.ok(f.flow.state().current);
  assert.equal(f.flow.state().completed.length,0);
 }finally{f.close();}
});
test('completion verifies the requested unchecked state instead of treating it as an empty field',async()=>{
 for(const fieldState of [
  {empty:true,checked:false,invalid:false,required:false},
  {empty:false,checked:true,invalid:false,required:false},
  {empty:true,checked:false,invalid:true,required:true}
 ]){
  let context;const control={label:'Request purpose',section:'Request',widget:'checkbox',naming:'visible',desiredChecked:false};
  const f=fixture({pageControl:control,reply:()=>{context=f.flow.context().taskProgress;}});
  f.browser.overview=async()=>f.c.attention({...page,timestamp:Date.now(),page:{...page.page,evidence:[
   {...page.page.evidence[0],ui:{...control,enabled:true,readOnly:false,options:[],fieldState}}]}});
  try{
   await f.flow.start({goal:'Prepare without opting in',url:'https://example.org',guide});
   const before=f.flow.state();
   await f.flow.message({text:'我完成了',taskId:before.id,revision:before.revision,questionId:null});
   const satisfied=!fieldState.checked&&!fieldState.invalid;
   assert.equal(context.completionReport.observation,satisfied?'present':'invalid');
   assert.equal(f.flow.state().completed.length,satisfied?1:0);
  }finally{f.close();}
 }
});

test('replanning a maximum-length user request retains its full text without exceeding the question boundary',async()=>{
 const request='R'.repeat(QUESTION_MAX);let supplied;
 const f=fixture({guidanceFor:({count,question})=>{
  if(count===2)return replanGuidance('unfinished_fields');
  if(count===3){supplied=f.flow.context().taskProgress.replan;assert.ok(question.length<=QUESTION_MAX);}
  return null;
 }});
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});
  await f.flow.refresh(request);
  assert.equal(f.calls(),3);
  assert.equal(supplied.request,request);
  assert.match(supplied.instruction,/保留原目标/);
  assert.equal(f.flow.context().taskProgress.replan,undefined);
 }finally{f.close();}
});

function clarificationFixture(){
 let calls=0,reads=0,readHook=null;const contexts=[],cues=[];
 const control={kind:'form-field',label:'Current purpose',text:'Current purpose',
  ui:{enabled:true,readOnly:false,naming:'visible',section:'Request',widget:'text',options:[],fieldState:{empty:true,invalid:false,required:true}}};
 const c=createController({automatic:false,cooldownMs:0,guide:async(a,q,signal,context)=>{
  calls++;contexts.push({a,context});
  const raw=calls===1
   ?{status:'clarification_needed',mode:context.decision.mode,summary:'核对现有申请，还是新建？',sourceIds:['p0'],nextStep:null,
     clarification:{question:'核对现有申请，还是新建？',neededFor:'确定当前办理对象',slot:'current-request',kind:'goal',options:[]},missing:[]}
   :{status:'ready',mode:context.decision.mode,summary:'填写当前用途。',sourceIds:['p0'],clarification:null,missing:[],
     nextStep:{instruction:'填写当前用途。',uiAction:'fill',valueText:'this request',targetId:'p0',sourceIds:['p0'],materials:[],preconditions:[],expectedObservation:'用途已填写'}};
  const g=validateGuidance(raw,{selection:a,decision:context.decision,formContext:{knownText:[context.goal]}});
  return {text:g.summary,guidance:g};
 }});
 const browser={state:()=>({connected:true}),open:async()=>{},overview:async()=>{
   reads++;await readHook?.();
   c.attention({...page,timestamp:Date.now(),page:{...page.page,evidence:[{...control,label:reads===1?'Previous purpose':'Current purpose'}]},
    region:{id:'overview-'+reads,label:'Overview',excerpt:reads===1?'Old content':'Current content'}});
  },taskPage:async()=>({key:'same-shell'}),clearTaskCue:async()=>{},
  taskCue:async(value)=>{cues.push(value);return{shown:true}}};
 const flow=createTaskFlow({controller:c,browser,intervalMs:0,refreshReuseMs:0});
 return{c,flow,cues,contexts,calls:()=>calls,reads:()=>reads,setReadHook:v=>readHook=v,close(){flow.close();c.close();}};
}
test('answering a task question rereads the same page and automatically cues its grounded next control',async()=>{
 const f=clarificationFixture();try{
  await f.flow.start({goal:'Prepare this request',url:'https://example.org',guide});
  const pending=f.c.state().userState.pending;
  await f.flow.clarify({id:pending.id,answer:'核对现有申请'});
  assert.equal(f.calls(),2);assert.equal(f.reads(),2);
  assert.equal(f.contexts[1].context.view,'live');
  assert.equal(f.contexts[1].a.page.evidence[0].label,'Current purpose');
  assert.equal(f.cues.length,1);assert.equal(f.cues[0].pageControl.label,'Current purpose');
  assert.match(f.flow.state().current.instruction,/Current purpose/);
  assert.equal(f.c.state().userState.pending,null);
  assert.equal(f.flow.state().guideTitle,guide.title);
 }finally{f.close();}
});
test('a failed fresh read retains the task answer for retry without repeating the question',async()=>{
 const f=clarificationFixture();try{
  await f.flow.start({goal:'Prepare this request',url:'https://example.org',guide});
  const pending=f.c.state().userState.pending;
  f.setReadHook(()=>{throw new Error('read failed')});
  await assert.rejects(f.flow.clarify({id:pending.id,answer:'核对现有申请'}));
  assert.equal(f.calls(),1);assert.equal(f.c.state().userState.pending,null);
  assert.ok(f.c.state().userState.facts.some(x=>x.text.includes('核对现有申请')));
  f.setReadHook(null);await f.flow.refresh();assert.equal(f.calls(),2);assert.equal(f.cues.length,1);
 }finally{f.close();}
});
test('Stop during the fresh read after a task answer prevents late guidance and cues',async()=>{
 const f=clarificationFixture();let release;
 try{
  await f.flow.start({goal:'Prepare this request',url:'https://example.org',guide});
  const pending=f.c.state().userState.pending;
  f.setReadHook(()=>new Promise(r=>release=r));
  const work=f.flow.clarify({id:pending.id,answer:'核对现有申请'});
  while(!release)await new Promise(r=>setImmediate(r));
  f.flow.stop();release();await work;
  assert.equal(f.calls(),1);assert.equal(f.cues.length,0);assert.equal(f.flow.state().stopped,true);
 }finally{f.close();}
});


test('a concrete final read followed by normal done reaches a bounded end without replaying the cue',async()=>{
 let contexts=[],reads=0,cues=0;
 const entry={label:'委托核对',kind:'heading',text:'委托核对 批次标记',ui:{enabled:true,naming:'visible',section:'',widget:'h2',options:[]}};
 const coverage={scope:'visible_declared_fields',complete:true,visibleControls:0,visibleFields:0,namedFields:0,
  unnamedFields:0,unsupportedFields:0,returnedFields:0,unsupportedFrames:0,unsupportedGroups:0,truncated:false,observedRequiredEmpty:0,observedInvalid:0};
 let flow;
 const c=createController({automatic:false,cooldownMs:0,guide:async(a,q,signal,context)=>{
  contexts.push(flow.context().taskProgress);
  const response={status:'ready',mode:context.decision.mode,summary:'本次准备先到这里，尚未提交。',sourceIds:['p0'],clarification:null,missing:[],
   ...(contexts.length===1?{nextStep:{instruction:'核对批次标记。',expectedObservation:'批次标记符合原始资料',preconditions:[],sourceIds:['p0'],targetId:'p0',materials:[],uiAction:'read',
    reviewItems:[{sourceId:'p0',quote:'批次标记',expectedText:'A73'}],stopBeforeSubmit:true}}:{nextStep:null,preparationBoundary:true})};
  const g=validateGuidance(response,{selection:a,decision:context.decision,taskTurn:flow.context().taskProgress.userTurn,formContext:{knownText:[context.goal],taskProgress:flow.context().taskProgress}});
  return {text:g.summary,guidance:g};
 }});
 const browser={state:()=>({connected:true}),open:async()=>{},overview:async()=>{
  reads++;c.attention({...page,timestamp:Date.now(),page:{...page.page,evidence:[entry],coverage}});
 },taskPage:async()=>({key:'same-review-page'}),clearTaskCue:async()=>{},taskCue:async()=>{cues++;return {shown:true};}};
 flow=createTaskFlow({controller:c,browser,intervalMs:0,refreshReuseMs:0});
 try{
  await flow.start({goal:'核对批次 A73，停在提交前，不要提交。',url:'https://example.org'});
  const before=flow.state();assert.ok(before.current,JSON.stringify(c.state().guidance));assert.equal(before.current.uiAction,'read');assert.equal(before.current.stopBeforeSubmit,true);
  assert.match(before.current.instruction,/A73.*不要提交/);
  await flow.message({text:'我完成了',taskId:before.id,revision:before.revision,questionId:null});
  assert.equal(reads,2);assert.equal(contexts.length,2);assert.equal(cues,1);
  assert.equal(contexts[1].completionReport.observation,'unknown');
  assert.equal(contexts[1].completed[0].origin,'user-confirmed');
  assert.equal(contexts[1].completed[0].uiAction,'read');
  assert.equal(flow.state().current,null);
  assert.match(c.state().guidance.summary,/尚未提交.*仍需你本人/);
  assert.match(flow.state().note,/尚未提交/);
  await flow.tick();assert.equal(contexts.length,2);assert.equal(cues,1);
 }finally{flow.close();c.close();}
});


test('ordinary continuation retries a retained completion after transient observation or model failure',async()=>{
 for(const failure of ['model','observation'])for(const text of ['继续','我完成了']){
  let failing=false,context;
  const f=fixture({reply:()=>{context=structuredClone(f.flow.context().taskProgress);if(failing&&failure==='model')throw new InputError('Temporary model failure','MODEL_ERROR',502);}});
  const overview=f.browser.overview;f.browser.overview=async()=>{if(failing&&failure==='observation')throw Error('Temporary observation failure');return overview();};
  try{
   await f.flow.start({goal:'Keep this original request',url:'https://example.org',guide});
   const original=f.flow.state();failing=true;
   const failed=f.flow.message({text:'我完成了',taskId:original.id,revision:original.revision,questionId:null});
   if(failure==='observation')await assert.rejects(failed);else assert.deepEqual((await failed).continuationHold,{code:'GUIDANCE_UNAVAILABLE'});
   assert.equal(f.flow.state().completed.length,0);failing=false;
   let retry=f.flow.state();await f.flow.message({text,taskId:retry.id,revision:retry.revision,questionId:null});
   assert.equal(context.userTurn,'completion_report',failure+' '+text);
   assert.equal(context.completionReport.step.id,original.current.id);
   assert.equal(f.flow.state().completed.length,1);
   assert.equal(f.flow.state().completed[0].origin,'user-confirmed');
   assert.equal(f.flow.state().goal,original.goal);assert.equal(f.flow.state().guideTitle,guide.title);
   retry=f.flow.state();await f.flow.message({text:'继续',taskId:retry.id,revision:retry.revision,questionId:null});
   assert.equal(context.completionReport,null);assert.equal(f.flow.state().completed.length,1);
   assert.equal(f.openings(),1);
  }finally{f.close();}
 }
});
test('continuation after an error still rejects a reported completion contradicted by an empty field',async()=>{
 let failing=false,context;
 const control={label:'Request purpose',section:'',widget:'text',naming:'visible'};
 const f=fixture({pageControl:control,reply:()=>{context=structuredClone(f.flow.context().taskProgress);if(failing)throw Error('Temporary provider failure');}});
 f.browser.overview=async()=>f.c.attention({...page,timestamp:Date.now(),page:{...page.page,evidence:[{...page.page.evidence[0],ui:{...control,enabled:true,readOnly:false,options:[],fieldState:{empty:true,required:true,invalid:false}}}]}});
 try{
  await f.flow.start({goal:'Keep the request',url:'https://example.org',guide});let s=f.flow.state();failing=true;
  assert.deepEqual((await f.flow.message({text:'我完成了',taskId:s.id,revision:s.revision,questionId:null})).continuationHold,{code:'GUIDANCE_UNAVAILABLE'});
  failing=false;s=f.flow.state();await f.flow.message({text:'继续',taskId:s.id,revision:s.revision,questionId:null});
  assert.equal(context.completionReport.observation,'empty');assert.equal(f.flow.state().completed.length,0);
  assert.ok(f.flow.state().current);
 }finally{f.close();}
});
test('a normal done report recovers a pending report even after an explanation removed its visible step',async()=>{
 let failing=false,context;
 const f=fixture({reply:()=>{context=structuredClone(f.flow.context().taskProgress);if(failing)throw Error('Temporary provider failure');}});
 try{
  await f.flow.start({goal:'Keep the request',url:'https://example.org',guide});const original=f.flow.state();failing=true;
  assert.deepEqual((await f.flow.message({text:'我完成了',taskId:original.id,revision:original.revision,questionId:null})).continuationHold,{code:'GUIDANCE_UNAVAILABLE'});
  failing=false;let s=f.flow.state();await f.flow.message({text:'用途是什么意思？',taskId:s.id,revision:s.revision,questionId:null});
  assert.equal(f.flow.state().current,null);assert.equal(f.flow.state().completed.length,0);
  s=f.flow.state();await f.flow.message({text:'我完成了',taskId:s.id,revision:s.revision,questionId:null});
  assert.equal(context.completionReport.step.id,original.current.id);assert.equal(context.userTurn,'completion_report');
  assert.equal(f.flow.state().completed.length,1);assert.equal(f.flow.state().goal,original.goal);
 }finally{f.close();}
});


function ledgerGuidance({missing=[],resolvedFacts,control,read=false,resolveField}={}){
 return {status:'ready',summary:read?'请对照原始材料核对当前项目。':'填写用途。',missing,references:[{id:'p0',label:control?.label||'Request purpose',kind:read?'heading':'form-field'}],
  ...(resolvedFacts?{resolvedFacts}:{}),nextStep:{instruction:read?'请对照原始材料核对当前项目。':'填写用途。',targetId:'p0',sourceIds:['p0'],materials:[],preconditions:[],expectedObservation:'本人核对当前项目',uiAction:read?'read':'fill',...(control?{pageControl:control}:{}),
   ...(resolveField?{reviewItems:[{sourceId:'p0',quote:control.label,resolvesField:resolveField}]}:{})}};
}
test('unresolved business facts survive step history truncation and an unrelated done report',async()=>{
 const gap={field:'真实收款账户',blocking:true,handling:'leave_unchanged'};
 const f=fixture({guidanceFor:({count})=>count===1?ledgerGuidance({missing:[gap]}):null});
 try{
  await f.flow.start({goal:'Prepare without inventing account information',url:'https://example.org',guide});
  for(let i=0;i<15;i++)await f.flow.progress({stepId:f.flow.state().current.id,status:'completed'});
  assert.equal(f.flow.state().completed.length,12);
  assert.ok(f.flow.state().completed.every(step=>!step.missing?.some(item=>item.field===gap.field)));
  assert.equal(f.flow.context().taskProgress.businessGaps[0].field,gap.field);
  assert.equal(f.flow.state().businessGaps.length,1);
  f.flow.reset();assert.equal(f.flow.state().businessGaps.length,0);
 }finally{f.close();}
});
test('a field completed ahead of guidance resolves only its matching readiness gap after user confirmation',async()=>{
 const control={label:'Request purpose',section:'Application',widget:'text',naming:'visible'};
 const gaps=[{field:'Request purpose',blocking:true,handling:'leave_unchanged'},{field:'真实收款账户',blocking:true,handling:'leave_unchanged'}];
 const f=fixture({pageControl:control,guidanceFor:({count})=>count===1?ledgerGuidance({missing:gaps,control}):null});
 f.browser.overview=async()=>f.c.attention({...page,timestamp:Date.now(),page:{...page.page,evidence:[{...page.page.evidence[0],ui:{...control,enabled:true,readOnly:false,options:[],fieldState:{empty:false,required:true,invalid:false}}}]}});
 try{
  await f.flow.start({goal:'Retain entered content and review it',url:'https://example.org',guide});
  assert.equal(f.flow.state().businessGaps.length,2);
  const before=f.flow.state();await f.flow.message({text:'我完成了',taskId:before.id,revision:before.revision,questionId:null});
  assert.deepEqual(f.flow.state().businessGaps.map(g=>g.field),['真实收款账户']);
  assert.equal(f.flow.state().completed[0].origin,'user-confirmed');
  assert.ok(f.flow.state().businessFactsRevision>before.businessFactsRevision);
 }finally{f.close();}
});
test('a specific account review resolves its attributed gap without reading or requesting the private value',async()=>{
 const control={label:'真实收款账户',section:'',widget:'h3',naming:'visible'};
 const gap={field:control.label,blocking:true,handling:'leave_unchanged'};
 const f=fixture({guidanceFor:({count})=>count===1?ledgerGuidance({missing:[gap],control,read:true,resolveField:gap.field}):null});
 f.browser.overview=async()=>f.c.attention({...page,timestamp:Date.now(),page:{...page.page,evidence:[{label:control.label,text:control.label,kind:'heading',ui:{...control,enabled:true,options:[]}}]}});
 try{
  await f.flow.start({goal:'Review account against my own original document',url:'https://example.org',guide});
  const before=f.flow.state();assert.equal(before.businessGaps.length,1);
  await f.flow.message({text:'我完成了',taskId:before.id,revision:before.revision,questionId:null});
  assert.equal(f.flow.state().businessGaps.length,0);
  assert.equal(f.flow.state().completed[0].origin,'user-confirmed');
  assert.ok(f.flow.state().businessFactsRevision>f.flow.state().completed[0].businessFactsRevision);
  assert.equal(f.flow.context().taskProgress.completionReport,null);
 }finally{f.close();}
});
test('deleting a fact that supported a resolution reopens its gap without retaining the deleted text',async()=>{
 const text='凭证 R73 已由本人核对';let factId;
 const f=fixture({guidanceFor:({count})=>count===1?ledgerGuidance({missing:[{field:'真实收款账户',blocking:true,handling:'leave_unchanged'}]}):
  count===2?ledgerGuidance({resolvedFacts:[{field:'真实收款账户',factId,quote:text}]}):null});
 try{
  await f.flow.start({goal:'Prepare this request',url:'https://example.org',guide});
  f.c.progress({action:'update',revision:f.c.state().userState.revision,facts:[text],topics:[]});
  factId=f.c.state().userState.facts[0].id;
  await f.flow.refresh();assert.equal(f.flow.state().businessGaps.length,0);
  const before=f.flow.state();await f.flow.message({text:'删除“'+text+'”',taskId:before.id,revision:before.revision,questionId:null});
  assert.equal(f.flow.state().businessGaps[0].field,'真实收款账户');
  assert.equal(f.flow.state().completed.length,0);
  assert.ok(!JSON.stringify(f.flow.context()).includes(text));
  assert.equal(f.c.state().userState.facts.length,0);
 }finally{f.close();}
});
test('a changed review validation issue receives its specific repair before repeated-state detection',async()=>{
 const contexts=[];
 const f=fixture({guidanceFor:({count})=>{
  contexts.push(structuredClone(f.flow.context().taskProgress));
  if(count<=2)return {...replanGuidance('insufficient_step_detail'),replan:{reason:'insufficient_step_detail',targetIds:['p0'],validation:{field:'reviewItems',issue:count===1?'missing_review_items':'review_quote_not_observed'}}};
  return null;
 }});
 try{
  await f.flow.start({goal:'Review the request',url:'https://example.org',guide});
  assert.equal(f.calls(),3);assert.ok(f.flow.state().current);
  assert.equal(contexts[2].replan.validation.issue,'review_quote_not_observed');
  assert.match(contexts[2].replan.instruction,/reviewFragments.*fragmentId/);
 }finally{f.close();}
});


test('only the actual current follow-up message is exposed as a resolution source and Stop clears it',async()=>{
 let context,block,release;
 const f=fixture({interpret:async()=>({raw:JSON.stringify({action:'follow_up',goalQuote:null,question:null})}),reply:async()=>{
  context=structuredClone(f.flow.context().taskProgress);if(block)await new Promise(r=>release=r);
 }});
 try{
  await f.flow.start({goal:'Prepare',url:'https://example.org',guide});assert.equal(context.userMessage,undefined);
  const before=f.flow.state(),text='我已在网页对照原始凭证核对收款信息';
  await f.flow.message({text,taskId:before.id,revision:before.revision,questionId:null});
  assert.equal(context.userMessage,text);assert.equal(f.flow.context().taskProgress.userMessage,undefined);
  await f.flow.refresh('内部重新观察提示');assert.equal(context.userMessage,undefined);
  block=true;const s=f.flow.state();const pending=f.flow.message({text,taskId:s.id,revision:s.revision,questionId:null});
  while(!release)await new Promise(r=>setImmediate(r));
  f.flow.stop();assert.equal(f.flow.context().taskProgress.userMessage,undefined);release();await pending;
 }finally{f.close();}
});


test('an explanation about hypothetical missing information does not create or resolve task business gaps',async()=>{
 const f=fixture({guidanceFor:({count})=>count===2?ledgerGuidance({missing:[{field:'假设中的收款字段',blocking:true,handling:'leave_unchanged'}]}):null});
 try{
  await f.flow.start({goal:'Prepare the current request',url:'https://example.org',guide});
  const before=f.flow.state();await f.flow.message({text:'解释一下未填写时的提示',taskId:before.id,revision:before.revision,questionId:null});
  assert.equal(f.flow.state().current,null);assert.equal(f.flow.state().businessGaps.length,0);
 }finally{f.close();}
});


test('failed guidance rolls back provisional business resolutions together with completion before retry',async()=>{
 const control={label:'Request purpose',section:'',widget:'text',naming:'visible'};
 const gap={field:control.label,blocking:true,handling:'leave_unchanged'};let present=true,failing=false;
 const f=fixture({pageControl:control,reply:()=>{if(failing)throw new InputError('Temporary provider failure','MODEL_ERROR',502);},guidanceFor:({count})=>count===1?ledgerGuidance({missing:[gap],control}):null});
 f.browser.overview=async()=>f.c.attention({...page,timestamp:Date.now(),page:{...page.page,evidence:[{...page.page.evidence[0],ui:{...control,enabled:true,options:[],fieldState:{empty:!present,required:false,invalid:false}}}]}});
 try{
  await f.flow.start({goal:'Prepare this request',url:'https://example.org',guide});const before=f.flow.state();failing=true;
  assert.deepEqual((await f.flow.progress({stepId:before.current.id,status:'completed'})).continuationHold,{code:'GUIDANCE_UNAVAILABLE'});
  assert.equal(f.flow.state().completed.length,0);assert.deepEqual(f.flow.state().businessGaps,before.businessGaps);
  assert.equal(f.flow.state().businessFactsRevision,before.businessFactsRevision);
  failing=false;present=false;const s=f.flow.state();await f.flow.message({text:'继续',taskId:s.id,revision:s.revision,questionId:null});
  assert.equal(f.flow.state().completed.length,0);assert.deepEqual(f.flow.state().businessGaps,before.businessGaps);
  assert.equal(f.flow.state().goal,before.goal);
 }finally{f.close();}
});
test('Stop after an observed user completion retains the completion and attributed resolution consistently',async()=>{
 const control={label:'Request purpose',section:'',widget:'text',naming:'visible'};
 const gap={field:control.label,blocking:true,handling:'leave_unchanged'};let block=false,release;
 const f=fixture({pageControl:control,reply:()=>block?new Promise(r=>release=r):undefined,guidanceFor:({count})=>count===1?ledgerGuidance({missing:[gap],control}):null});
 f.browser.overview=async()=>f.c.attention({...page,timestamp:Date.now(),page:{...page.page,evidence:[{...page.page.evidence[0],ui:{...control,enabled:true,options:[],fieldState:{empty:false,required:true,invalid:false}}}]}});
 try{
  await f.flow.start({goal:'Prepare this request',url:'https://example.org',guide});block=true;
  const pending=f.flow.progress({stepId:f.flow.state().current.id,status:'completed'});
  while(!release)await new Promise(r=>setImmediate(r));
  f.flow.stop();release();await pending;
  assert.equal(f.flow.state().stopped,true);assert.equal(f.flow.state().completed.length,1);
  assert.equal(f.flow.state().completed[0].origin,'user-confirmed');assert.equal(f.flow.state().businessGaps.length,0);
 }finally{f.close();}
});


test('an unsupported no-dispatch disclosure keeps the current manual step and normal cue without another model call',async()=>{
 const control={label:'Manual group',section:'',widget:'button',naming:'visible',expanded:false};
 const f=fixture({pageControl:control});let expansions=0,cues=0;
 f.browser.expandTaskTarget=async()=>{expansions++;return {manual:true,activated:false,expanded:false};};
 f.browser.taskCue=async value=>{cues++;assert.deepEqual(value.pageControl,control);return {shown:true};};
 try{
  await f.flow.start({goal:'Prepare the request',url:'https://example.org',guide});
  assert.equal(expansions,1);assert.equal(f.calls(),1);assert.equal(cues,1);
  assert.notEqual(f.flow.state().current.status,'completed');assert.equal(f.flow.state().current.origin,'suggested');
  assert.equal(f.flow.state().current.pageControl.expanded,false);assert.equal(f.flow.state().completed.length,0);
  assert.equal(f.flow.state().goal,'Prepare the request');assert.equal(f.flow.state().error,'');
 }finally{f.close();}
});
test('stale or uncertain disclosure expansion still fails and does not publish a manual cue',async()=>{
 for(const uncertain of [false,true]){
  const f=fixture({pageControl:{label:'Manual group',section:'',widget:'button',naming:'visible',expanded:false}});let cues=0;
  f.browser.expandTaskTarget=async()=>{if(uncertain)return {activated:true,expanded:false};throw new InputError('Changed target','STALE_TARGET',409);};
  f.browser.taskCue=async()=>{cues++;};
  try{await assert.rejects(f.flow.start({goal:'Prepare',url:'https://example.org'}),error=>error.code==='STALE_TARGET');assert.equal(cues,0);assert.equal(f.calls(),1);assert.ok(f.flow.state().error);assert.equal(f.flow.state().completed.length,0);}finally{f.close();}
 }
});
test('Stop during a manual-disclosure capability check discards late results and shows no cue',async()=>{
 const f=fixture({pageControl:{label:'Manual group',section:'',widget:'button',naming:'visible',expanded:false}});let release,cues=0;
 f.browser.expandTaskTarget=async()=>new Promise(resolve=>release=resolve);f.browser.taskCue=async()=>{cues++;};
 try{
  const work=f.flow.start({goal:'Prepare',url:'https://example.org'});while(!release)await new Promise(resolve=>setImmediate(resolve));
  f.flow.stop();release({manual:true,activated:false,expanded:false});await work;
  assert.equal(cues,0);assert.equal(f.flow.state().stopped,true);assert.equal(f.flow.state().completed.length,0);
 }finally{f.close();}
});

test('final typed guidance rejection holds after rollback and ordinary continue fresh-checks the retained report',async()=>{
 for(const failure of [
  new InputError('Synthetic provider interruption','MODEL_ERROR',502),
  new InputError('Synthetic missing shape','GUIDANCE_MISSING_FIELDS',502),
  new InputError('Synthetic target shape','GUIDANCE_TARGET',502),
  new InputError('Synthetic step shape','GUIDANCE_STEP',502),
  new TypeError('PRIVATE_NATIVE_BUG'),
 ]){
  let fail=false,present=true,progress,overviews=0,cues=0,clears=0;
  const control={label:'Request purpose',section:'',widget:'text',naming:'visible'};
  const gap={field:control.label,blocking:true,handling:'leave_unchanged'};
  const f=fixture({pageControl:control,reply:()=>{progress=structuredClone(f.flow.context().taskProgress);if(fail)throw failure;},
   guidanceFor:({count})=>count===1?ledgerGuidance({missing:[gap],control}):null});
  f.browser.overview=async()=>{overviews++;f.c.attention({...page,timestamp:Date.now(),page:{...page.page,evidence:[
   {...page.page.evidence[0],ui:{...control,enabled:true,options:[],fieldState:{empty:!present,invalid:false,required:true}}}]}});};
  f.browser.taskCue=async()=>{cues++;};f.browser.clearTaskCue=async()=>{clears++;};
  try{
   await f.flow.start({goal:'Retain the original purpose',url:'https://example.org',guide});const before=f.flow.state();fail=true;
   const held=await f.flow.message({text:'我完成了',taskId:before.id,revision:before.revision,questionId:null});
   assert.deepEqual(held.continuationHold,{code:'GUIDANCE_UNAVAILABLE'});assert.equal(held.current,null);assert.equal(held.busy,false);
   assert.equal(held.goal,before.goal);assert.equal(held.guideText,before.guideText);assert.deepEqual(held.completed,before.completed);
   assert.deepEqual(held.businessGaps,before.businessGaps);assert.equal(held.businessFactsRevision,before.businessFactsRevision);
   assert.equal(f.c.state().userState.pending,null);assert.doesNotMatch(held.error,/PRIVATE_|缺少|未提供/);
   assert.equal(cues,1);assert.ok(clears>=3);
   const counts=[f.calls(),overviews,cues];f.setKey('changed-while-held');await f.flow.tick();
   assert.deepEqual([f.calls(),overviews,cues],counts);
   await assert.rejects(f.flow.locate({stepId:before.current.id}),{code:'STALE_STEP'});
   fail=false;present=false;f.setKey('page-one');const latest=f.flow.state();
   const recovered=await f.flow.message({text:'继续',taskId:latest.id,revision:latest.revision,questionId:null});
   assert.equal(recovered.continuationHold,null);assert.equal(recovered.completed.length,0);
   assert.deepEqual(recovered.businessGaps,before.businessGaps);
   assert.equal(progress.completionReport.step.id,before.current.id);assert.equal(progress.completionReport.observation,'empty');
   assert.ok(overviews>counts[1]);assert.equal(recovered.goal,before.goal);
  }finally{f.close();}
 }
});

test('Stop, source edits, reset and replacement discard late typed guidance failures without creating a new hold',async()=>{
 for(const operation of ['stop','facts','reset','replacement']){
  let waiting=false,release;
  const f=fixture({reply:async()=>{if(waiting){await new Promise(r=>release=r);throw new InputError('Late schema failure','GUIDANCE_STEP',502);}}});
  try{
   await f.flow.start({goal:'Original purpose',url:'https://example.org',guide});
   const before=f.flow.state();waiting=true;
   const work=f.flow.message({text:'我完成了',taskId:before.id,revision:before.revision,questionId:null});
   while(!release)await new Promise(r=>setImmediate(r));
   if(operation==='stop')f.flow.stop();
   if(operation==='reset')f.flow.reset();
   if(operation==='facts'){
    const user=f.c.state().userState;f.c.progress({action:'update',revision:user.revision,facts:['New supplied purpose'],topics:[]});f.flow.invalidate();
   }
   if(operation==='replacement'){
    f.flow.stop();waiting=false;await f.flow.start({goal:'Another purpose',url:'https://example.org',guide});
   }
   const current=f.flow.state();release();await work;await new Promise(r=>setImmediate(r));
   const after=f.flow.state();assert.equal(after.continuationHold,null);assert.equal(after.id,current.id);
   assert.equal(after.goal,current.goal);assert.deepEqual(after.completed,current.completed);
   assert.equal(after.stopped,current.stopped);assert.equal(f.c.state().userState.pending,null);
  }finally{f.close();}
 }
});

test('opening a verified entry supplies navigation context only to its fresh destination guidance',async()=>{
  const contexts=[];
  const f=fixture({pageControl:{label:'Add line',section:'Current request',widget:'button',naming:'visible'},reply:()=>contexts.push(f.flow.context().taskProgress)});
  try{
    await f.flow.start({goal:'Continue current request',url:'https://example.org',guide});
    await f.flow.open({stepId:f.flow.state().current.id});
    assert.equal(contexts[0].navigation,undefined);
    assert.deepEqual(contexts[1].navigation,{source:'browser-opened',label:'Add line',section:'Current request',widget:'button'});
    assert.equal(contexts[1].userMessage,undefined);
    assert.equal(f.flow.state().completed.length,0);
    assert.equal(f.flow.context().taskProgress.navigation,undefined);
    await f.flow.refresh();
    assert.equal(contexts.at(-1).navigation,undefined);
  }finally{f.close();}
});
test('a manual open report identifies its source without asserting business completion',async()=>{
  let context;
  const control={label:'Close dialog',section:'Draft',widget:'dialog-close',naming:'structural'};
  const f=fixture({reply:()=>{context=f.flow.context().taskProgress;},guidanceFor:()=>({status:'ready',summary:'Close dialog',nextStep:{instruction:'Close dialog',targetId:'p0',pageControl:control,uiAction:'open',materials:[],preconditions:[],expectedObservation:'Dialog closed',sourceIds:['p0']},missing:[],references:[]})});
  try{
    await f.flow.start({goal:'Inspect independent branches',url:'https://example.org'});
    await f.flow.progress({stepId:f.flow.state().current.id,status:'completed'});
    assert.deepEqual(context.navigation,{source:'user-reported',label:'Close dialog',section:'Draft',widget:'dialog-close'});
    assert.equal(context.completionReport.actionStatus,'user-confirmed');
    assert.equal(f.flow.context().taskProgress.navigation,undefined);
  }finally{f.close();}
});


test('repeated action mismatch holds even when unrelated page text changes',async()=>{
 let observations=0;
 const f=fixture({guidanceFor:()=>({...replanGuidance('unsupported_action'),
   replan:{reason:'unsupported_action',targetIds:['p0'],validation:{field:'uiAction',issue:'action_widget_mismatch'}}})});
 f.browser.overview=async()=>{
   observations++;
   f.c.attention({...page,timestamp:Date.now(),page:{...page.page,evidence:[
     {label:'Find records',kind:'control',text:'Find records',ui:{widget:'button',enabled:true}},
     {label:'Clock',kind:'heading',text:'Tick '+observations}]}});
 };
 try{
   await f.flow.start({goal:'Prepare without saving',url:'https://example.org',guide});
   assert.equal(f.calls(),2);
   assert.equal(f.flow.state().current,null);
   assert.equal(f.flow.state().completed.length,0);
   assert.equal(f.flow.state().busy,false);
 }finally{f.close();}
});


test('consultation return rereads the current page, retains the goal and statement, and reopens a deleted rule basis',async()=>{
 const field='Visitor category',gap={field,blocking:true,handling:'leave_unchanged',kind:'rule_discrepancy',
  discrepancy:{guideSourceId:'d0',guideQuote:'External guest',pageLabels:['Sponsored visitor'],pageId:'page'}};
 const report='Visitor office confirmed: Use Sponsored visitor. I have applied it.';
 let factId,mode='initial',overviews=0;const contexts=[];
 const f=fixture({interpret:async({text})=>({raw:text.startsWith('Delete')
  ?{action:'delete_fact',goalQuote:null,question:null,factId,factQuote:null}
  :{action:'add_fact',goalQuote:null,question:null,factQuote:report}}),
  guidanceFor:()=>{
   const context=structuredClone(f.flow.context().taskProgress);contexts.push(context);
   if(mode==='initial')return ledgerGuidance({missing:[gap]});
   if(mode==='resolve'){
    factId=f.c.state().userState.facts.find(v=>v.text===report).id;
    return ledgerGuidance({resolvedFacts:[{field,factId,quote:'Use Sponsored visitor',
     confirmation:{authorityQuote:'Visitor office confirmed',decisionQuote:'Use Sponsored visitor'}}]});
   }
   return ledgerGuidance();
  }});
 f.browser.overview=async()=>{overviews++;f.c.attention({...page,timestamp:Date.now(),
  page:{...page.page,evidence:[{...page.page.evidence[0],ui:{enabled:true,widget:'text',section:'',naming:'visible',
   fieldState:{empty:false,invalid:false,required:true}}}]}});};
 try{
  await f.flow.start({goal:'Complete a visitor request without submission',url:'https://example.org',guide});
  const before=f.flow.state();
  // A generic done and native presence do not erase the typed policy discrepancy.
  await f.flow.message({text:'我完成了',taskId:before.id,revision:before.revision,questionId:null});
  assert.equal(f.flow.state().businessGaps[0].kind,'rule_discrepancy');
  const completed=f.flow.state().completed.length,oldReads=overviews;
  mode='resolve';f.setKey('later-visitor-page');
  let state=f.flow.state();
  await f.flow.message({text:report,taskId:state.id,revision:state.revision,questionId:null});
  state=f.flow.state();
  assert.equal(state.goal,before.goal);assert.equal(state.id,before.id);
  assert.equal(state.completed.length,completed);assert.ok(overviews>oldReads);
  assert.equal(state.businessGaps.length,0);
  assert.equal(state.resolvedBusinessRules[0].status,'user-reported-confirmation');
  assert.equal(contexts.at(-1).pageKey,'later-visitor-page');
  assert.equal(f.c.state().userState.facts.find(v=>v.id===factId).text,report);
  mode='continue';
  await f.flow.refresh();
  assert.equal(contexts.at(-1).resolvedBusinessRules[0].factId,factId);
  state=f.flow.state();
  await f.flow.message({text:'Delete the consultation report',taskId:state.id,revision:state.revision,questionId:null});
  assert.equal(f.flow.state().businessGaps[0].kind,'rule_discrepancy');
  assert.deepEqual(f.flow.state().resolvedBusinessRules,[]);
  assert.ok(!JSON.stringify(f.flow.context()).includes(report));
 }finally{f.close();}
});

test('late consultation intent after Stop cannot add facts or change the task',async()=>{
 let release;const report='Office confirmed the updated visitor class.';
 const f=fixture({interpret:()=>new Promise(r=>release=r)});
 try{
  await f.flow.start({goal:'Prepare a visitor request',url:'https://example.org',guide});
  const before=f.flow.state(),pending=f.flow.message({text:report,taskId:before.id,revision:before.revision,questionId:null});
  while(!release)await new Promise(r=>setImmediate(r));
  f.flow.stop();await pending;
  release({raw:{action:'add_fact',goalQuote:null,question:null,factQuote:report}});
  await new Promise(r=>setImmediate(r));
  assert.equal(f.flow.state().goal,before.goal);assert.deepEqual(f.c.state().userState.facts,[]);
 }finally{f.close();}
});


test('editing consultation evidence in the progress panel also reopens the dependent discrepancy',async()=>{
 let factId;
 const gap={field:'Visitor category',blocking:true,kind:'rule_discrepancy',handling:'leave_unchanged',discrepancy:{}};
 const report='Visitor office confirmed Sponsored visitor.';
 const f=fixture({guidanceFor:({count})=>count===1?ledgerGuidance({missing:[gap]}):
  ledgerGuidance({resolvedFacts:[{field:gap.field,factId,quote:report,
   confirmation:{authorityQuote:'Visitor office',decisionQuote:'Sponsored visitor'}}]})});
 try{
  await f.flow.start({goal:'Prepare visitor request',url:'https://example.org',guide});
  f.c.progress({action:'update',revision:f.c.state().userState.revision,facts:[report],topics:[]});
  factId=f.c.state().userState.facts[0].id;
  await f.flow.refresh();assert.equal(f.flow.state().businessGaps.length,0);
  f.c.progress({action:'update',revision:f.c.state().userState.revision,facts:[],topics:[]});
  assert.equal(f.flow.state().businessGaps[0].kind,'rule_discrepancy');
  assert.deepEqual(f.flow.state().resolvedBusinessRules,[]);
 }finally{f.close();}
});
