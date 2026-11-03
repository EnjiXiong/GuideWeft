// Main-thread canvas readout clock, not a physical camera exposure clock.
// Only the matching in-flight frame may complete an inference request.
export function createFrameLedger(){
 let sequence=0,pending=null,counts,latencies;
 const reset=()=>{pending=null;counts={paired:0,mismatched:0,stale:0,clockDiscontinuities:0};latencies=[];};
 reset();
 return {
  reset,
  issue({epochMs,monotonicMs,mediaTimeSeconds,videoFrameId}){
   if(pending)throw new Error('A gaze frame is already in flight.');
   if(![epochMs,monotonicMs,mediaTimeSeconds,videoFrameId].every(Number.isFinite))throw new Error('Invalid video frame clock.');
   pending={sequence:++sequence,epochMs,monotonicMs,mediaTimeSeconds,videoFrameId,basis:'canvas-readout'};
   return {...pending};
  },
  complete(stamp,{epochMs,monotonicMs}){
   if(!pending||!stamp||Object.keys(pending).some(k=>stamp[k]!==pending[k])){counts.mismatched++;return {matched:false};}
   const elapsedMs=monotonicMs-pending.monotonicMs,wallMs=epochMs-pending.epochMs;
   pending=null;counts.paired++;
   const discontinuity=!Number.isFinite(wallMs)||!Number.isFinite(elapsedMs)||Math.abs(wallMs-elapsedMs)>250;
   const fresh=!discontinuity&&elapsedMs>=0&&elapsedMs<=1000;
   if(discontinuity)counts.clockDiscontinuities++;
   if(!fresh)counts.stale++;
   if(fresh){latencies.push(elapsedMs);if(latencies.length>4096)latencies.shift();}
   return {matched:true,fresh,elapsedMs};
  },
  summary(){
   const a=latencies.slice().sort((x,y)=>x-y),pick=p=>a.length?a[Math.max(0,Math.ceil(p*a.length)-1)]:null;
   return {...counts,basis:'canvas-readout-to-result',sourceExposureTimeKnown:false,
    scope:'camera session since Start; includes frames outside target intervals',
    medianMs:pick(.5),p90Ms:pick(.9),latencySamples:a.length,latencyWindowMaxFrames:4096};
  },
 };
}
