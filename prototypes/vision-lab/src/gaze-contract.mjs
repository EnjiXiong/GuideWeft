// Only the local lab's calibrated viewport is supported. These are engineering
// guards, not estimates of intent or confidence probabilities.
export const CALIBRATION_TARGETS = [.12, .5, .88].flatMap(y => [.12, .5, .88].map(x => [x - .5, y - .5]));
export const VALIDATION_TARGETS = [[-.25,-.25],[.25,-.25],[-.25,.25],[.25,.25],[.08,-.08]];
export const finitePoint = p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
export function usableFrame(r) {
  return r?.gazeState === 'open' && r?.facialLandmarks?.length > 0 && finitePoint(r.normPog)
    // Upstream clips at the border: a clipped prediction is not evidence of a border fixation.
    && r.normPog.every(v => v > -.5 && v < .5);
}
function solve(a, b) {
  const m = a.map((row, i) => [...row, b[i]]);
  for (let i=0; i<3; i++) {
    let p=i;
    for (let j=i+1;j<3;j++) if(Math.abs(m[j][i]) > Math.abs(m[p][i])) p=j;
    if (Math.abs(m[p][i]) < 1e-9) throw new Error('Calibration predictions have insufficient spatial variation.');
    [m[i],m[p]]=[m[p],m[i]];
    const d=m[i][i]; for(let k=i;k<4;k++) m[i][k]/=d;
    for(let j=0;j<3;j++) if(j!==i) {const c=m[j][i]; for(let k=i;k<4;k++) m[j][k]-=c*m[i][k];}
  }
  return m.map(row=>row[3]);
}
export function fitCalibration(samples, geometry) {
  if(samples.length < 6 || !geometry || samples.some(s=>!finitePoint(s.raw)||!finitePoint(s.target)))
    throw new Error('At least six valid calibration targets and a geometry identity are required.');
  const x=samples.map(s=>[...s.raw,1]);
  const xtx=[0,1,2].map(i=>[0,1,2].map(j=>x.reduce((s,r)=>s+r[i]*r[j],0)));
  const matrix=[0,1].map(axis=>solve(xtx,[0,1,2].map(i=>x.reduce((sum,r,n)=>sum+r[i]*samples[n].target[axis],0))));
  return { matrix, geometry };
}
export const transform = (cal, p) => cal.matrix.map(row=>row[0]*p[0]+row[1]*p[1]+row[2]);
export function validateSession(samples, cal, width, height) {
  if(samples.length < 5 || samples.some(s=>!finitePoint(s.raw)||!finitePoint(s.target)))
    throw new Error('Five separate held-out targets are required.');
  const errors=samples.map(s=>{const p=transform(cal,s.raw);return Math.hypot((p[0]-s.target[0])*width,(p[1]-s.target[1])*height);}).sort((a,b)=>a-b);
  const radiusPx=errors[Math.ceil(.9*errors.length)-1];
  // A provisional coarse-region gate; must be replaced by evidence from multiple sessions.
  return { radiusPx, medianPx:errors[Math.floor(errors.length/2)], n:samples.length,
    passed: radiusPx/Math.hypot(width,height) <= .12, geometry:cal.geometry,
    scope:'within-session target check; not a cross-person or cross-domain result' };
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
