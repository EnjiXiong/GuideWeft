import {CALIBRATION_TARGETS,VALIDATION_TARGETS,usableFrame,fitCalibration,validateSession,projectSample,chooseRegion} from './gaze-contract.mjs';
import {createBridge} from './bridge.mjs';
import {createWorkPage} from './work-page.mjs';
const $=id=>document.getElementById(id);
const video=$('video'), canvas=document.createElement('canvas'), context=canvas.getContext('2d',{willReadFrequently:true});
let worker=null, stream=null, generation=0, rejectLoading=null, loaded=false, busy=false;
let loopId=0,lastSend=0,lastFrameId=-1,history=[],calibration=null,validation=null,mode=null,points=[],index=0,targetSince=0;
let geometryAtCalibration='',total=0,valid=0,region=null,regionSince=0,summary=null;
let work;
const geometry=()=>JSON.stringify([innerWidth,innerHeight,devicePixelRatio,screenX,screenY,screen.width,screen.height,
  visualViewport?.scale,visualViewport?.offsetLeft,visualViewport?.offsetTop,video.videoWidth,video.videoHeight]);
const status=message=>{$('status').textContent=message;};
const integrated=typeof __SAGE_INTEGRATED__!=='undefined'&&__SAGE_INTEGRATED__;
const backend=createBridge({enabled:integrated,onDisconnect:()=>stop('SAGE ended the vision session. Camera released; pointer fallback remains available.',null),
 onState:s=>{if($('sage-state'))$('sage-state').textContent=s.note;if(s.preference==='pointer')work?.pointer();}});
const report=stage=>backend.report(stage).catch(()=>{});
work=createWorkPage({backend,history:()=>history,status,onChange:()=>buttons()});
function buttons(loading=false){
  $('load').disabled=loading||!!worker; $('start').disabled=loading||!!stream;
  $('stop').disabled=!worker&&!stream&&!loading; $('calibrate').disabled=!stream||!loaded||!!mode;
  $('export').disabled=!summary;
  $('work-calibrate').disabled=!integrated||!stream||!loaded||!!mode||work?.phase()==='calibrating';
  $('work-gaze').disabled=!integrated||!stream||!work?.ready()||work?.phase()==='tracking';
}
function clearCalibration(){
  calibration=null;validation=null;mode=null;points=[];history=[];region=null;
  $('target').hidden=true;$('dot').hidden=true;
  document.querySelectorAll('[data-aoi]').forEach(el=>el.classList.remove('active'));
  $('metrics').textContent='Calibration and held-out validation are pending.';
}
function stop(message='Stopped. Camera released; calibration cleared.',stage='stopped'){
  generation++; clearTimeout(loopId);work.stop();
  backend.cancelPending();
  if(rejectLoading){rejectLoading(new Error('Loading cancelled.'));rejectLoading=null;}
  if(worker)worker.terminate();worker=null;loaded=false;busy=false;
  if(stream){stream.getTracks().forEach(t=>{t.onended=null;t.stop();});stream=null;}
  video.srcObject=null;video.classList.remove('live');clearCalibration();buttons();status(message);
  if(stage)void report(stage);
}
async function loadModels(){
  if(loaded)return;
  const thisGeneration=++generation;
  status('Loading local model assets. Camera remains off.');buttons(true);
  try {
    await backend.begin();
    if(thisGeneration!==generation)return;
    worker=new Worker(new URL('worker.js',location.href));
    const current=worker;buttons(true);
    await new Promise((resolve,reject)=>{
      rejectLoading=reject;
      current.onerror=e=>{e.preventDefault();if(thisGeneration===generation){reject(new Error(e.message));stop('Model worker failed: '+e.message);}};
      current.onmessage=({data})=>{
        if(thisGeneration!==generation)return;
        if(data.type==='ready'){loaded=true;rejectLoading=null;status('Models loaded ('+data.backend+'). Camera is off.');buttons();backend.report('model-ready').then(resolve,reject);}
        if(data.type==='error'){reject(new Error(data.message));stop('Model error: '+data.message,'error');}
        if(data.type==='result'){busy=false;receive(data);}
      };
      current.postMessage({type:'init'});
    });
  }catch(error){if(thisGeneration===generation)stop(error.message,'error');throw error;}
}
async function startCamera(){
  let g;
  try{
    const loading=loadModels();g=generation;
    await loading;
    if(g!==generation)return;
    await backend.report('camera-starting');
    if(g!==generation)return;
    status('Waiting for camera permission.');buttons(true);
    const acquired=await navigator.mediaDevices.getUserMedia({video:{width:{ideal:640},height:{ideal:480},facingMode:'user'},audio:false});
    if(g!==generation){acquired.getTracks().forEach(t=>t.stop());return;}
    stream=acquired;stream.getTracks().forEach(t=>t.onended=()=>stop('Camera disconnected.'));
    video.srcObject=stream;await video.play();
    if(g!==generation)return;
    video.classList.add('live');total=0;valid=0;summary=null;history=[];lastSend=0;lastFrameId=-1;
    geometryAtCalibration=geometry();buttons();status('Camera running. Calibrate before using gaze as a page referent.');
    void report('camera-active');
    loopId=setTimeout(tick,100);
  }catch(error){if(g===generation)stop(error.name==='NotFoundError'?'No camera detected. Model loading and offline checks are still available.':error.message,
    error.name==='NotFoundError'?'camera-unavailable':error.name==='NotAllowedError'?'camera-denied':'error');}
}
function tick(time=performance.now()){
  if(!stream||!worker)return;
  if(document.hidden&&!work.active()){stop('Provider page hidden. Camera released; pointer input remains available.');return;}
  if(geometry()!==geometryAtCalibration){
    clearCalibration();geometryAtCalibration=geometry();buttons();status('Window or camera geometry changed. Calibrate again.');
    void report('camera-active');
  }
  const frameId=video.getVideoPlaybackQuality?.().totalVideoFrames??video.currentTime;
  // A frozen preview must not be re-stamped as fresh gaze on every timer tick.
  if(!busy&&time-lastSend>=100&&video.readyState>=2&&Number.isFinite(frameId)&&frameId!==lastFrameId){
    canvas.width=video.videoWidth;canvas.height=video.videoHeight;
    context.drawImage(video,0,0);const frame=context.getImageData(0,0,canvas.width,canvas.height);
    busy=true;lastSend=time;lastFrameId=frameId;worker.postMessage({type:'frame',frame,capturedAt:Date.now()},[frame.data.buffer]);
  }
  loopId=setTimeout(tick,100);
}
function eligible(){return history.filter(s=>s.at>targetSince+650&&Date.now()-s.at<900);}
function receive({result,capturedAt}){
  total++;const good=usableFrame(result);if(good)valid++;
  if(good&&Date.now()-capturedAt<=1000)history.push({raw:result.normPog,at:capturedAt});
  history=history.filter(s=>Date.now()-s.at<(work.active()?8500:1200));
  if(work.active()) {void work.receive(result,capturedAt);return;}
  if(mode){$('target-label').textContent=`${mode==='calibrate'?'Calibration':'Held-out check'} ${index+1}/${targets().length} · Look at the dot · ${eligible().length} valid recent samples · Press Space when ≥ 4 · Esc stops`;return;}
  const sample=projectSample({result,capturedAt,geometry:geometry(),calibration,validation,width:innerWidth,height:innerHeight});
  $('dot').hidden=!sample.valid;
  if(sample.valid){$('dot').style.left=sample.pointCss[0]+'px';$('dot').style.top=sample.pointCss[1]+'px';}
  const regions=[...document.querySelectorAll('[data-aoi]')].map(el=>({id:el.dataset.aoi,...Object.fromEntries(['x','y','width','height'].map(k=>[k,el.getBoundingClientRect()[k]]))}));
  const next=chooseRegion(sample,regions);
  if(next!==region){region=next;regionSince=Date.now();}
  document.querySelectorAll('[data-aoi]').forEach(el=>el.classList.toggle('active',!!region&&el.dataset.aoi===region&&Date.now()-regionSince>=750));
}
const targets=()=>mode==='calibrate'?CALIBRATION_TARGETS:VALIDATION_TARGETS;
function showTarget(){
  history=[];targetSince=Date.now();$('target').hidden=false;
  const [x,y]=targets()[index],dot=$('target').querySelector('span');dot.style.left=(x+.5)*100+'%';dot.style.top=(y+.5)*100+'%';
  $('target-label').textContent='Look at the dot and wait for valid samples. Esc stops.';
}
function startCalibration(){
  work.stop();void backend.pointer();
  clearCalibration();summary=null;mode='calibrate';index=0;points=[];
  geometryAtCalibration=geometry();buttons();showTarget();
}
function recordTarget(){
  if(!mode)return;
  const recent=eligible();if(recent.length<4)return;
  const median=a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)];
  points.push({raw:[0,1].map(i=>median(recent.map(s=>s.raw[i]))),target:targets()[index]});index++;
  if(index<targets().length){showTarget();return;}
  try{
    if(mode==='calibrate'){
      calibration=fitCalibration(points,geometryAtCalibration);mode='validate';index=0;points=[];showTarget();
    }else{
      validation=validateSession(points,calibration,innerWidth,innerHeight);
      summary={provider:'WebEyeTrack',revision:'75fbd2f5f784f2eb3a39675a8dcbf1b01c697f1c',
        modelWeightsUpdated:false,calibration:'nine-target affine map',validationTargets:validation.n,
        medianErrorCssPx:validation.medianPx,p90ErrorCssPx:validation.radiusPx,
        validFrameFraction:total?valid/total:0,totalFrames:total,
        viewportCssPx:[innerWidth,innerHeight],passedProvisionalGate:validation.passed,
        scope:validation.scope};
      mode=null;$('target').hidden=true;buttons();
      void report(validation.passed?'calibrated-lab':'camera-active');
      $('metrics').textContent=`Held-out targets: ${validation.n}; median error: ${validation.medianPx.toFixed(0)} CSS px; p90: ${validation.radiusPx.toFixed(0)} CSS px; valid frames: ${(100*valid/total).toFixed(0)}%.`;
      status(validation.passed?'Session check passed the provisional coarse-region threshold. Highlighting stays within this lab.':'Session check failed the provisional threshold. Use pointer/manual selection; retry calibration after adjusting the setup.');
    }
  }catch(error){clearCalibration();buttons();status(error.message);}
}
$('load').onclick=()=>loadModels().catch(()=>{});
$('start').onclick=startCamera;$('stop').onclick=()=>stop();$('calibrate').onclick=startCalibration;
if($('pointer'))$('pointer').onclick=()=>backend.pointer().catch(()=>status('SAGE connection unavailable.'));
$('work-calibrate').onclick=()=>work.calibrate();
$('work-gaze').onclick=()=>work.enable().catch(error=>status(error.message));
$('export').onclick=()=>{
  if(!summary)return;const url=URL.createObjectURL(new Blob([JSON.stringify(summary,null,2)+'\n'],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='sage-vision-session-summary.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
window.addEventListener('keydown',e=>{if(e.code==='Escape')stop();if(mode&&e.code==='Space'){e.preventDefault();if(!e.repeat)recordTarget();}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(stream||worker)&&!work.active())stop('Paused after leaving the lab. Camera released. Start again to resume.');});
window.addEventListener('pagehide',()=>{stop();backend.close();});
buttons();
