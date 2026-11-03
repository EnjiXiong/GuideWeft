import test from 'node:test';
import assert from 'node:assert/strict';
import {CALIBRATION_TARGETS,VALIDATION_TARGETS,LEGACY_VALIDATION_TARGETS,fitCalibration,validateSession,projectSample,chooseRegion,usableFrame,transform,frameReason} from '../src/gaze-contract.mjs';
const samples=CALIBRATION_TARGETS.map(target=>({raw:target,target}));
const calibration=fitCalibration(samples,'viewport-1');
const validation=validateSession(VALIDATION_TARGETS.map(target=>({raw:target,target})),calibration,1000,800);
const args={result:{normPog:[0,0],gazeState:'open',facialLandmarks:[true]},capturedAt:10000,now:10000,
  geometry:'viewport-1',calibration,validation,width:1000,height:800};
test('held-out targets differ from all calibration targets',()=>{
  assert.ok(VALIDATION_TARGETS.every(t=>!CALIBRATION_TARGETS.some(c=>c[0]===t[0]&&c[1]===t[1])));
});
test('center coordinates map to viewport CSS pixels, not device pixels',()=>{
  const p=projectSample(args);assert.equal(p.valid,true);assert.ok(Math.hypot(p.pointCss[0]-500,p.pointCss[1]-400)<1e-9);
});
test('new validation targets are frozen separately from prior development targets',()=>{
 assert.ok(VALIDATION_TARGETS.every(t=>!LEGACY_VALIDATION_TARGETS.some(c=>c[0]===t[0]&&c[1]===t[1])));
});
test('QR recovers coupled, inverted axes and offsets in a non-square CSS viewport',()=>{
 const raw=([x,y])=>[.12+.17*x+.04*y,-.06-.03*x-.22*y];
 const cal=fitCalibration(CALIBRATION_TARGETS.map(target=>({raw:raw(target),target})),'mixed');
 const v=validateSession(VALIDATION_TARGETS.map(target=>({raw:raw(target),target})),cal,2494,1321);
 assert.ok(v.radiusPx<1e-8);
 const p=projectSample({...args,result:{...args.result,normPog:raw([.2,-.3])},geometry:'mixed',calibration:cal,validation:v,width:2494,height:1321});
 assert.ok(Math.hypot(p.pointCss[0]-.7*2494,p.pointCss[1]-.2*1321)<1e-8);
});
test('centered QR handles small full-rank ranges without cancellation',()=>{
 const points=CALIBRATION_TARGETS.map(target=>({target,raw:[.15+1e-6*target[0],-.12+2e-6*target[1]]}));
 const cal=fitCalibration(points,'small');
 for(const s of points)assert.ok(Math.hypot(...transform(cal,s.raw).map((v,i)=>v-s.target[i]))<1e-8);
 assert.ok(cal.diagnostics.conditionNumber<2);
});
test('nearly collinear predictions are rejected despite variation along both axes',()=>{
 const points=CALIBRATION_TARGETS.map(([x,y])=>({target:[x,y],raw:[x,.2*x+1e-6*y]}));
 assert.throws(()=>fitCalibration(points,'line'),/ill-conditioned/);
});
test('accurate target medians cannot hide frame jitter from the AOI radius or gate',()=>{
 const checks=VALIDATION_TARGETS.map(target=>({raw:target,target,samples:Array.from({length:8},(_,i)=>[target[0]+(i%2?.2:-.2),target[1]])}));
 const v=validateSession(checks,calibration,1000,800);
 assert.ok(v.targetMedianRadiusPx<1e-9);assert.ok(Math.abs(v.frameRadiusPx-200)<1e-8);
 assert.equal(v.passed,false);assert.ok(v.radiusPx>150);
});
test('invalid reasons distinguish acquisition, eye state, clipping and numeric failure',()=>{
 assert.equal(frameReason({...args.result,facialLandmarks:[]}),'no-face');
 assert.equal(frameReason({...args.result,gazeState:'closed'}),'eyes-closed');
 assert.equal(frameReason({...args.result,normPog:[.5,0]}),'clipped-prediction');
 assert.equal(frameReason({...args.result,normPog:[NaN,0]}),'nonfinite-prediction');
});
test('no-face placeholder and closed eyes never become a center fixation',()=>{
  assert.equal(usableFrame({...args.result,facialLandmarks:[]}),false);
  assert.equal(usableFrame({...args.result,gazeState:'closed'}),false);
});
test('clipped and nonfinite upstream coordinates are rejected',()=>{
  for(const normPog of [[.5,0],[0,-.5],[NaN,0],[Infinity,0]])assert.equal(usableFrame({...args.result,normPog}),false);
});
test('stale, future and absent timestamps abstain',()=>{
  for(const capturedAt of [8000,10200,undefined])assert.equal(projectSample({...args,capturedAt}).reason,'stale-frame');
});
test('camera/window/zoom geometry changes invalidate a calibration',()=>{
  assert.equal(projectSample({...args,geometry:'viewport-2'}).reason,'geometry-changed');
});
test('unvalidated and failed calibrations never highlight',()=>{
  assert.equal(projectSample({...args,validation:null}).valid,false);
  assert.equal(projectSample({...args,validation:{...validation,passed:false}}).valid,false);
});
test('constant prediction calibration is rejected, not made falsely precise',()=>{
  assert.throws(()=>fitCalibration(samples.map(s=>({...s,raw:[0,0]})),'viewport-1'),/variation/);
});
test('affine mapping can move a prediction outside the viewport; do not clamp it',()=>{
  const c={...calibration,matrix:[[1,0,1],[0,1,0]]};
  assert.equal(projectSample({...args,calibration:c}).reason,'outside-viewport');
});
test('region assignment abstains when validation error overlaps a boundary or two regions',()=>{
  const sample={...projectSample(args),radiusPx:30};
  const broad={id:'form',x:350,y:250,width:300,height:300};
  assert.equal(chooseRegion(sample,[broad]),'form');
  assert.equal(chooseRegion(sample,[{...broad,x:490}]),null);
  assert.equal(chooseRegion(sample,[broad,{...broad,id:'overlap'}]),null);
});
