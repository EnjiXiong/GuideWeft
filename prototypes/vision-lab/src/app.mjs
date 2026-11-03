import {createFrameLedger} from './frame-provenance.mjs';
import {PREPROCESSING_REVISION} from '../scripts/tracker-preprocessing.mjs';
import {CALIBRATION_TARGETS,VALIDATION_TARGETS,usableFrame,frameReason,fitCalibration,validateSession,projectSample,chooseRegion,mappingDiagnostics} from './gaze-contract.mjs';
import {SAMPLING_POLICY,selectTargetSamples,summarizeTarget} from './calibration-sampling.mjs';
import {createBridge} from './bridge.mjs';
import {createWorkPage} from './work-page.mjs';
const frameLedger=createFrameLedger();
const $=id=>document.getElementById(id);
const video=$('video'), canvas=document.createElement('canvas'), context=canvas.getContext('2d',{willReadFrequently:true});
let worker=null, stream=null, generation=0, rejectLoading=null, loaded=false, busy=false;
let loopId=0,lastSend=0,lastFrameId=-1,history=[],calibration=null,validation=null,mode=null,points=[],index=0,targetSince=0;
let geometryAtCalibration='',captureGeometryAtStart='',total=0,valid=0,region=null,regionSince=0,summary=null,labFitQuality=null;
let workFrames={total:0,valid:0};
let work;
const geometry=()=>JSON.stringify([innerWidth,innerHeight,devicePixelRatio,screenX,screenY,screen.width,screen.height,
  visualViewport?.scale,visualViewport?.offsetLeft,visualViewport?.offsetTop,video.videoWidth,video.videoHeight]);
const captureGeometry=()=>JSON.stringify([video.videoWidth,video.videoHeight,stream?.getVideoTracks()[0]?.id]);
const status=message=>{$('status').textContent=message;};
const integrated=typeof __SAGE_INTEGRATED__!=='undefined'&&__SAGE_INTEGRATED__;
const backend=createBridge({enabled:integrated,onDisconnect:()=>stop('SAGE ended the vision session. Camera released; pointer fallback remains available.',null),
 onState:s=>{if($('sage-state'))$('sage-state').textContent=s.note;if(s.preference==='pointer')work?.pointer();}});
const report=stage=>backend.report(stage).catch(()=>{});
function showSummary(){
 if(!summary)return;
 if(summary.mode==='aggregate-coverage'){$('metrics').textContent=summary.setupReady?'区域位置设置完成；任务中的关注覆盖效果尚待验证。':'位置设置未完成。';return;}
 const error=summary.p90ErrorCssPx===null?'unavailable':summary.p90ErrorCssPx.toFixed(0)+' CSS px';
 $('metrics').textContent=`${summary.passedProvisionalGate?'Passed':'Not passed'} · Held-out targets: ${summary.validationTargets}; validation radius: ${error}; valid frames: ${(100*summary.validFrameFraction).toFixed(0)}%.`;
}
work=createWorkPage({backend,history:()=>history,status,onChange:()=>buttons(),onSummary:result=>{
 const n=total-workFrames.total;
 summary={provider:'WebEyeTrack',revision:'75fbd2f5f784f2eb3a39675a8dcbf1b01c697f1c',modelWeightsUpdated:false,
  preprocessing:PREPROCESSING_REVISION,frameTiming:frameLedger.summary(),
  calibration:result.mode==='aggregate-coverage'?'six-anchor aggregate position map':'nine-target work-page affine map',...result,totalFrames:n,validFrameFraction:n?(valid-workFrames.valid)/n:0};
 showSummary();buttons();
 // The same numerical report is available through the existing Export action.
 // No frames, landmarks or raw per-frame gaze coordinates are exported.
 window.dispatchEvent(new CustomEvent('sage-vision-summary',{detail:structuredClone(summary)}));
}});
function buttons(loading=false){
  $('load').disabled=loading||!!worker; $('start').disabled=loading||!!stream;
  $('stop').disabled=!worker&&!stream&&!loading; $('calibrate').disabled=!stream||!loaded||!!mode;
  $('export').disabled=!summary;
  $('work-calibrate').disabled=!integrated||!stream||!loaded||!!mode||work?.phase()==='calibrating';
  $('work-gaze').disabled=!integrated||!stream||!work?.ready()||work?.phase()==='tracking';
}
function clearCalibration(){
  calibration=null;validation=null;labFitQuality=null;mode=null;points=[];history=[];region=null;
  $('target').hidden=true;$('dot').hidden=true;
  document.querySelectorAll('[data-aoi]').forEach(el=>el.classList.remove('active'));
  $('metrics').textContent='Calibration and held-out validation are pending.';
}
function stop(message='Stopped. Camera released; calibration cleared.',stage='stopped'){
  generation++; clearTimeout(loopId);work.stop();frameLedger.reset();
  backend.cancelPending();
  if(rejectLoading){rejectLoading(new Error('Loading cancelled.'));rejectLoading=null;}
  if(worker)worker.terminate();worker=null;loaded=false;busy=false;
  if(stream){stream.getTracks().forEach(t=>{t.onended=null;t.stop();});stream=null;}
  video.srcObject=null;video.classList.remove('live');clearCalibration();showSummary();buttons();status(message);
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
        if(data.type==='result'){
          const timing=frameLedger.complete(data.frameStamp,{epochMs:Date.now(),monotonicMs:performance.now()});
          if(!timing.matched)return;
          busy=false;
          if(timing.fresh)receive({...data,capturedAt:data.frameStamp.epochMs});
        }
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
    video.classList.add('live');total=0;valid=0;summary=null;history=[];lastSend=0;lastFrameId=-1;frameLedger.reset();
    geometryAtCalibration=geometry();captureGeometryAtStart=captureGeometry();buttons();status('Camera running. Calibrate the work page to enable optional gaze assistance.');
    void report('camera-active');
    loopId=setTimeout(tick,100);
  }catch(error){if(g===generation)stop(error.name==='NotFoundError'?'No camera detected. Model loading and offline checks are still available.':error.message,
    error.name==='NotFoundError'?'camera-unavailable':error.name==='NotAllowedError'?'camera-denied':'error');}
}
function tick(time=performance.now()){
  if(!stream||!worker)return;
  // The provider panel may move; a changed camera stream/resolution may not
  // reuse preprocessing or a work-page mapping. Physical camera pose is unknown.
  if(captureGeometry()!==captureGeometryAtStart){stop('Camera stream or resolution changed. Restart and calibrate again.');return;}
  if(document.hidden&&!work.active()){stop('Provider page hidden. Camera released; pointer input remains available.');return;}
  if(geometry()!==geometryAtCalibration){
    geometryAtCalibration=geometry();
    // The provider panel is not the calibrated work viewport. Tab visibility
    // and panel geometry must not erase work samples or its validation result.
    if(!work.active()){
      const invalidated=!!calibration||!!mode;
      clearCalibration();showSummary();buttons();
      if(invalidated){status('Window or camera geometry changed. Calibrate again.');void report('camera-active');}
    }
  }
  const frameId=video.getVideoPlaybackQuality?.().totalVideoFrames??video.currentTime;
  // A frozen preview must not be re-stamped as fresh gaze on every timer tick.
  if(!busy&&time-lastSend>=100&&video.readyState>=2&&Number.isFinite(frameId)&&frameId!==lastFrameId){
    canvas.width=video.videoWidth;canvas.height=video.videoHeight;
    context.drawImage(video,0,0);const frame=context.getImageData(0,0,canvas.width,canvas.height);
    const frameStamp=frameLedger.issue({epochMs:Date.now(),monotonicMs:performance.now(),mediaTimeSeconds:video.currentTime,videoFrameId:frameId});
    busy=true;lastSend=time;lastFrameId=frameId;
    worker.postMessage({type:'frame',frame,capturedAt:frameStamp.epochMs,frameStamp},[frame.data.buffer]);
  }
  loopId=setTimeout(tick,100);
}
function eligible(){return selectTargetSamples(history,targetSince,Date.now());}
function receive({result,capturedAt}){
  total++;const good=usableFrame(result);if(good)valid++;
  const age=Date.now()-capturedAt;
  if(Number.isFinite(capturedAt)&&age>=0&&age<=1000)history.push({raw:good?result.normPog:null,
    unfiltered:result.rawNormPog,at:capturedAt,reason:frameReason(result)});
  history=history.filter(s=>Date.now()-s.at<=SAMPLING_POLICY.timeoutMs);
  if(work.active()) {void work.receive(result,capturedAt);return;}
  if(mode){const s=eligible();$('target-label').textContent=`${mode==='calibrate'?'Calibration':'Held-out check'} ${index+1}/${targets().length} · Look at the dot · ${s.rows.length}/${SAMPLING_POLICY.minSamples} recent samples · ${s.ready?'Press Space':'Wait'} · Esc stops`;return;}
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
  const [x,y]=targets()[index],dot=$('target').querySelector('span');dot.style.left=(x+.5)*innerWidth+'px';dot.style.top=(y+.5)*innerHeight+'px';
  $('target-label').textContent='Look at the dot and wait for valid samples. Esc stops.';
}
function startCalibration(){
  work.stop();void backend.pointer();
  clearCalibration();summary=null;mode='calibrate';index=0;points=[];
  geometryAtCalibration=geometry();buttons();showTarget();
}
function recordTarget(){
  if(!mode)return;
  const recent=eligible();if(!recent.ready)return;
  points.push(summarizeTarget(recent,targets()[index]));index++;
  if(index<targets().length){showTarget();return;}
  try{
    if(mode==='calibrate'){
      calibration=fitCalibration(points,geometryAtCalibration);labFitQuality=mappingDiagnostics(points,calibration,innerWidth,innerHeight);
      mode='validate';index=0;points=[];showTarget();
    }else{
      validation=validateSession(points,calibration,innerWidth,innerHeight);
      validation.passed=validation.passed&&labFitQuality.samplingPassed;
      summary={provider:'WebEyeTrack',revision:'75fbd2f5f784f2eb3a39675a8dcbf1b01c697f1c',
        modelWeightsUpdated:false,preprocessing:PREPROCESSING_REVISION,frameTiming:frameLedger.summary(),calibration:'nine-target affine map',validationTargets:validation.n,
        medianErrorCssPx:validation.medianPx,p90ErrorCssPx:validation.radiusPx,
        targetMedianMaxErrorCssPx:validation.targetMedianRadiusPx,perTargetFrameP90MaxCssPx:validation.frameRadiusPx,
        validFrameFraction:total?valid/total:0,totalFrames:total,
        viewportCssPx:[innerWidth,innerHeight],passedProvisionalGate:validation.passed,samplingPolicy:SAMPLING_POLICY,mapping:labFitQuality,
        scope:validation.scope};
      mode=null;$('target').hidden=true;buttons();
      void report(validation.passed?'calibrated-lab':'camera-active');
      showSummary();
      status(validation.passed?'Session check passed the provisional coarse-region threshold. Highlighting stays within this lab.':'Session check failed the provisional threshold. Use pointer/manual selection; retry calibration after adjusting the setup.');
    }
  }catch(error){clearCalibration();buttons();status(error.message);}
}
$('load').onclick=()=>loadModels().catch(()=>{});
$('start').onclick=startCamera;$('stop').onclick=()=>stop();$('calibrate').onclick=startCalibration;
if($('pointer'))$('pointer').onclick=()=>backend.pointer().catch(()=>status('SAGE connection unavailable.'));
$('work-calibrate').onclick=()=>{workFrames={total,valid};summary=null;return work.calibrate({coverageOnly:integrated});};
$('work-gaze').onclick=()=>work.enable().catch(error=>status(error.message));
$('export').onclick=()=>{
  if(!summary)return;const url=URL.createObjectURL(new Blob([JSON.stringify(summary,null,2)+'\n'],{type:'application/json'}));
  const a=document.createElement('a');a.href=url;a.download='sage-vision-session-summary.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
window.addEventListener('keydown',e=>{if(e.code==='Escape')stop();if(mode&&e.code==='Space'){e.preventDefault();if(!e.repeat)recordTarget();}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&(stream||worker)&&!work.active())stop('Paused after leaving the lab. Camera released. Start again to resume.');});
window.addEventListener('pagehide',()=>{stop();backend.close();});
buttons();
