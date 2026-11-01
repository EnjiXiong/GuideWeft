import test from 'node:test';
import assert from 'node:assert/strict';
import {createTaskFlow,parseGuide} from '../lib/task-flow.mjs';
import {createController} from '../lib/controller.mjs';
import {validateGuidance} from '../lib/guidance.mjs';
const page={version:1,source:'manual',timestamp:Date.now(),confidence:1,dwellMs:0,page:{id:'page',title:'Synthetic portal',evidence:[{label:'Request purpose',kind:'form-field',text:'Describe your goal'}]},region:{id:'overview',label:'Overview',excerpt:'Request purpose'}};
const guide={title:'Invented guide v1',text:'# Materials\n\nPrepare a fictional project summary.'};
function fixture({reply,opening}={}){
 let count=0,key='page-one',openings=0;
 const c=createController({cooldownMs:0,automatic:false,guide:async(a,q,signal,context)=>{
  count++;await reply?.(signal);
  return {text:'Fill purpose',guidance:{status:'ready',summary:'Fill purpose',nextStep:{instruction:'Fill purpose',targetId:'p0',materials:[],preconditions:[],expectedObservation:'Purpose entered',sourceIds:['p0']},missing:[],references:[{id:'p0',kind:'form-field',label:'Request purpose'}],pageId:'page',userStateRevision:context.decision.revision}};
 }});
 const browser={state:()=>({connected:true}),open:async(v,signal)=>{openings++;await opening?.(signal);},
  overview:async()=>c.attention({...page,timestamp:Date.now()}),taskPage:async()=>({key}),
  taskCue:async()=>({shown:true}),clearTaskCue:async()=>{},openTaskTarget:async()=>{}};
 const flow=createTaskFlow({controller:c,browser,intervalMs:0,refreshReuseMs:0});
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
