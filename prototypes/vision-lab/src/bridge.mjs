// Only coarse provider status crosses this connection. Camera frames and raw
// gaze predictions are not sent by the lab's calibration-only UI.
export function createBridge({enabled,onDisconnect,onState}){
 const token=enabled?(location.hash.slice(1)||sessionStorage.getItem('sage-vision-token')||''):'';
 if(enabled){if(token)sessionStorage.setItem('sage-vision-token',token);history.replaceState(null,'',location.pathname);}
 let sessionId=null,sequence=0,queue=Promise.resolve(),heartbeatBusy=false,epoch=0;
 async function api(path,body){
  const r=await fetch('/api/vision/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-Sage-Token':token},body:JSON.stringify(body)});
  const d=await r.json();if(!r.ok)throw new Error(d.error||'SAGE connection unavailable.');return d;
 }
 function lost(id){if(id!==sessionId)return;sessionId=null;epoch++;onDisconnect();}
 const timer=enabled?setInterval(async()=>{
  const id=sessionId;if(!id||heartbeatBusy)return;heartbeatBusy=true;
  try{onState(await api('heartbeat',{sessionId:id}));}catch{lost(id);}finally{heartbeatBusy=false;}
 },1000):null;
 return {
  async begin(){
   if(!enabled)return;
   const ticket=++epoch;sessionId=null;
   const result=await api('start',{});
   if(ticket!==epoch){
    await api('report',{sessionId:result.sessionId,sequence:0,stage:'stopped'}).catch(()=>{});
    throw new Error('Vision start was cancelled.');
   }
   sessionId=result.sessionId;sequence=0;onState(result.vision);
  },
  report(stage){
   if(!enabled||!sessionId)return Promise.resolve();
   const id=sessionId,body={sessionId:id,sequence:sequence++,stage};
   const run=queue.then(()=>api('report',body));queue=run.catch(()=>{});
   return run.then(s=>{if(id===sessionId)onState(s);if(stage==='stopped'&&id===sessionId)sessionId=null;},e=>{lost(id);throw e;});
  },
  async pointer(){if(enabled)onState(await api('source',{source:'pointer'}));},
  async source(source){if(enabled)onState(await api('source',{source}));},
  async context(){return api('context',{sessionId});},
  async target(contextId,point){return api('target',{sessionId,contextId,point});},
  async calibrate(context,quality){return api('calibration',{sessionId,contextId:context.contextId,frameKey:context.frameKey,quality});},
  async calibrateCoverage(context){return api('coverage/calibration',{sessionId,contextId:context.contextId,mappingKey:context.mappingKey,anchorCount:6});},
  async coverageSample(value){return api('coverage/sample',{sessionId,...value});},
  async sample(value){return api('sample',{sessionId,...value});},
  disconnect(){sessionId=null;epoch++;},
  cancelPending(){epoch++;},
  close(){clearInterval(timer);sessionId=null;epoch++;},
 };
}
