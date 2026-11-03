import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkPage} from '../src/work-page.mjs';
function fixture({validationShift=0,gain=1,jitter=0}={}){
 let clock=100000,point=null,started=0,source='pointer',frameKey='work-frame',bound=null;
 const emitted=[],shown=[],notes=[],summaries=[];
 const backend={pointer:async()=>{source='pointer';},source:async s=>{source=s;},
  context:async()=>({contextId:'context',frameKey,width:1000,height:800}),
  target:async(id,p)=>{point=p;started=clock;if(p)shown.push(p);return {shown:!!p};},
  calibrate:async(c,q)=>{bound={c,q};},sample:async value=>{emitted.push(value);return {accepted:true};}};
 const work=createWorkPage({backend,now:()=>clock,sleep:async ms=>{clock+=ms;},status:s=>notes.push(s),onChange(){},onSummary:s=>summaries.push(s),
  history:()=>point?Array.from({length:Math.floor((clock-started)/100)},(_,i)=>{
    const raw=point.map(x=>gain*(x-.5+(shown.length>9?validationShift:0))+(i%2?jitter:-jitter));
    return {at:started+100+i*100,raw,unfiltered:raw};
  }):[]});
 return {work,backend,emitted,shown,notes,summaries,source:()=>source,bound:()=>bound,advance:ms=>{clock+=ms;},now:()=>clock,setFrame:k=>{frameKey=k;}};
}
test('synthetic target calibration binds the work viewport and waits for explicit gaze enable',async()=>{
 const f=fixture();await f.work.calibrate();
 assert.equal(f.shown.length,14);assert.equal(f.work.phase(),'ready');assert.equal(f.source(),'pointer');
 assert.equal(f.bound().q.validationTargets,5);assert.ok(f.bound().q.p90CssPx<1e-9);
 assert.equal(f.summaries.length,1);assert.equal(f.summaries[0].passedProvisionalGate,true);
 assert.equal(f.summaries[0].calibrationTargets,9);assert.equal(f.summaries[0].validationTargets,5);
 await f.work.enable();assert.equal(f.source(),'gaze');
 await f.work.receive({gazeState:'open',facialLandmarks:[true],normPog:[0,0]},f.now());
 assert.equal(f.emitted.length,1);assert.ok(Math.hypot(f.emitted[0].pointCss[0]-500,f.emitted[0].pointCss[1]-400)<1e-9);
 assert.equal(f.emitted[0].valid,true);f.work.stop();
});
test('paired summaries compare stages without exporting coordinates or automatically choosing another variant',async()=>{
 const f=fixture();await f.work.calibrate();const s=f.summaries[0];
 assert.equal(s.samplingPolicy.id,'settled-filtered-v2');assert.equal(s.targetQuality.length,14);
 assert.ok(s.targetQuality.every(t=>t.samples===8&&t.spanMs>=650));
 assert.equal(s.pairedComparisons.length,3);assert.ok(s.pairedComparisons.every(v=>v.available));
 assert.ok(s.mapping.conditionNumber<2);assert.ok(s.mapping.trainingRmsCssPx<1e-8);
 assert.ok(!/"(?:raw|rawSamples|samples|matrix|pointCss)":\[/.test(JSON.stringify(s)));
 assert.equal(f.source(),'pointer');
});
test('excessive mapped sample dispersion cannot pass on good target medians alone',async()=>{
 const f=fixture({gain:.2,jitter:.04});await f.work.calibrate();
 assert.equal(f.work.ready(),false);assert.equal(f.bound(),null);
 assert.equal(f.summaries[0].mapping.samplingPassed,false);
 assert.ok(f.summaries[0].targetMedianMaxErrorCssPx<1e-8);
 assert.ok(f.summaries[0].p90ErrorCssPx>200);
 assert.match(f.summaries[0].reason,/Held-out|dispersed/);
});
test('pointer transport failure returns to idle and retains failure evidence',async()=>{
 const f=fixture();f.backend.pointer=async()=>{throw new Error('offline');};
 await f.work.calibrate();assert.equal(f.work.phase(),'off');assert.equal(f.summaries[0].reason,'offline');
});
test('Stop during an awaited context prevents late target display',async()=>{
 const f=fixture();let release;f.backend.context=()=>new Promise(r=>{release=r;});
 const job=f.work.calibrate();await new Promise(r=>setImmediate(r));f.work.stop();
 release({contextId:'late',frameKey:'work-frame',width:1000,height:800});await job;
 assert.equal(f.shown.length,0);assert.equal(f.work.phase(),'off');assert.equal(f.summaries.length,0);
});
test('Stop during gaze-enable cannot reactivate tracking',async()=>{
 const f=fixture();await f.work.calibrate();let release;
 f.backend.source=()=>new Promise(r=>{release=r;});const job=f.work.enable();f.work.stop();release();await job;
 assert.equal(f.work.phase(),'off');assert.equal(f.source(),'pointer');
});
test('failed held-out calibration retains numerical evidence without enabling gaze',async()=>{
 const f=fixture({validationShift:.2});await f.work.calibrate();
 assert.equal(f.work.ready(),false);assert.equal(f.source(),'pointer');assert.equal(f.bound(),null);
 assert.equal(f.summaries.length,1);const s=f.summaries[0];
 assert.equal(s.passedProvisionalGate,false);assert.equal(s.validationTargets,5);assert.equal(s.calibrationTargets,9);
 assert.ok(s.p90ErrorCssPx>200);assert.ok(s.elapsedMs>=14000);assert.match(s.reason,/Held-out/);
 assert.equal('raw' in s,false);assert.equal('matrix' in s,false);
});
test('a changed work viewport disables gaze instead of moving its old calibration',async()=>{
 const f=fixture();await f.work.calibrate();await f.work.enable();f.setFrame('other-window');
 await f.work.receive({gazeState:'open',facialLandmarks:[true],normPog:[0,0]},f.now());
 assert.equal(f.source(),'pointer');assert.equal(f.work.phase(),'off');assert.equal(f.emitted.length,0);
});
test('no-face samples produce an explicit abstention and Stop blocks later samples',async()=>{
 const f=fixture();await f.work.calibrate();await f.work.enable();
 await f.work.receive({gazeState:'closed',facialLandmarks:[],normPog:[0,0]},f.now());
 assert.equal(f.emitted[0].valid,false);f.work.stop();f.advance(1000);
 await f.work.receive({gazeState:'open',facialLandmarks:[true],normPog:[0,0]},f.now());
 assert.equal(f.emitted.length,1);
});

test('aggregate preparation uses six anchors, no point pass gate, and only the coverage transport',async()=>{
 const f=fixture();const original=f.backend.context;let coverageBound=0,coverageSamples=[];
 f.backend.context=async()=>({...await original(),mappingKey:'physical-geometry'});
 f.backend.calibrateCoverage=async()=>{coverageBound++;};
 f.backend.coverageSample=async v=>{coverageSamples.push(v);};
 await f.work.calibrate({coverageOnly:true});
 assert.equal(f.shown.length,6);assert.equal(coverageBound,1);assert.equal(f.bound(),null);
 assert.equal(f.summaries[0].regionUtilityValidated,false);assert.equal(f.summaries[0].validationTargets,0);
 assert.equal(f.source(),'pointer');await f.work.enable();assert.equal(f.source(),'coverage');
 f.setFrame('another-tab-same-geometry');
 await f.work.receive({gazeState:'open',facialLandmarks:[true],normPog:[0,0]},f.now());
 assert.equal(coverageSamples.length,1);assert.equal(coverageSamples[0].valid,true);assert.equal(f.emitted.length,0);
 f.backend.context=async()=>({...await original(),mappingKey:'moved-camera-window'});f.advance(300);
 await f.work.receive({gazeState:'open',facialLandmarks:[true],normPog:[0,0]},f.now());
 assert.equal(f.source(),'pointer');assert.equal(f.work.phase(),'off');
});
