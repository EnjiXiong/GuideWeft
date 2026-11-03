import test from 'node:test';
import assert from 'node:assert/strict';
import {createController} from '../lib/controller.mjs';
import {createVision} from '../lib/vision.mjs';
import {startServer} from '../lib/server.mjs';
import {frameIdentity,gazePointScript} from '../lib/gaze-observer.mjs';
import {fileURLToPath} from 'node:url';

function fixture({guide,reviewObserver}={}){
 let clock=Date.now(),calls=0;
 const controller=createController({now:()=>clock,automatic:false,guide:async(...args)=>{calls++;return guide?guide(...args):{text:'Read the application requirements before choosing a field.'};}});
 const target={pageId:1,frameKey:'page-one-geometry',layoutKey:'page-one-layout',width:1000,height:800};
 const event={version:1,source:'gaze',timestamp:clock,confidence:null,dwellMs:0,page:{id:'synthetic-page',title:'Synthetic portal'},region:{id:'requirements',label:'Requirements',excerpt:'Read these requirements before filling in a form.',rect:{x:.1,y:.1,width:.8,height:.8}}};
 const browser={gazeContext:async()=>({...target}),gazePoint:async t=>t.frameKey===target.frameKey&&t.layoutKey===target.layoutKey?structuredClone(event):null};
 const vision=createVision({controller,browser,now:()=>clock,reviewObserver});
 return {controller,vision,browser,target,event,advance:ms=>{clock+=ms;},now:()=>clock,calls:()=>calls,
  async calibrated(){const {sessionId}=vision.start();vision.report({sessionId,sequence:0,stage:'camera-active'});const c=await vision.context({sessionId});
   await vision.calibrate({sessionId,contextId:c.contextId,frameKey:c.frameKey,quality:{validationTargets:5,p90CssPx:10}});vision.select('gaze');return sessionId;},
  async sample(sessionId,extra={}){const c=await vision.context({sessionId});return vision.sample({sessionId,contextId:c.contextId,valid:true,capturedAt:clock,pointCss:[500,400],...extra});},
  close(){vision.close();controller.close();}};
}
test('missing camera and a stopped provider preserve usable pointer input',()=>{
 const f=fixture();try{
  const {sessionId}=f.vision.start();f.vision.report({sessionId,sequence:0,stage:'camera-unavailable'});
  assert.equal(f.vision.state().activeSource,'pointer');assert.equal(f.vision.state().camera,'unavailable');
  f.controller.attention({...f.event,source:'pointer',adapter:'chrome-cdp',confidence:.85,dwellMs:1600});
  assert.equal(f.controller.state().ready,true);f.vision.stop();assert.equal(f.controller.state().attention.source,'pointer');assert.equal(f.calls(),0);
 }finally{f.close();}
});
test('session reports have monotonic sequence and expired clients cannot revive a provider',()=>{
 const f=fixture();try{
  const s=f.vision.start();f.vision.report({...s,sequence:1,stage:'model-ready'});
  assert.throws(()=>f.vision.report({...s,sequence:0,stage:'camera-active'}),/无效/);
  f.advance(5001);assert.equal(f.vision.state().stage,'disconnected');assert.equal(f.vision.state().activeSource,'pointer');
  assert.throws(()=>f.vision.heartbeat(s),/已结束/);
 }finally{f.close();}
});
test('model loading and lab-only calibration do not switch the attention source',()=>{
 const f=fixture();try{
  const s=f.vision.start();f.vision.report({...s,sequence:0,stage:'model-ready'});assert.equal(f.vision.state().activeSource,'pointer');
  f.vision.report({...s,sequence:1,stage:'calibrated-lab'});f.vision.select('gaze');
  assert.equal(f.vision.state().calibratedForWorkPage,false);assert.equal(f.vision.state().activeSource,'pointer');
 }finally{f.close();}
});
test('synthetic calibrated points reach retained manual guidance without automatic model calls',async()=>{
 const f=fixture();try{
  const id=await f.calibrated();assert.equal((await f.sample(id)).reason,'settling');f.advance(800);
  assert.equal((await f.sample(id)).accepted,true);assert.equal(f.controller.state().attention.confidence,null);
  assert.equal(f.controller.state().ready,true);assert.equal(f.calls(),0);assert.equal(f.vision.state().activeSource,'gaze');
  await f.controller.ask({question:'What should I do next?'});const reply=f.controller.state().reply;assert.equal(f.calls(),1);
  assert.equal((await f.sample(id,{valid:false})).reason,'unusable-frame');assert.equal(f.vision.state().activeSource,'pointer');
  assert.equal(f.controller.state().reply,reply);assert.equal(f.controller.state().attention,null);
 }finally{f.close();}
});
test('bad quality, wrong frame, stale points and nonfinite coordinates abstain',async()=>{
 const f=fixture();try{
  const id=await f.calibrated();
  const c=await f.vision.context({sessionId:id});
  await assert.rejects(f.vision.calibrate({sessionId:id,contextId:c.contextId,frameKey:'other',quality:{validationTargets:5,p90CssPx:5}}),/目标页面/);
  await assert.rejects(f.vision.calibrate({sessionId:id,contextId:c.contextId,frameKey:c.frameKey,quality:{validationTargets:5,p90CssPx:500}}),/粗区域/);
  assert.equal((await f.sample(id,{capturedAt:f.now()-1001})).reason,'stale-frame');
  assert.equal((await f.sample(id,{pointCss:[NaN,20]})).reason,'invalid-point');
  f.target.frameKey='moved-window';assert.equal((await f.sample(id)).reason,'geometry-changed');assert.equal(f.calls(),0);
 }finally{f.close();}
});
test('an explicit gaze question keeps its captured referent when gaze falls back to pointer',async()=>{
 let finish;const f=fixture({guide:()=>new Promise(resolve=>{finish=resolve;})});
 try{
  const id=await f.calibrated();await f.sample(id);f.advance(800);await f.sample(id);
  const pending=f.controller.ask({question:'Help me with these requirements.'});
  assert.ok(finish);f.vision.stop();finish({text:'Read the requirements before selecting resources.'});
  await pending;assert.equal(f.controller.state().reply,'Read the requirements before selecting resources.');
  assert.equal(f.controller.state().replyFor,'Requirements');assert.equal(f.controller.state().replyHistorical,true);
 }finally{f.close();}
});
test('layout changes during DOM read reject a candidate',async()=>{
 const f=fixture();try{
  const id=await f.calibrated(),c=await f.vision.context({sessionId:id});f.target.layoutKey='new-layout';
  const r=await f.vision.sample({sessionId:id,contextId:c.contextId,valid:true,capturedAt:f.now(),pointCss:[500,400]});
  assert.equal(r.reason,'ambiguous-region');assert.equal(f.controller.state().attention,null);
 }finally{f.close();}
});
test('manual selections and execution have priority over passive gaze',async()=>{
 const f=fixture();try{
  const id=await f.calibrated();f.controller.attention({...f.event,source:'manual',confidence:1});
  assert.equal((await f.sample(id)).reason,'explicit-selection');assert.equal(f.controller.state().attention.source,'manual');
  f.controller.execution(true);assert.equal((await f.sample(id)).reason,'guidance-unavailable');assert.equal(f.calls(),0);
 }finally{f.close();}
});
test('Stop invalidates an in-flight point and cannot be undone by late output',async()=>{
 const f=fixture();try{
  const id=await f.calibrated();let finish;f.browser.gazePoint=()=>new Promise(r=>{finish=r;});
  const pending=f.sample(id);for(let i=0;i<4&&!finish;i++)await new Promise(r=>setImmediate(r));
  assert.ok(finish);f.vision.stop();finish(f.event);assert.equal((await pending).reason,'superseded');
  assert.equal(f.vision.state().activeSource,'pointer');assert.equal(f.controller.state().attention,null);
 }finally{f.close();}
});
test('frame identity distinguishes page, zoom and layout; point script accepts only finite numbers',()=>{
 const meta={url:'https://example.org',epoch:1,width:1000,height:800,dpr:1,screenX:0,screenY:0,visual:[1,0,0],layout:1};
 const a=frameIdentity(meta,1);assert.notEqual(a.frameKey,frameIdentity({...meta,dpr:2},1).frameKey);
 assert.notEqual(a.frameKey,frameIdentity(meta,2).frameKey);assert.equal(a.frameKey,frameIdentity({...meta,layout:2},1).frameKey);
 assert.notEqual(a.layoutKey,frameIdentity({...meta,layout:2},1).layoutKey);
 assert.throws(()=>gazePointScript(['alert(1)',0],1));assert.throws(()=>gazePointScript([1,2],-1));
});

test('passive review consumes only guarded samples without replacing attention or calling a model',async()=>{
 let samples=0,lost=0;
 const f=fixture({reviewObserver:{active:()=>true,sample:async()=>{samples++;return true;},lost:()=>lost++}});
 try{
  const id=await f.calibrated();f.controller.attention({...f.event,source:'manual',confidence:1});
  assert.equal((await f.sample(id)).reason,'review-coverage');assert.equal(samples,1);
  assert.equal(f.vision.state().reviewAssist,true);assert.equal(f.controller.state().attention.source,'manual');assert.equal(f.calls(),0);
  await f.sample(id,{valid:false});assert.equal(samples,1);assert.equal(f.vision.state().reviewAssist,false);
  await f.sample(id,{capturedAt:f.now()-2000});assert.equal(samples,1);
  f.vision.stop();assert.ok(lost>0);assert.equal(f.calls(),0);
 }finally{f.close();}
});
test('installed bridge protects vision routes and exposes no credential in public assets',async()=>{
 const f=fixture(),root=fileURLToPath(new URL('..',import.meta.url));
 const bridge=await startServer({controller:f.controller,vision:f.vision,root});
 const request=(path,body,authorized=true)=>fetch(bridge.origin+path,{method:'POST',headers:{'Content-Type':'application/json',...(authorized?{'X-Sage-Token':bridge.token}:{})},body:JSON.stringify(body)});
 try{
  assert.equal((await request('/api/vision/start',{},false)).status,401);
  assert.equal((await request('/api/attention',{...f.event,adapter:'webeyetrack'})).status,409);
  const started=await (await request('/api/vision/start',{})).json();assert.ok(started.sessionId);
  await request('/api/vision/report',{sessionId:started.sessionId,sequence:0,stage:'camera-unavailable'});
  const state=await (await fetch(bridge.origin+'/api/state',{headers:{'X-Sage-Token':bridge.token}})).json();
  assert.equal(state.protocolVersion,9);assert.equal(state.vision.activeSource,'pointer');assert.equal(state.vision.camera,'unavailable');
  const response=await fetch(bridge.origin+'/vision/');assert.equal(response.status,200);assert.ok(!(await response.text()).includes(bridge.token));
  assert.match(response.headers.get('content-security-policy'),/wasm-unsafe-eval/);
  assert.equal((await fetch(bridge.origin+'/vision/host.js')).status,404);
 }finally{await bridge.close();f.close();}
});

test('aggregate transport is independent of point accuracy and cannot reach guidance; Stop rejects late coverage',async()=>{
 let count=0,reset=0,release;
 const f=fixture({reviewObserver:{active:()=>true,lost(){},resetCoverage(){reset++;},coverage:async(t,p,at,current)=>{
   if(release===null)await new Promise(r=>{release=r;});
   if(current()){count++;return true;}return false;
 }}});
 try{
  f.target.mappingKey='geometry-only';
  const {sessionId}=f.vision.start();f.vision.report({sessionId,sequence:0,stage:'camera-active'});
  let c=await f.vision.context({sessionId});
  await f.vision.calibrateCoverage({sessionId,contextId:c.contextId,mappingKey:c.mappingKey,anchorCount:6});
  assert.equal(f.vision.state().calibratedForWorkPage,false);assert.equal(f.vision.state().coverageReady,true);
  f.vision.select('coverage');
  const send=async(extra={})=>{c=await f.vision.context({sessionId});return f.vision.coverageSample({sessionId,contextId:c.contextId,valid:true,pointCss:[500,400],capturedAt:f.now(),...extra});};
  assert.equal((await send()).accepted,true);assert.equal(count,1);assert.equal(f.controller.state().attention,null);assert.equal(f.calls(),0);
  assert.equal(f.vision.state().activeSource,'pointer');assert.equal(f.vision.state().reviewAssist,true);
  assert.equal((await f.sample(sessionId)).accepted,false,'coverage never enables old point path');
  f.target.frameKey='different-page';assert.equal((await send()).accepted,true);
  f.target.mappingKey='resized';assert.equal((await send()).reason,'geometry-changed');f.target.mappingKey='geometry-only';
  assert.equal((await send({valid:false})).reason,'unusable-frame');
  release=null;const pending=send();while(release===null)await new Promise(r=>setImmediate(r));
  const n=count;f.vision.stop();release();assert.equal((await pending).accepted,false);assert.equal(count,n);
  assert.equal(f.vision.state().coverageReady,false);assert.ok(reset>=2);
 }finally{f.close();}
});
