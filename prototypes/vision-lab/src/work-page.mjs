import {CALIBRATION_TARGETS,VALIDATION_TARGETS,fitCalibration,validateSession,projectSample,projectCoverageSample,mappingDiagnostics} from './gaze-contract.mjs';
import {SAMPLING_POLICY,selectTargetSamples,summarizeTarget,legacyCenter} from './calibration-sampling.mjs';
import {pairedCalibrationReports} from './calibration-report.mjs';

// Frames stay in provider memory. Dots appear only on the owned work tab.
export function createWorkPage({backend,history,status,onChange,onSummary=()=>{},now=Date.now,sleep=ms=>new Promise(r=>setTimeout(r,ms))}){
 let coverageMode=false;
 let phase='off',generation=0,calibration=null,validation=null,busy=false,lastSend=0,lastContext=null;
 const notify=()=>onChange({phase,ready:!!calibration});
 function reset(){generation++;phase='off';calibration=null;validation=null;notify();}
 function current(ticket){if(ticket!==generation)throw new Error('Calibration cancelled.');}
 async function hide(context=lastContext){if(context)await backend.target(context.contextId,null).catch(()=>{});if(lastContext===context)lastContext=null;}
 async function getContext(ticket,wait=false){
  const deadline=now()+(wait?60000:0);
  do{
   current(ticket);
   try{const context=await backend.context();current(ticket);return context;}
   catch(e){current(ticket);if(!wait||now()>=deadline)throw e;}
   await sleep(500);
  }while(true);
 }
 async function collect(target,ticket,frameKey,progress){
  const context=await getContext(ticket);lastContext=context;
  if(context.frameKey!==frameKey)throw new Error('Work page geometry changed. Calibrate again.');
  const shown=await backend.target(context.contextId,target.map(x=>x+.5));
  if(ticket!==generation){await hide(context);current(ticket);}
  if(!shown.shown)throw new Error('Keep the SAGE work page in the foreground.');
  const since=now(),deadline=since+SAMPLING_POLICY.timeoutMs;let baseline=null;
  while(now()<deadline){
   current(ticket);
   const frames=history(),old=selectTargetSamples(frames,since,now(),{legacy:true});
   if(!baseline&&old.ready)baseline={raw:legacyCenter(old.rows.map(s=>s.raw)),target,samples:old.rows.map(s=>s.raw)};
   const selected=selectTargetSamples(frames,since,now());
   progress({samples:selected.rows.length,spanMs:selected.spanMs,waitMs:selected.waitMs,rejected:selected.rejected});
   if(selected.ready){
    const fresh=await getContext(ticket);
    if(fresh.frameKey!==frameKey)throw new Error('Work page geometry changed.');
    return summarizeTarget(selected,target,baseline);
   }
   await sleep(100);
  }
  throw new Error('Not enough recent, continuous eye samples at the target. Pointer input remains available.');
 }
 return {
  active:()=>phase!=='off',phase:()=>phase,ready:()=>!!calibration,
  async calibrate({coverageOnly=false}={}){
   reset();coverageMode=coverageOnly;const ticket=generation;phase='calibrating';notify();
   const started=now(),rows=[],checks=[];let context=null,checked=null,fitQuality=null,pendingTarget=null;
   const record=(passed,reason='')=>onSummary({calibrationTargets:rows.length,validationTargets:checks.length,
    elapsedMs:now()-started,medianErrorCssPx:checked?.medianPx??null,p90ErrorCssPx:checked?.radiusPx??null,
    targetMedianMaxErrorCssPx:checked?.targetMedianRadiusPx??null,perTargetFrameP90MaxCssPx:checked?.frameRadiusPx??null,
    errorMetric:'max(worst-target median error, worst-target within-target frame p90); provisional engineering radius',
    viewportCssPx:context?[context.width,context.height]:null,passedProvisionalGate:passed,reason,
    samplingPolicy:SAMPLING_POLICY,validationSet:'held-out-v2-frozen-2026-11-03',mapping:fitQuality,
    targetQuality:[...rows,...checks].map((r,i)=>({index:i+1,...r.diagnostics})),pendingTarget,
    pairedComparisons:context?pairedCalibrationReports(rows,checks,context.frameKey,context.width,context.height):[],
    scope:'within-session target check; paired diagnostics share frames and are not independent trials'});
   status('Switch to the SAGE work tab and follow the green dots. Camera stays on until Stop.');
   try{
    await backend.pointer();current(ticket);
    context=await getContext(ticket,true);lastContext=context;
    const progress=s=>{pendingTarget={index:rows.length+checks.length+1,...s};};
    for(const p of (coverageMode?[[-.3,-.25],[0,-.25],[.3,-.25],[-.3,.25],[0,.25],[.3,.25]]:CALIBRATION_TARGETS))rows.push(await collect(p,ticket,context.frameKey,progress));
    const fitted=fitCalibration(rows,coverageMode?context.mappingKey:context.frameKey);
    if(coverageMode){
      await hide();current(ticket);
      const fresh=await getContext(ticket);current(ticket);
      if(fresh.mappingKey!==context.mappingKey)throw new Error('窗口位置已改变，请重新设置。');
      await backend.calibrateCoverage(fresh);current(ticket);
      calibration=fitted;phase='ready';notify();
      onSummary({mode:'aggregate-coverage',setupReady:true,calibrationTargets:rows.length,validationTargets:0,
        elapsedMs:now()-started,regionUtilityValidated:false,scope:'position mapping only; no point-gate or attention-accuracy claim'});
      status('位置已设置。点击「开始记录」，然后正常填写。');return;
    }
    fitQuality=mappingDiagnostics(rows,fitted,context.width,context.height);
    for(const p of VALIDATION_TARGETS)checks.push(await collect(p,ticket,context.frameKey,progress));
    pendingTarget=null;await hide();current(ticket);
    checked=validateSession(checks,fitted,context.width,context.height);
    if(!checked.passed)throw new Error('Held-out work-page check failed. Pointer mode remains available.');
    if(!fitQuality.samplingPassed)throw new Error('Eye samples were too dispersed after mapping. Pointer mode remains available.');
    const fresh=await getContext(ticket);
    if(fresh.frameKey!==context.frameKey)throw new Error('Work page changed. Calibrate again.');
    await backend.calibrate(fresh,{validationTargets:checked.n,p90CssPx:checked.radiusPx});current(ticket);
    calibration=fitted;validation=checked;phase='ready';notify();record(true);
    status('Work-page calibration passed the provisional check. Enable gaze assistance when ready.');
   }catch(error){if(ticket===generation){await hide();if(ticket!==generation)return;if(coverageMode)onSummary({mode:'aggregate-coverage',setupReady:false,calibrationTargets:rows.length,validationTargets:0,elapsedMs:now()-started,reason:error.message,regionUtilityValidated:false});else record(false,error.message);reset();void backend.pointer().catch(()=>{});status(error.message);}}
   finally{if(ticket===generation)await hide();}
  },
  async enable(){
   if(!calibration)throw new Error('Calibrate the work page first.');
   const ticket=generation;await backend.source(coverageMode?'coverage':'gaze');
   if(ticket!==generation){if(phase==='off')await backend.pointer();return;}
   phase='tracking';notify();status(coverageMode?'正在记录。完成后可在 SAGE「更多 → 关注热图」查看。':'Gaze assistance enabled. Continue your task normally.');
  },
  pointer(){if(phase==='tracking')phase='ready';notify();},
  async receive(result,capturedAt){
   if(phase!=='tracking'||busy||now()-lastSend<250)return;
   busy=true;lastSend=now();const ticket=generation;
   try{
    const context=await backend.context();
    if(ticket!==generation||phase!=='tracking')return;
    if((coverageMode?context.mappingKey:context.frameKey)!==calibration.geometry){reset();await backend.pointer();status('Work page/window changed. Pointer mode restored; calibrate again.');return;}
    const sample=(coverageMode?projectCoverageSample:projectSample)({result,capturedAt,now:now(),geometry:coverageMode?context.mappingKey:context.frameKey,calibration,validation,width:context.width,height:context.height});
    await (coverageMode?backend.coverageSample:backend.sample)({contextId:context.contextId,capturedAt,valid:sample.valid,pointCss:sample.pointCss});
   }catch{if(ticket===generation)await (coverageMode?backend.coverageSample:backend.sample)({valid:false,capturedAt}).catch(()=>{});}
   finally{busy=false;}
  },
  stop(){reset();void hide();},
 };
}
