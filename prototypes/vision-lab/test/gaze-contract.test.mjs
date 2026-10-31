import test from 'node:test';
import assert from 'node:assert/strict';
import {CALIBRATION_TARGETS,VALIDATION_TARGETS,fitCalibration,validateSession,projectSample,chooseRegion,usableFrame} from '../src/gaze-contract.mjs';
const samples=CALIBRATION_TARGETS.map(target=>({raw:target,target}));
const calibration=fitCalibration(samples,'viewport-1');
const validation=validateSession(VALIDATION_TARGETS.map(target=>({raw:target,target})),calibration,1000,800);
const args={result:{normPog:[0,0],gazeState:'open',facialLandmarks:[true]},capturedAt:10000,now:10000,
  geometry:'viewport-1',calibration,validation,width:1000,height:800};
test('held-out targets differ from all calibration targets',()=>{
  assert.ok(VALIDATION_TARGETS.every(t=>!CALIBRATION_TARGETS.some(c=>c[0]===t[0]&&c[1]===t[1])));
});
test('center coordinates map to viewport CSS pixels, not device pixels',()=>{
  const p=projectSample(args);assert.equal(p.valid,true);assert.deepEqual(p.pointCss,[500,400]);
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
