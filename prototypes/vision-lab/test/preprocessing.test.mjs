import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {build} from 'esbuild';
import {patchMathPreprocessing,patchTrackerPreprocessing} from '../scripts/tracker-preprocessing.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
const temp=await mkdtemp(join(tmpdir(),'sage-input-contract-'));
let m;
try{
 await build({absWorkingDir:root,stdin:{contents:'export * from "./vendor/WebEyeTrack/js/src/utils/mathUtils.ts";export {default as Tracker} from "./vendor/WebEyeTrack/js/src/WebEyeTrack.ts";',resolveDir:root},
  bundle:true,platform:'node',format:'cjs',outfile:join(temp,'contract.cjs'),logLevel:'silent',
  plugins:[{name:'input-contract',setup(b){
   b.onLoad({filter:/\/mathUtils\.ts$/},async a=>({contents:patchMathPreprocessing(await readFile(a.path,'utf8')),loader:'ts'}));
   b.onLoad({filter:/\/WebEyeTrack\.ts$/},async a=>({contents:patchTrackerPreprocessing(await readFile(a.path,'utf8')),loader:'ts'}));
  }}]});
 m=createRequire(import.meta.url)(join(temp,'contract.cjs'));
}finally{await rm(temp,{recursive:true,force:true});}
globalThis.ImageData=class{constructor(w,h){this.width=w;this.height=h;this.data=new Uint8ClampedArray(w*h*4);}};
const fixtures=JSON.parse(await readFile(new URL('./fixtures/preprocessing/fixtures.json',import.meta.url),'utf8'));
const maxDiff=(a,b)=>Math.max(...a.flat(Infinity).map((v,i)=>Math.abs(v-b.flat(Infinity)[i])));

for(const [i,c] of fixtures.cases.entries())test('Python reference parity through prepareInput: '+c.name,async()=>{
 const matrix={rows:4,columns:4,data:c.columnMajor};
 assert.equal(maxDiff(m.translateMatrix(matrix).to2DArray(),c.matrix),0);
 const frame=new ImageData(c.width,c.height);
 for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)frame.data.set([(x*3+y)%256,(x+y*2)%256,((Math.floor(x/9)+Math.floor(y/7))%2)*255,255],4*(y*c.width+x));
 const tracker=new m.Tracker();tracker.latestGazeResult={faceOrigin3D:[0,0,c.z0]};
 const [patch,head,origin]=tracker.prepareInput(frame,{faceLandmarks:[c.landmarks.map(([x,y,z])=>({x,y,z}))],facialTransformationMatrixes:[matrix]});
 assert.ok(maxDiff(head,c.expected.head)<1e-12,'head-vector convention');
 assert.ok(maxDiff(origin,c.expected.origin)<1e-4,'origin in centimetres, including nonzero landmark depth');
 assert.equal(patch.width,512);assert.equal(patch.height,128);
 const expected=gunzipSync(await readFile(new URL('./fixtures/preprocessing/patch-'+i+'.rgb.gz',import.meta.url)));
 let sum=0,max=0;
 for(let p=0;p<expected.length;p++){const d=Math.abs(patch.data[Math.floor(p/3)*4+p%3]-expected[p]);sum+=d;max=Math.max(max,d);}
 assert.ok(max<=1,'OpenCV RGB resampling differs by at most one uint8 level');
 assert.ok(sum/expected.length<.1,'mean RGB difference');
});
test('pinned SVD homography reproduces four projective corners without replacement',()=>{
 const src=[[14,20],[11,90],[130,120],[170,14]],dst=[[0,0],[0,512],[512,512],[512,0]];
 assert.ok(maxDiff(src.map(p=>m.applyHomography(m.computeHomography(src,dst),p)),dst)<1e-6);
});
test('eye-state gating uses camera pixel aspect ratio as the Python tracker does',async()=>{
 const c=fixtures.cases[0],landmarks=c.landmarks.map(([x,y,z])=>({x,y,z}));
 for(const ids of [[362,385,387,263,373,380],[133,158,160,33,144,153]]){
  const xy=[[.3,.4],[.35,.375],[.45,.375],[.5,.4],[.45,.425],[.35,.425]];
  ids.forEach((id,i)=>{landmarks[id]={...landmarks[id],x:xy[i][0],y:xy[i][1]};});
 }
 assert.ok(m.computeEAR(landmarks,'left')>.2);
 assert.ok(m.computeEAR(landmarks.map(p=>({...p,x:p.x*640,y:p.y*480})),'left')<.2);
 const tracker=new m.Tracker();
 tracker.faceLandmarkerClient.processFrame=async()=>({faceLandmarks:[landmarks],facialTransformationMatrixes:[{rows:4,columns:4,data:c.columnMajor}],faceBlendshapes:[]});
 tracker.blazeGaze.predict=()=>{throw new Error('A closed eye must not reach neural inference.');};
 assert.equal((await tracker.step(new ImageData(640,480),1000)).gazeState,'closed');
});
test('checked preprocessing patches reject source drift and double application',async()=>{
 const tracker=await readFile(new URL('../vendor/WebEyeTrack/js/src/WebEyeTrack.ts',import.meta.url),'utf8');
 const math=await readFile(new URL('../vendor/WebEyeTrack/js/src/utils/mathUtils.ts',import.meta.url),'utf8');
 assert.throws(()=>patchTrackerPreprocessing(patchTrackerPreprocessing(tracker)),/no longer matches/);
 assert.throws(()=>patchMathPreprocessing(patchMathPreprocessing(math)),/no longer matches/);
});
