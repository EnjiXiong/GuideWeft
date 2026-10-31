// An isolated temporary headless browser; never connects to a signed-in session.
import {spawn} from 'node:child_process';
import {mkdtemp,rm,mkdir,writeFile,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {GAZE_FRAME,gazePointScript,calibrationTargetScript} from '../../aoi-companion/lib/gaze-observer.mjs';
process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const configured=process.argv[2]?JSON.parse(await readFile(process.argv[2],'utf8')):null;
const base=configured?.origin||'http://127.0.0.1:8767',prefix=configured?'/vision':'';
const pageUrl=base+prefix+'/'+(configured?'#'+configured.token:'');
const executable=process.env.SAGE_TEST_CHROMIUM;
if(!executable)throw new Error('Set SAGE_TEST_CHROMIUM to a local Chromium executable.');
const profile=await mkdtemp(join(tmpdir(),'sage-vision-browser-'));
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
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`window.cameraRequests=0;navigator.mediaDevices.getUserMedia=async()=>{window.cameraRequests++;throw new DOMException('No camera in test','NotFoundError');};`});
  const evaluate=async expression=>{
    const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);
    return r.result.value;
  };
  async function until(expression,ms=45000){const start=Date.now();while(Date.now()-start<ms){if(await evaluate(expression))return;const status=await evaluate("document.getElementById('status')?.textContent||''");if(status.startsWith('Model error:')||status.startsWith('Model worker failed:'))throw new Error(status);await delay(150);}throw new Error('Timed out: '+expression+'; '+await evaluate('document.body.innerText'));}
  await send('Page.navigate',{url:pageUrl});
  await until("document.getElementById('status')?.textContent.includes('Ready.')");
  assert.equal(await evaluate('window.cameraRequests'),0);
  await mkdir('artifacts',{recursive:true});
  const shot=await send('Page.captureScreenshot',{format:'png'});
  await writeFile('artifacts/lab-preview.png',Buffer.from(shot.data,'base64'));
  await evaluate("document.getElementById('load').click()");
  await until("document.getElementById('status').textContent.includes('Models loaded')");
  assert.equal(await evaluate('window.cameraRequests'),0);
  const modelStatus=await evaluate("document.getElementById('status').textContent");
  if(configured){
    await until("document.getElementById('sage-state').textContent.includes('已就绪')");
    const state=await(await fetch(base+'/api/state',{headers:{'X-Sage-Token':configured.token}})).json();
    assert.equal(state.vision.modelReady,true);assert.equal(state.vision.activeSource,'pointer');
    assert.equal(await evaluate('location.hash'),'');
  }
  await evaluate("document.getElementById('stop').click()");
  assert.equal(await evaluate("document.getElementById('stop').disabled"),true);
  await evaluate("document.getElementById('start').click()");
  await until("document.getElementById('status').textContent.includes('No camera detected')");
  if(configured)await until("document.getElementById('sage-state').textContent.includes('未检测到摄像头')");
  assert.equal(await evaluate('window.cameraRequests'),1);
  // Exercise active media lifecycle with a synthetic canvas stream, never a device.
  await evaluate(`navigator.mediaDevices.getUserMedia=async()=>{
    window.cameraRequests++;const c=document.createElement('canvas');c.width=640;c.height=480;
    c.getContext('2d').fillRect(0,0,640,480);window.fakeCameraStream=c.captureStream(5);
    return window.fakeCameraStream;
  };document.getElementById('start').click()`);
  await until("document.getElementById('status').textContent.includes('Camera running')");
  assert.equal(await evaluate("window.fakeCameraStream.getTracks()[0].readyState"),'live');
  await evaluate("document.getElementById('stop').click()");
  assert.equal(await evaluate("window.fakeCameraStream.getTracks()[0].readyState"),'ended');
  assert.equal(await evaluate("document.getElementById('video').srcObject"),null);
  if(configured)await until("document.getElementById('sage-state').textContent.includes('视觉输入已停止')");
  if(configured){
    await evaluate("document.getElementById('start').click()");
    await until("document.getElementById('status').textContent.includes('Camera running')");
    await fetch(base+'/api/vision/stop',{method:'POST',headers:{'Content-Type':'application/json','X-Sage-Token':configured.token},body:'{}'});
    await until("document.getElementById('status').textContent.includes('SAGE ended the vision session')");
    assert.equal(await evaluate("window.fakeCameraStream.getTracks()[0].readyState"),'ended');
  }
  // Cancel while a fresh model context is loading; it must not request media later.
  const beforeCancel=await evaluate('window.cameraRequests');
  await evaluate("document.getElementById('start').click();document.getElementById('stop').click()");
  await delay(1000);
  assert.equal(await evaluate('window.cameraRequests'),beforeCancel);
  const blank=await evaluate(`new Promise((resolve,reject)=>{
    const w=new Worker(${JSON.stringify(prefix+'/worker.js')});const t=setTimeout(()=>{w.terminate();reject(new Error('Blank frame timeout'));},45000);
    const done=(fn,v)=>{clearTimeout(t);w.terminate();fn(v);};
    w.onerror=e=>done(reject,new Error(e.message));w.onmessage=({data})=>{
      if(data.type==='ready')w.postMessage({type:'frame',frame:new ImageData(640,480),capturedAt:Date.now()});
      if(data.type==='result')done(resolve,data.result);
      if(data.type==='error')done(reject,new Error(data.message));
    };w.postMessage({type:'init'});
  })`);
  assert.equal(blank.gazeState,'closed');assert.equal(blank.facialLandmarks.length,0);
  const newTarget=await send('Target.createTarget',{url:'about:blank'});
  session=(await send('Target.attachToTarget',{targetId:newTarget.targetId,flatten:true})).sessionId;
  await send('Page.enable');await send('Runtime.enable');await send('Page.bringToFront');
  await evaluate(`document.title='SAGE synthetic vision DOM';document.body.innerHTML='<p id="region" style="position:absolute;left:100px;top:120px;width:500px;height:180px">Synthetic prerequisites. Read the guide first.</p><input id="private" value="PRIVATE_FIXTURE_SENTINEL" style="position:absolute;left:100px;top:400px;width:200px;height:50px">'`);
  const frame=await evaluate('('+GAZE_FRAME+')()');
  const hit=await evaluate('('+gazePointScript([250,200],10)+')()');
  assert.ok(hit?.text.includes('Synthetic prerequisites'));
  assert.equal(await evaluate('('+gazePointScript([110,200],30)+')()'),null);
  assert.equal(await evaluate('('+gazePointScript([150,420],0)+')()'),null);
  assert.ok(!JSON.stringify(hit).includes('PRIVATE_FIXTURE_SENTINEL'));
  await evaluate('('+calibrationTargetScript([.5,.5],'old-target')+')()');
  await delay(30);
  assert.equal((await evaluate('('+GAZE_FRAME+')()')).layout,frame.layout);
  await evaluate('('+calibrationTargetScript([.6,.6],'new-target')+')()');
  await evaluate('('+calibrationTargetScript(null,'old-target')+')()');
  assert.equal(await evaluate("document.querySelectorAll('[data-sage-gaze-overlay]').length"),1);
  await evaluate('('+calibrationTargetScript(null,'new-target')+')()');
  assert.equal(await evaluate("document.querySelectorAll('[data-sage-gaze-overlay]').length"),0);
  await evaluate("document.getElementById('region').style.width='450px'");await delay(30);
  assert.ok((await evaluate('('+GAZE_FRAME+')()')).layout>frame.layout);
  const record={status:'pass',modelStatus,integratedBridge:!!configured,cameraAutoStart:false,stopButton:true,missingCameraHandled:true,
    syntheticMediaTracksReleased:true,loadingCancellationDoesNotRequestCamera:true,
    hostStopReleasesSyntheticMedia:!!configured,fixedDomReader:true,editableValuesExcluded:true,calibrationOverlayOwnership:true,layoutInvalidation:true,
    facePipelineBlankFrame:'no face; unusable for attention',blankFrame:blank,
    liveGazeAccuracyMeasured:false,scope:'Isolated headless browser; no-device and synthetic canvas-stream mocks. No real camera or human face.'};
  await writeFile('artifacts/browser-smoke.json',JSON.stringify(record,null,2)+'\n');console.log(JSON.stringify(record,null,2));
}finally{
  ws?.close();child.kill('SIGTERM');await delay(500);await rm(profile,{recursive:true,force:true});
}
