import {CALIBRATION_TARGETS,VALIDATION_TARGETS,fitCalibration,validateSession,projectSample} from './gaze-contract.mjs';

// Frames are captured in the provider page; calibration dots are shown only on
// the explicitly opened SAGE work tab. No business controls are clicked.
export function createWorkPage({backend,history,status,onChange,now=Date.now,sleep=ms=>new Promise(r=>setTimeout(r,ms))}){
 let phase='off',generation=0,calibration=null,validation=null,busy=false,lastSend=0,lastContext=null;
 const notify=()=>onChange({phase,ready:!!calibration});
 function reset(){generation++;phase='off';calibration=null;validation=null;notify();}
 async function hide(context=lastContext){if(context)await backend.target(context.contextId,null).catch(()=>{});if(lastContext===context)lastContext=null;}
 async function getContext(ticket,wait=false){
  const deadline=now()+(wait?60000:0);
  do{
   if(ticket!==generation)throw new Error('Calibration cancelled.');
   try{return await backend.context();}catch(e){if(!wait||now()>=deadline)throw e;}
   await sleep(500);
  }while(true);
 }
 async function collect(target,ticket,frameKey){
  const context=await getContext(ticket);lastContext=context;
  if(context.frameKey!==frameKey)throw new Error('Work page geometry changed. Calibrate again.');
  const shown=await backend.target(context.contextId,target.map(x=>x+.5));
  if(!shown.shown)throw new Error('Keep the SAGE work page in the foreground.');
  const since=now(),deadline=since+10000;
  while(now()<deadline){
   if(ticket!==generation)throw new Error('Calibration cancelled.');
   const rows=history().filter(s=>s.at>=since+650&&now()-s.at<8500);
   if(rows.length>=4){
    const fresh=await backend.context();
    if(fresh.frameKey!==frameKey)throw new Error('Work page geometry changed.');
    const median=a=>a.sort((a,b)=>a-b)[Math.floor(a.length/2)];
    return {raw:[0,1].map(axis=>median(rows.map(s=>s.raw[axis]))),target};
   }
   await sleep(200);
  }
  throw new Error('Not enough valid eye samples at the target. Pointer input remains available.');
 }
 return {
  active:()=>phase!=='off',
  phase:()=>phase,
  ready:()=>!!calibration,
  async calibrate(){
   reset();const ticket=generation;phase='calibrating';notify();await backend.pointer();
   status('Switch to the SAGE work tab. Look at each green dot; targets advance automatically. Camera stays on until Stop.');
   try{
    const context=await getContext(ticket,true);lastContext=context;
    const rows=[];for(const p of CALIBRATION_TARGETS)rows.push(await collect(p,ticket,context.frameKey));
    const fitted=fitCalibration(rows,context.frameKey),checks=[];
    for(const p of VALIDATION_TARGETS)checks.push(await collect(p,ticket,context.frameKey));
    await hide();if(ticket!==generation)return;
    const checked=validateSession(checks,fitted,context.width,context.height);
    if(!checked.passed)throw new Error('Held-out work-page check failed. Keep pointer mode and adjust the setup.');
    const fresh=await backend.context();
    if(fresh.frameKey!==context.frameKey)throw new Error('Work page changed. Calibrate again.');
    await backend.calibrate(fresh,{validationTargets:checked.n,p90CssPx:checked.radiusPx});
    if(ticket!==generation)return;
    calibration=fitted;validation=checked;phase='ready';notify();
    status('Work-page calibration passed the provisional check. Return here and choose Use gaze, or keep pointer mode.');
   }catch(error){if(ticket===generation){await hide();reset();void backend.pointer();status(error.message);}}
   finally{if(ticket===generation)await hide();}
  },
  async enable(){
   if(!calibration)throw new Error('Calibrate the work page first.');
   await backend.source('gaze');phase='tracking';notify();
   status('Gaze candidates enabled. Return to the SAGE work tab. Stop vision or Use pointer input to stop using gaze.');
  },
  pointer(){if(phase==='tracking')phase='ready';notify();},
  async receive(result,capturedAt){
   if(phase!=='tracking'||busy||now()-lastSend<250)return;
   busy=true;lastSend=now();const ticket=generation;
   try{
    const context=await backend.context();
    if(ticket!==generation||phase!=='tracking')return;
    if(context.frameKey!==calibration.geometry){reset();await backend.pointer();status('Work page/window changed. Pointer mode restored; calibrate again.');return;}
    const sample=projectSample({result,capturedAt,now:now(),geometry:context.frameKey,calibration,validation,width:context.width,height:context.height});
    await backend.sample({contextId:context.contextId,capturedAt,valid:sample.valid,pointCss:sample.pointCss});
   }catch{if(ticket===generation)await backend.sample({valid:false,capturedAt}).catch(()=>{});}
   finally{busy=false;}
  },
  stop(){reset();void hide();},
 };
}
