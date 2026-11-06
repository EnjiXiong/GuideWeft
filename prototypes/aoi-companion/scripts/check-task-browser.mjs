import {spawn} from 'node:child_process';
import {mkdtemp,rm,mkdir,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {taskTargetScript} from '../lib/task-cue.mjs';
import {PAGE_EVIDENCE} from '../lib/chrome-observer.mjs';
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
  await send('Page.navigate',{url:'http://127.0.0.1:48656/request'});
  for(let i=0;i<80;i++){if(await evaluate("!!document.querySelector('#purpose')"))break;await delay(100);}
  await evaluate("window.events=0;for(const name of ['input','change','submit'])document.addEventListener(name,()=>window.events++);document.querySelector('#purpose').value='PRIVATE_SYNTHETIC_VALUE';");
  const meta=await evaluate('({url:location.href,epoch:performance.timeOrigin})');
  const evidence=await evaluate('('+PAGE_EVIDENCE+')()');
  assert.ok(!JSON.stringify(evidence).includes('PRIVATE_SYNTHETIC_VALUE'));
  const field=evidence.find(e=>e.kind==='form-field'&&e.label==='申请用途');
  assert.ok(field,'field evidence is not lost to its preceding label');
  const cue=options=>evaluate('('+taskTargetScript({...meta,target:field,...options})+')()');
  assert.equal((await cue()).shown,true);
  assert.equal(await evaluate("getComputedStyle(document.querySelector('[data-sage-task-cue]')).pointerEvents"),'none');
  assert.equal(await evaluate('window.events'),0);
  await mkdir('.runtime/task-check',{recursive:true});
  const shot=await send('Page.captureScreenshot',{format:'png'});
  await writeFile('.runtime/task-check/field-cue.png',Buffer.from(shot.data,'base64'));
  const exists=()=>evaluate("!!document.querySelector('[data-sage-task-cue]')");
  const position=()=>evaluate("document.querySelector('[data-sage-task-cue] div').getBoundingClientRect().top");
  await evaluate("document.body.style.minHeight='2500px'; document.querySelector('small').textContent='unrelated update'; document.querySelector('#period').click()");
  await delay(12500); // Exceed the old hard expiry while the person reads.
  assert.equal(await exists(),true);
  const top=await position();
  await evaluate('scrollTo(0,70)');
  await delay(80);
  assert.ok(Math.abs(await position()-(top-70))<1);
  await evaluate("document.querySelector('small').style.display='block'; document.querySelector('small').style.height='125px'");
  await delay(80);
  assert.ok(Math.abs(await position()-await evaluate("document.querySelector('#purpose').getBoundingClientRect().top-4"))<1);
  await evaluate('scrollTo(0,1500)');
  await delay(80);
  assert.equal(await evaluate("getComputedStyle(document.querySelector('[data-sage-task-cue] div')).display"),'none');
  await evaluate('scrollTo(0,0)');
  await delay(80);
  const at=await evaluate("(()=>{const r=document.querySelector('#purpose').getBoundingClientRect();return {x:r.left+10,y:r.top+10}})()");
  await send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...at});
  assert.equal(await exists(),true);
  await send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,...at});
  assert.equal(await exists(),false);
  assert.equal(await evaluate("document.activeElement.id"),'purpose');
  assert.equal(await evaluate('window.events'),0);
  await cue();
  await evaluate("document.querySelector('#purpose').value='CHANGED_BY_PERSON';document.querySelector('#purpose').dispatchEvent(new Event('input',{bubbles:true}))");
  assert.equal(await exists(),false);
  await cue();
  await evaluate("document.querySelector('label[for=purpose]').textContent='Changed field'");
  await delay(80);
  assert.equal(await exists(),false);
  assert.equal((await cue()).error,'ambiguous_or_missing');
  await evaluate("document.querySelector('label[for=purpose]').textContent='申请用途'");
  assert.equal((await cue({epoch:0})).error,'stale_page');
  await cue({owner:'new'});
  await cue({clear:true,owner:'obsolete'});
  assert.equal(await exists(),true);
  await cue({clear:true,owner:'new'});
  assert.equal(await exists(),false);
  await evaluate("const b=document.createElement('button');b.type='button';b.textContent='练习定位';document.querySelector('main').prepend(b)");
  const button=(await evaluate('('+PAGE_EVIDENCE+')()')).find(e=>e.label==='练习定位');
  await cue({target:button});
  await evaluate("document.querySelector('button').focus()");
  await send('Input.dispatchKeyEvent',{type:'keyDown',key:'Enter',code:'Enter',text:'\r',unmodifiedText:'\r',windowsVirtualKeyCode:13});
  await send('Input.dispatchKeyEvent',{type:'keyUp',key:'Enter',code:'Enter',windowsVirtualKeyCode:13});
  assert.equal(await exists(),false);
  await cue();
  await evaluate("document.querySelector('#purpose').replaceWith(document.querySelector('#purpose').cloneNode(true))");
  await delay(80);
  assert.equal(await exists(),false);
  assert.equal((await cue()).error,'ambiguous_or_missing');
  await cue({target:button});
  await evaluate("history.pushState({}, '', '#other-step')");
  await delay(80);
  assert.equal(await exists(),false);
  assert.equal(await evaluate('window.events'),1);
  console.log(JSON.stringify({persistedBeyond12s:true,unrelatedEdits:true,scrollAlignment:true,layoutAlignment:true,
    hidesOutsideViewport:true,pointerClickThrough:true,keyboardActivation:true,ownerScopedDismiss:true,
    detachedTargetCleared:true,navigationCleared:true,submitEvents:0}));

}finally{
 ws?.close();child.kill();await delay(250);await rm(profile,{recursive:true,force:true});
}
