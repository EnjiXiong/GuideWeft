import {spawn} from 'node:child_process';
import {mkdtemp,rm,mkdir,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {createAttentionCoverage} from '../lib/attention-coverage.mjs';
import {taskTargetScript} from '../lib/task-cue.mjs';
import {reviewSnapshotScript,reviewCueScript,heatmapScript} from '../lib/review-observer.mjs';
import http from 'node:http';
const html=await readFile(new URL('../fixtures/review/index.html',import.meta.url));
const attentionHtml=await readFile(new URL('../fixtures/attention/index.html',import.meta.url));
const server=http.createServer((req,res)=>res.end(req.url==='/attention'?attentionHtml:html));
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const fixtureUrl='http://127.0.0.1:'+server.address().port;
const executable=process.env.SAGE_TEST_CHROMIUM;
if(!executable)throw new Error('Set SAGE_TEST_CHROMIUM to a local Chromium executable.');
const profile=await mkdtemp(join(tmpdir(),'sage-task-browser-'));
const child=spawn(executable,['--headless','--no-sandbox','--disable-dev-shm-usage','--remote-debugging-port=0',
  '--no-first-run','--no-default-browser-check','--enable-unsafe-swiftshader','--user-data-dir='+profile,'about:blank'],{stdio:['ignore','ignore','pipe']});
let ws;
const pending=new Map();let id=0,session;
const delay=ms=>new Promise(r=>setTimeout(r,ms));
try{
  const endpoint=await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(new Error('Chromium startup timed out')),15000);
    let stderr='';child.stderr.on('data',b=>{stderr+=b;const match=stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(match){clearTimeout(timer);resolve(match[1]);}});
    child.on('error',reject);child.on('exit',code=>{clearTimeout(timer);reject(new Error('Chromium exited '+code+': '+stderr.slice(-1200)));});
  });
  ws=new WebSocket(endpoint);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
  ws.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);}};
  const send=(method,params={},target=session)=>new Promise((resolve,reject)=>{const n=++id;pending.set(n,{resolve,reject});ws.send(JSON.stringify({id:n,method,params,...(target?{sessionId:target}:{})}));});
  const {targetId}=await send('Target.createTarget',{url:'about:blank'});
  session=(await send('Target.attachToTarget',{targetId,flatten:true})).sessionId;
  await send('Runtime.enable');await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride',{width:1360,height:950,deviceScaleFactor:1,mobile:false});

  const evaluate=async expression=>{
   const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
   if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
   return r.result.value;
  };
  await send('Page.navigate',{url:fixtureUrl});
  for(let i=0;i<80;i++){if(await evaluate("!!document.querySelector('#name')"))break;await delay(100);}
  await evaluate("window.events=0;for(const name of ['input','change','invalid','submit'])document.addEventListener(name,()=>window.events++,true);");
  const read=()=>evaluate('('+reviewSnapshotScript()+')()');
  let snap=await read();
  assert.equal(snap.scope,'form');
  assert.equal(snap.items.find(i=>i.label==='联系人').problem,'required_empty');
  assert.equal(snap.items.find(i=>i.label==='邮箱').problem,'invalid');
  assert.equal(snap.items.find(i=>i.label==='备注').problem,null);
  assert.equal(snap.items.filter(i=>i.label==='用途').length,1);
  assert.equal(snap.unknown,1);
  for(const forbidden of ['PRIVATE_SYNTHETIC_VALUE','PRIVATE_CREDENTIAL_PLACEHOLDER','API key','只读编号','停用字段','站内搜索'])assert.ok(!JSON.stringify(snap).includes(forbidden),forbidden);
  assert.equal(await evaluate('window.events'),0);
  const cue=(item,options={})=>evaluate('('+reviewCueScript({url:snap.url,epoch:snap.epoch,scopeTarget:null,item,...options})+')()');
  let item=snap.items.find(i=>i.label==='联系人');
  assert.equal((await cue(item)).shown,true);
  await delay(30);assert.equal((await read()).layout,snap.layout,'owned cue must not invalidate review geometry');
  assert.equal(await evaluate("getComputedStyle(document.querySelector('[data-sage-task-cue]')).pointerEvents"),'none');
  assert.equal(await evaluate('window.events'),0);
  await mkdir('.runtime/review-check',{recursive:true});
  const shot=await send('Page.captureScreenshot',{format:'png'});
  await writeFile('.runtime/review-check/cue.png',Buffer.from(shot.data,'base64'));
  await evaluate("document.querySelector('#name').value='PERSONAL_NAME_MARKER'");
  assert.equal((await cue(item)).error,'resolved_or_changed');
  snap=await read();assert.equal(snap.items.find(i=>i.label==='联系人').problem,null);
  assert.ok(!JSON.stringify(snap).includes('PERSONAL_NAME_MARKER'));
  await evaluate("const d=new DataTransfer();d.items.add(new File(['test'],'PRIVATE_FILE_NAME.pdf'));document.querySelector('#attachment').files=d.files;document.querySelector('#research').checked=true;");
  snap=await read();
  const attachment=snap.items.find(i=>i.label==='在读证明');assert.equal(attachment.problem,null);assert.equal(attachment.candidate,'upload_unverified');
  assert.equal(snap.items.find(i=>i.label==='用途').problem,null);
  assert.ok(!JSON.stringify(snap).includes('PRIVATE_FILE_NAME'));
  await evaluate("document.querySelector('#name').focus();document.querySelector('#name').dispatchEvent(new Event('input',{bubbles:true}));document.querySelector('#leave').focus();");
  snap=await read();assert.ok(snap.boundary>0);assert.ok(snap.lastInputAt>0);
  item=snap.items.find(i=>i.label==='邮箱');await cue(item);
  await evaluate("document.querySelector('#email').setAttribute('aria-invalid','true')");await delay(30);
  assert.equal(await evaluate("!!document.querySelector('[data-sage-task-cue]')"),false);
  assert.equal((await cue(item,{epoch:0})).error,'stale_page');
  await evaluate('window.scrollTo(0,0)');await delay(30);
  snap=await read();const offscreen=snap.items.find(i=>i.label==='其他必填项');
  assert.equal((await cue(offscreen)).error,'outside_viewport');assert.equal(await evaluate('scrollY'),0);
  assert.equal((await cue(offscreen,{scroll:true})).shown,true);assert.ok(await evaluate('scrollY')>0);
  await evaluate("window.scrollTo(0,0)");await delay(80);
  assert.equal(await evaluate("getComputedStyle(document.querySelector('[data-sage-task-cue] div')).display"),'none');
  // Region heatmap overlays use only aggregates; they track scrolling without
  // changing the form, and never invalidate their own layout identity.
  const regions=[...new Map(snap.items.map(i=>[i.attentionRegion.id,i.attentionRegion])).values()];
  const coverage=regions.map((r,i)=>({...r,status:i?'limited':'covered',dwellMs:i?0:2000,intensity:i?0:1}));
  const heat=()=>evaluate('('+heatmapScript({url:snap.url,epoch:snap.epoch,scopeTarget:null,scopeId:snap.scopeId,regions:coverage})+')()');
  const beforeLayout=(await read()).layout,beforeEvents=await evaluate('window.events');
  assert.equal((await heat()).shown,true);await delay(650);
  assert.equal((await read()).layout,beforeLayout,'heatmap must not invalidate its own geometry');
  assert.equal(await evaluate("getComputedStyle(document.querySelector('[data-sage-heatmap]')).pointerEvents"),'none');
  assert.equal(await evaluate('window.events'),beforeEvents);
  const heatShot=await send('Page.captureScreenshot',{format:'png'});
  await writeFile('.runtime/review-check/heatmap.png',Buffer.from(heatShot.data,'base64'));
  await evaluate('window.scrollTo(0,150)');await delay(650);
  assert.equal(await evaluate("!!document.querySelector('[data-sage-heatmap]')"),true);
  assert.equal((await heat()).shown,false,'second command closes the heatmap');
  await heat();await evaluate("dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}))");
  assert.equal(await evaluate("!!document.querySelector('[data-sage-heatmap]')"),false);
  assert.equal(await evaluate('window.events'),beforeEvents);
  await evaluate("document.querySelector('main').appendChild(document.createElement('form')).innerHTML='<input aria-label=Other required>'");
  snap=await read();assert.equal(snap.scope,'unknown');assert.equal(snap.reason,'ambiguous_forms');
  const scoped=await evaluate('('+reviewSnapshotScript({kind:'form-field',label:'联系人',anchor:'name'})+')()');assert.equal(scoped.scope,'form');
  assert.equal(await evaluate('window.events'),1,'observer and cues dispatch no form events');
  // Integration of actual DOM region identities with synthetic attention:
  // first and third sections attended, middle deliberately skipped.
  await send('Page.navigate',{url:fixtureUrl+'/attention'});
  for(let i=0;i<80;i++){if(await evaluate("!!document.querySelector('#project')"))break;await delay(50);}
  await send('Page.bringToFront');
  let clock=Date.now();const ledger=createAttentionCoverage({now:()=>clock});
  let form=await read();
  const sections=[...new Map(form.items.map(i=>[i.attentionRegion.id,i.attentionRegion])).values()];
  assert.equal(sections.length,3);
  for(const section of [sections[0],sections[2]])for(let i=0;i<9;i++){
    clock+=250;form=await read();
    ledger.update({...form,key:form.url,geometry:'layout',frameKey:'frame',layoutKey:'layout',observedAt:clock});
    const r=form.items.find(n=>n.attentionRegion.id===section.id).attentionRegion.rect;
    assert.equal(ledger.sample({frameKey:'frame',layoutKey:'layout',point:[(r.x+r.right)/2,(r.y+r.bottom)/2],capturedAt:clock}),true);
  }
  const aggregate=ledger.state();assert.deepEqual(aggregate.regions.map(r=>r.status),['covered','limited','covered']);
  assert.ok(form.items.every(i=>!i.empty&&!i.problem));
  await evaluate('('+heatmapScript({url:form.url,epoch:form.epoch,scopeTarget:null,scopeId:form.scopeId,regions:aggregate.regions})+')()');
  const regionShot=await send('Page.captureScreenshot',{format:'png'});
  await writeFile('.runtime/review-check/attention-regions-synthetic.png',Buffer.from(regionShot.data,'base64'));
  console.log(JSON.stringify({checks:20,heatmapChecks:['actual form regions with synthetic attended/skipped samples','aggregate-only rendering','overlay does not invalidate layout','click-through','no form events','scroll binding','toggle off','Escape close'],required:true,invalid:true,radioGroup:true,fileSelectionIsNotUpload:true,unknownControls:true,credentialExclusion:true,noValuesOrFileNames:true,noEvents:true,boundary:true,staleRejected:true,clickThrough:true,offscreenNoAutoScroll:true,explicitLocate:true,ambiguousFormsAbstain:true}));
}finally{
 server.close();ws?.close();child.kill();await delay(250);await rm(profile,{recursive:true,force:true});
}
