import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkPage} from '../src/work-page.mjs';
function fixture(){
 let clock=100000,point=null,started=0,source='pointer',frameKey='work-frame',bound=null;
 const emitted=[],shown=[],notes=[];
 const backend={pointer:async()=>{source='pointer';},source:async s=>{source=s;},
  context:async()=>({contextId:'context',frameKey,width:1000,height:800}),
  target:async(id,p)=>{point=p;started=clock;if(p)shown.push(p);return {shown:!!p};},
  calibrate:async(c,q)=>{bound={c,q};},sample:async value=>{emitted.push(value);return {accepted:true};}};
 const work=createWorkPage({backend,now:()=>clock,sleep:async ms=>{clock+=ms;},status:s=>notes.push(s),onChange(){},
  history:()=>clock-started>=1000&&point?Array.from({length:4},(_,i)=>({at:started+700+i*50,raw:point.map(x=>x-.5)})):[]});
 return {work,emitted,shown,notes,source:()=>source,bound:()=>bound,advance:ms=>{clock+=ms;},now:()=>clock,setFrame:k=>{frameKey=k;}};
}
test('synthetic target calibration binds the work viewport and waits for explicit gaze enable',async()=>{
 const f=fixture();await f.work.calibrate();
 assert.equal(f.shown.length,14);assert.equal(f.work.phase(),'ready');assert.equal(f.source(),'pointer');
 assert.equal(f.bound().q.validationTargets,5);assert.ok(f.bound().q.p90CssPx<1e-9);
 await f.work.enable();assert.equal(f.source(),'gaze');
 await f.work.receive({gazeState:'open',facialLandmarks:[true],normPog:[0,0]},f.now());
 assert.equal(f.emitted.length,1);assert.deepEqual(f.emitted[0].pointCss,[500,400]);
 assert.equal(f.emitted[0].valid,true);f.work.stop();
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
