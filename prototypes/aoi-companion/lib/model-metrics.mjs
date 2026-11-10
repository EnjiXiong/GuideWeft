import {safeGuidanceReceipt} from './guidance-diagnostics.mjs';
import {safeFactCheckReceipt} from './fact-check-diagnostics.mjs';
// Host-session counters count runtime-accepted model-call attempts, not proven
// provider HTTP sends or billed calls. Diagnostic events do not increment them.
// Bounded, strictly value-free diagnostic rings.
// No prompts, outputs, credentials or URLs.
export function createModelMetrics() {
  const calls={intent:0,guidance:0,repair:0,factCheck:0};
  let receipts=[],guidanceReceipts=[],requestSequence=0;
  return {nextGuidanceRequest(){return ++requestSequence;},
    recordGuidance(receipt){guidanceReceipts=[...guidanceReceipts,safeGuidanceReceipt(receipt)].slice(-64);},
    guidanceDiagnostics(){return structuredClone(guidanceReceipts);},
    recordFactCheck(receipt){receipts=[...receipts,safeFactCheckReceipt(receipt)].slice(-12);},
    factCheckDiagnostics(){return structuredClone(receipts);},
    begin(kind){if(!(kind in calls))throw Error('Unknown model-call kind');calls[kind]++;},
    state(){return {...calls,total:Object.values(calls).reduce((a,b)=>a+b,0)};}};
}
