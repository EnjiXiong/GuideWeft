// Session error is an engineering gate, not a probability of correctness.
export function gazeQualityReady(q) {
  return q?.kind === 'held-out-session' && q?.provisional === true
    && Number.isInteger(q.validationTargets) && q.validationTargets >= 5 && q.validationTargets <= 1000
    && Number.isFinite(q.p90CssPx) && q.p90CssPx >= 0
    && Number.isFinite(q.width) && q.width > 0 && q.width <= 16384
    && Number.isFinite(q.height) && q.height > 0 && q.height <= 16384
    && q.p90CssPx / Math.hypot(q.width, q.height) <= .12;
}
export function boundedGazeQuality(q) {
  return {kind:'held-out-session',provisional:true,validationTargets:q.validationTargets,
    p90CssPx:q.p90CssPx,width:q.width,height:q.height};
}
