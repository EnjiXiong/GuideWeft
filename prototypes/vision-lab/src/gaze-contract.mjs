// Only the local lab's calibrated viewport is supported. These are engineering
// guards, not estimates of intent or confidence probabilities.
export const CALIBRATION_TARGETS = [.12, .5, .88].flatMap(y => [.12, .5, .88].map(x => [x - .5, y - .5]));
export const LEGACY_VALIDATION_TARGETS = [[-.25,-.25],[.25,-.25],[-.25,.25],[.25,.25],[.08,-.08]];
// Frozen before testing the revised sampler; never selected using human errors.
export const VALIDATION_TARGETS = [[-.31,-.17],[.22,-.29],[-.19,.27],[.33,.19],[-.04,.11]];
export const finitePoint = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
export function frameReason(r) {
  if(!r?.facialLandmarks?.length)return 'no-face';
  if(r.gazeState!=='open')return 'eyes-closed';
  if(!finitePoint(r.normPog))return 'nonfinite-prediction';
  // Upstream clips at the border: a clipped prediction is not a border fixation.
  if(r.normPog.some(v=>v<=-.5||v>=.5))return 'clipped-prediction';
  return null;
}
export const usableFrame=r=>frameReason(r)===null;
export function fitCalibration(samples, geometry) {
  if(samples.length < 6 || !geometry || samples.some(s=>!finitePoint(s.raw)||!finitePoint(s.target)))
    throw new Error('At least six valid calibration targets and a geometry identity are required.');
  const n=samples.length,mean=[0,1].map(j=>samples.reduce((s,p)=>s+p.raw[j],0)/n);
  const scale=[0,1].map(j=>Math.sqrt(samples.reduce((s,p)=>s+(p.raw[j]-mean[j])**2,0)/n));
  if(scale.some(v=>!Number.isFinite(v)||v<=1e-12))throw new Error('Calibration predictions have insufficient spatial variation.');
  const columns=[0,1].map(j=>samples.map(p=>(p.raw[j]-mean[j])/scale[j]));columns.push(Array(n).fill(1));
  const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
  const rho=Math.min(1,Math.abs(dot(columns[0],columns[1])/n));
  const conditionNumber=Math.sqrt((1+rho)/(1-rho));
  // A numerical identifiability guard, not a probability of gaze accuracy.
  if(!Number.isFinite(conditionNumber)||conditionNumber>1000)throw new Error('Calibration predictions have insufficient independent spatial variation (ill-conditioned mapping).');
  // Centered/scaled, reorthogonalized QR avoids squaring the condition number
  // and avoids cancellation in the old uncentered normal equations.
  const q=[],r=Array.from({length:3},()=>[0,0,0]);
  for(let j=0;j<3;j++){
    let v=[...columns[j]];
    for(let pass=0;pass<2;pass++)for(let i=0;i<j;i++){
      const d=dot(q[i],v);r[i][j]+=d;v=v.map((a,k)=>a-d*q[i][k]);
    }
    r[j][j]=Math.sqrt(dot(v,v));
    if(r[j][j]<1e-10)throw new Error('Calibration predictions have insufficient spatial variation.');
    q.push(v.map(a=>a/r[j][j]));
  }
  const matrix=[0,1].map(axis=>{
    const b=q.map(c=>dot(c,samples.map(s=>s.target[axis]))),beta=[0,0,0];
    for(let i=2;i>=0;i--)beta[i]=(b[i]-beta.slice(i+1).reduce((sum,v,k)=>sum+r[i][i+1+k]*v,0))/r[i][i];
    return [beta[0]/scale[0],beta[1]/scale[1],beta[2]-beta[0]*mean[0]/scale[0]-beta[1]*mean[1]/scale[1]];
  });
  if(matrix.flat().some(v=>!Number.isFinite(v)))throw new Error('Nonfinite calibration mapping.');
  return {matrix,geometry,diagnostics:{conditionNumber,inputStd:scale}};
}
export const transform = (cal, p) => cal.matrix.map(row=>row[0]*p[0]+row[1]*p[1]+row[2]);
export function validateSession(samples, cal, width, height) {
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)throw new Error('Invalid validation viewport.');
  if(samples.length < 5 || samples.some(s=>!finitePoint(s.raw)||!finitePoint(s.target)))
    throw new Error('Five separate held-out targets are required.');
  const error=(raw,target)=>{const p=transform(cal,raw);return Math.hypot((p[0]-target[0])*width,(p[1]-target[1])*height);};
  const errors=samples.map(s=>error(s.raw,s.target)).sort((a,b)=>a-b);
  const targetMedianRadiusPx=errors[Math.ceil(.9*errors.length)-1];
  // Tracking uses individual frames, not a target's median. A perfect median
  // must not hide jitter and create an artificially zero AOI uncertainty radius.
  const frameRadiusPx=Math.max(...samples.map(s=>{
    const points=s.samples||[s.raw];
    if(!points.length||points.some(p=>!finitePoint(p)))throw new Error('Invalid validation frame samples.');
    const e=points.map(p=>error(p,s.target)).sort((a,b)=>a-b);return e[Math.ceil(.9*e.length)-1];
  }));
  const radiusPx=Math.max(targetMedianRadiusPx,frameRadiusPx);
  // A provisional coarse-region gate; must be replaced by evidence from multiple sessions.
  return { radiusPx,targetMedianRadiusPx,frameRadiusPx,medianPx:errors[Math.floor(errors.length/2)], n:samples.length,
    passed: radiusPx/Math.hypot(width,height) <= .12, geometry:cal.geometry,
    scope:'within-session target check; not a cross-person or cross-domain result' };
}
export function mappingDiagnostics(samples,cal,width,height) {
  const pixelDistance=(a,b)=>Math.hypot((a[0]-b[0])*width,(a[1]-b[1])*height);
  const residuals=samples.map(s=>pixelDistance(transform(cal,s.raw),s.target));
  const radii=samples.map(s=>{
    const distances=(s.samples||[s.raw]).map(p=>pixelDistance(transform(cal,p),transform(cal,s.raw))).sort((a,b)=>a-b);
    return distances[Math.ceil(.9*distances.length)-1];
  });
  const maxSpreadCssPx=Math.max(...radii);
  return {...cal.diagnostics,trainingRmsCssPx:Math.sqrt(residuals.reduce((sum,e)=>sum+e*e,0)/residuals.length),
    trainingMaxCssPx:Math.max(...residuals),maxTargetSpreadP90CssPx:maxSpreadCssPx,
    samplingPassed:maxSpreadCssPx<=.12*Math.hypot(width,height)};
}
export function projectSample({result,capturedAt,now=Date.now(),geometry,calibration,validation,width,height}) {
  if(!usableFrame(result)) return {valid:false,reason:'unusable-frame'};
  if(!Number.isFinite(capturedAt) || now-capturedAt>1000 || capturedAt>now+100) return {valid:false,reason:'stale-frame'};
  if(!calibration || !validation?.passed) return {valid:false,reason:'calibration-required'};
  if(calibration.geometry!==geometry || validation.geometry!==geometry) return {valid:false,reason:'geometry-changed'};
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0) return {valid:false,reason:'invalid-viewport'};
  const point=transform(calibration,result.normPog);
  if(!finitePoint(point)||point.some(v=>v<-.5||v>.5)) return {valid:false,reason:'outside-viewport'};
  return {valid:true,source:'gaze',coordinateSpace:'viewport-css-px',
    pointCss:[(point[0]+.5)*width,(point[1]+.5)*height],radiusPx:validation.radiusPx,capturedAt};
}
export function chooseRegion(sample, regions) {
  if(!sample.valid) return null;
  const [x,y]=sample.pointCss, r=sample.radiusPx;
  const matches=regions.filter(a=>x-r>=a.x && y-r>=a.y && x+r<=a.x+a.width && y+r<=a.y+a.height);
  return matches.length===1 ? matches[0].id : null;
}

export function projectCoverageSample({result,capturedAt,now=Date.now(),geometry,calibration,width,height}) {
  if(!usableFrame(result))return {valid:false,reason:'unusable-frame'};
  if(!Number.isFinite(capturedAt)||now-capturedAt>1000||capturedAt>now+100)return {valid:false,reason:'stale-frame'};
  if(!calibration||calibration.geometry!==geometry)return {valid:false,reason:'geometry-changed'};
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return {valid:false,reason:'invalid-viewport'};
  const point=transform(calibration,result.normPog);
  if(!finitePoint(point)||point.some(v=>v<-.5||v>=.5))return {valid:false,reason:'outside-viewport'};
  return {valid:true,pointCss:[(point[0]+.5)*width,(point[1]+.5)*height],capturedAt};
}
