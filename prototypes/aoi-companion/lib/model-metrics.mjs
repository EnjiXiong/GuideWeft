// Aggregate session counters only. No prompts, outputs, credentials or URLs.
export function createModelMetrics() {
  const calls={intent:0,guidance:0,repair:0,factCheck:0};
  return {begin(kind){if(!(kind in calls))throw Error('Unknown model-call kind');calls[kind]++;},
    state(){return {...calls,total:Object.values(calls).reduce((a,b)=>a+b,0)};}};
}
