import {finitePoint} from './gaze-contract.mjs';

// Frozen before the next human run. The old window is retained for paired
// diagnostics, never selected automatically because it happens to pass.
export const SAMPLING_POLICY = Object.freeze({id:'settled-filtered-v2',settleMs:1200,
  minSamples:8,minSpanMs:650,recentMs:1200,maxGapMs:250,maxLastAgeMs:300,timeoutMs:10000});
export const median = values => {
  const a=[...values].sort((a,b)=>a-b),i=Math.floor(a.length/2);
  return a.length%2?a[i]:(a[i-1]+a[i])/2;
};
export const center = rows => [0,1].map(axis=>median(rows.map(r=>r[axis])));
// Reproduce the historical upper median exactly for even-sized baseline sets.
export const legacyCenter = rows => [0,1].map(axis=>rows.map(r=>r[axis]).sort((a,b)=>a-b)[Math.floor(rows.length/2)]);
const p90 = a => [...a].sort((a,b)=>a-b)[Math.ceil(.9*a.length)-1];

export function selectTargetSamples(history,since,now,{legacy=false}={}) {
  // Invalid frames stay in the timeline: a blink/source loss breaks a run.
  // Deduplication and span checks prevent duplicate callbacks becoming a fit.
  const unique=new Map();
  for(const s of history)if(Number.isFinite(s.at)&&s.at>=since&&s.at<=now)unique.set(s.at,s);
  const frames=[...unique.values()].sort((a,b)=>a.at-b.at);
  const rejected={};
  for(const s of frames)if(s.reason)rejected[s.reason]=(rejected[s.reason]||0)+1;
  const settle=legacy?650:SAMPLING_POLICY.settleMs;
  const eligible=frames.filter(s=>s.at>=since+settle&&now-s.at<=(legacy?8500:SAMPLING_POLICY.recentMs));
  let rows=[];
  for(const s of eligible){
    if(s.reason||!finitePoint(s.raw)){if(!legacy)rows=[];continue;}
    if(!legacy&&rows.length&&s.at-rows.at(-1).at>SAMPLING_POLICY.maxGapMs)rows=[];
    rows.push(s);
  }
  if(!legacy){
    rows=rows.slice(-32);
    // Faster streams need more than eight frames to cover the minimum span.
    while(rows.length>SAMPLING_POLICY.minSamples&&rows.at(-1).at-rows[1].at>=SAMPLING_POLICY.minSpanMs)rows.shift();
  }
  const span=rows.length?rows.at(-1).at-rows[0].at:0;
  const ready=legacy?rows.length>=4:rows.length>=SAMPLING_POLICY.minSamples&&span>=SAMPLING_POLICY.minSpanMs&&now-rows.at(-1).at<=SAMPLING_POLICY.maxLastAgeMs;
  return {ready,rows,rejected,spanMs:span,waitMs:now-since};
}

export function summarizeTarget(selection,target,baseline=null) {
  const rows=selection.rows,raw=center(rows.map(s=>s.raw));
  const paired=rows.every(s=>finitePoint(s.unfiltered));
  const unfiltered=paired?center(rows.map(s=>s.unfiltered)):null;
  const spread=(key,c)=>c?p90(rows.map(s=>Math.hypot(s[key][0]-c[0],s[key][1]-c[1]))):null;
  return {raw,target,unfiltered,samples:rows.map(s=>s.raw),
    rawSamples:paired?rows.map(s=>s.unfiltered):null,baseline,
    diagnostics:{samples:rows.length,spanMs:selection.spanMs,waitMs:selection.waitMs,
      rejected:selection.rejected,filteredSpreadP90:spread('raw',raw),
      unfilteredSpreadP90:spread('unfiltered',unfiltered),
      pairedDifferenceMedian:paired?median(rows.map(s=>Math.hypot(s.raw[0]-s.unfiltered[0],s.raw[1]-s.unfiltered[1]))):null}};
}
