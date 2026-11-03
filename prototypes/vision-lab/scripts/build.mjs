import { build } from 'esbuild';
import { cp, mkdir, readFile,writeFile,readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import {patchMathPreprocessing,patchTrackerPreprocessing} from './tracker-preprocessing.mjs';
import {patchTrackerDiagnostics} from './tracker-diagnostics.mjs';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const integrated=process.argv.includes('--integrated'),base=integrated?'/vision':'',target='../aoi-companion/vision-assets';
await mkdir('public/vendor/mediapipe', { recursive: true });
await cp('vendor/WebEyeTrack/js/examples/minimal-example/public/web', 'public/web', { recursive: true });
await cp('node_modules/@mediapipe/tasks-vision/wasm', 'public/vendor/mediapipe/wasm', { recursive: true });
await cp('vendor/WebEyeTrack/python/webeyetrack/model_weights/face_landmarker_v2_with_blendshapes.task', 'public/vendor/mediapipe/face_landmarker.task');
let html=await readFile('src/index.html','utf8');
if(integrated)html=html.replaceAll('href="/style.css"','href="/vision/style.css"').replaceAll('src="/app.js"','src="/vision/app.js"');
await writeFile('public/index.html',html);
await cp('src/style.css', 'public/style.css');
const localFaceAssets = {
  name: 'local-face-assets',
  setup(b) {
    b.onLoad({filter:/\/WebEyeTrack\.ts$/},async args=>({
      contents:patchTrackerDiagnostics(patchTrackerPreprocessing(await readFile(args.path,'utf8'))),loader:'ts'
    }));
    b.onLoad({filter:/\/mathUtils\.ts$/},async args=>({contents:patchMathPreprocessing(await readFile(args.path,'utf8')),loader:'ts'}));
    b.onLoad({ filter: /FaceLandmarkerClient\.ts$/ }, async args => {
      let contents = await readFile(args.path, 'utf8');
      const replacements = [
        ['https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.3/wasm', base+'/vendor/mediapipe/wasm'],
        ['https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task', base+'/vendor/mediapipe/face_landmarker.task'],
        ['delegate: "GPU"', 'delegate: "CPU"'],
      ];
      for (const [from, to] of replacements) {
        if (!contents.includes(from)) throw new Error('Pinned upstream patch no longer matches: ' + from);
        contents = contents.replace(from, to);
      }
      return { contents, loader: 'ts' };
    });
  },
};
await build({ entryPoints: ['src/app.mjs'], outdir: 'public',
  bundle: true, format: 'esm', target: 'es2022', minify: true, logLevel: 'info',define:{__SAGE_INTEGRATED__:JSON.stringify(integrated)} });
// MediaPipe 0.10.18 loads its local WASM glue through importScripts, which needs
// a classic worker even though our source uses ECMAScript imports.
await build({ entryPoints: ['src/worker.mjs'], outdir: 'public',
  bundle: true, format: 'iife', target: 'es2022', minify: true,
  plugins: [localFaceAssets], logLevel: 'info' });
await cp('vendor/WebEyeTrack/LICENSE','public/WebEyeTrack-LICENSE.txt');
if(integrated){
 const types={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css',json:'application/json',wasm:'application/wasm',txt:'text/plain; charset=utf-8'};
 const manifest={};
 async function walk(dir=''){
  for(const entry of await readdir('public/'+dir,{withFileTypes:true})){
   const name=dir+entry.name;
   if(entry.isDirectory())await walk(name+'/');
   else if(entry.isFile()&&name!=='asset-manifest.json')manifest[name]=types[name.split('.').at(-1)]||'application/octet-stream';
  }
 }
 await walk();await writeFile('public/asset-manifest.json',JSON.stringify(manifest,null,2)+'\n');
 await cp('public',target,{recursive:true});console.log('Installed generated assets into the companion package.');
}
console.log('Built local-only lab assets. No camera or model request was made.');
