// Deterministic numerical replay. No camera, neural inference or private files.
import {build} from 'esbuild';
import {mkdir,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {createWorkPage} from '../src/work-page.mjs';
import {CALIBRATION_TARGETS,VALIDATION_TARGETS} from '../src/gaze-contract.mjs';
import {SAMPLING_POLICY} from '../src/calibration-sampling.mjs';
process.chdir(fileURLToPath(new URL('..',import.meta.url)));
const built=await build({entryPoints:['vendor/WebEyeTrack/js/src/utils/filter.ts'],bundle:true,
  platform:'node',format:'esm',write:false,target:'es2022'});
const {KalmanFilter2D}=await import('data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].text).toString('base64'));
const stepFilter=new KalmanFilter2D();for(let i=0;i<80;i++)stepFilter.step([0,0]);
const step=[];for(let i=1;i<=20;i++){const output=stepFilter.step([.2,.2]);step.push({step:i,responseRatio:output[0]/.2});}
assert.ok(step[7].responseRatio>1.1&&step[7].responseRatio<1.2);

async function simulate({id,fps=9.1,noise=0,sourceLoss=false}) {
  let clock=100000,nextFrame=clock+1000/fps,shownAt=clock,target=[0,0],previous=[0,0],count=0,frames=[],summary;
  let frameIndex=0,source='pointer',bound=false;
  const filter=new KalmanFilter2D();for(let i=0;i<80;i++)filter.step([.03,-.02]);
  const model=([x,y])=>[.03+.30*x+.06*y,-.02-.04*x+.26*y];
  const backend={pointer:async()=>{source='pointer';},source:async v=>{source=v;},
    context:async()=>({contextId:'synthetic',frameKey:'synthetic',width:2494,height:1321}),
    target:async(_,point)=>{if(point){previous=target;target=point.map(x=>x-.5);shownAt=clock;count++;}return {shown:!!point};},
    calibrate:async()=>{bound=true;},sample:async()=>{}};
  const work=createWorkPage({backend,now:()=>clock,history:()=>frames,status(){},onChange(){},onSummary:s=>{summary=s;},
    sleep:async ms=>{
      const end=clock+ms;
      while(nextFrame<=end){
        frameIndex++;const raw=model(nextFrame-shownAt<200?previous:target).map((v,i)=>v+noise*Math.sin(frameIndex*1.73+i*2.11));
        const filtered=filter.step(raw),lost=sourceLoss&&count===3;
        const clipped=filtered.some(v=>v<=-.5||v>=.5);
        frames.push({at:nextFrame,raw:lost||clipped?null:filtered,unfiltered:raw,reason:lost?'no-face':clipped?'clipped-prediction':null});
        nextFrame+=1000/fps;
      }
      clock=end;frames=frames.filter(s=>clock-s.at<=10000);
    }});
  await work.calibrate();assert.equal(source,'pointer');assert.equal(bound,summary.passedProvisionalGate);
  return {id,fps,noise,sourceLoss,summary};
}
const cases=[];
for(const config of [{id:'ideal-step'},{id:'deterministic-jitter',noise:.004},{id:'low-frame-rate',fps:3},{id:'source-loss',sourceLoss:true}])cases.push(await simulate(config));
const ideal=cases[0].summary.pairedComparisons;
assert.ok(ideal.every(v=>v.available));
assert.ok(ideal.find(v=>v.id==='settled-unfiltered-v2').p90ErrorCssPx<1e-7);
// The longer window need not improve the worst individual-frame error. Retain
// that result rather than assert a benefit from a selected synthetic scenario.
assert.equal(cases[2].summary.passedProvisionalGate,false);assert.equal(cases[3].summary.passedProvisionalGate,false);
const record={scope:'Synthetic predictions through the unchanged pinned filter; no human accuracy or latency measurement.',
  upstreamRevision:'75fbd2f5f784f2eb3a39675a8dcbf1b01c697f1c',policy:SAMPLING_POLICY,
  fitTargets:CALIBRATION_TARGETS,validationTargets:VALIDATION_TARGETS,
  notes:['200 ms synthetic gaze transition; ideal affine raw predictor plus deterministic optional jitter.',
    'Legacy is an early-window diagnostic on the same longer target dwell, not an end-to-end replay of the historical protocol.',
    'All variants use the same QR solver and acceptance limit; elapsed time is simulated, not wall-clock processing latency.'],
  stepResponse:step,cases};
await mkdir('artifacts',{recursive:true});await writeFile('artifacts/calibration-diagnostics.json',JSON.stringify(record,null,2)+'\n');
console.log(JSON.stringify({scope:record.scope,step6:step[5],step8:step[7],cases:cases.map(c=>({id:c.id,
  passed:c.summary.passedProvisionalGate,elapsedSimulatedMs:c.summary.elapsedMs,reason:c.summary.reason,
  variants:c.summary.pairedComparisons.map(v=>({id:v.id,available:v.available,radiusCssPx:v.p90ErrorCssPx,
    targetMedianMaxCssPx:v.targetMedianMaxErrorCssPx,trainingRmsCssPx:v.trainingRmsCssPx}))}))},null,2));
