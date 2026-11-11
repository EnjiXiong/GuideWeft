// Passive counter observer for one invocation of the unchanged frozen launcher.
import {spawn} from 'node:child_process';
import {readFile,writeFile,appendFile,access} from 'node:fs/promises';
import {createWriteStream} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const dir='/home/enjixiong/academics/AIAA3800-sage/sage/experiments/full-workflow-holdout-20261110b';
const audit=dir+'/audit-attempt-01',out=dir+'/attempt-01',archive='/home/enjixiong/academics/AIAA3800-sage/runtime/pbms-followup-20261109/sage-web-aoi-companion-0.24.8.tgz';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try{await access(out);throw Error('Attempt directory already exists; refuses a rerun');}catch(e){if(e.code!=='ENOENT')throw e;}
const startup={schema:1,protocol:'original frozen B',oneInvocation:true,startedAt:new Date().toISOString(),sourceCommit:'a4da4f78bd9d7135d824944f7472236878637d4f',freezeSha256:'fa385873f180454e6982f6b82ceae16cbfc7cea5c68c3562d75b7ebd9013d0ff',archive,artifactTgzSha256:'f77810a745d8b256e7b1ea01bac35b0e812cda59d73beff5f7856d9bf105c262',hostSha256:'0f047e11e8a80e206ef92302e05007f22a217d24952955f41f89884d939b3aa8',packageJsonSha256:'9870f4c36b1559c28efe50f4c963f0ee71c1146e834df0e643e5d43044bbac87'};
await writeFile(audit+'/run-start.json',JSON.stringify(startup,null,2)+'\n',{flag:'wx'});
const stdout=createWriteStream(audit+'/launcher.stdout.log',{flags:'wx'}),stderr=createWriteStream(audit+'/launcher.stderr.log',{flags:'wx'});
const child=spawn('/bin/bash',[dir+'/launch.sh',archive,out,'0.24.8'],{stdio:['ignore','pipe','pipe']});child.stdout.pipe(stdout);child.stderr.pipe(stderr);
let exited=false,exitCode=null,exitSignal=null;const completion=new Promise(r=>child.on('exit',(code,signal)=>{exited=true;exitCode=code;exitSignal=signal;r();}));
const names=['intent','guidance','repair','factCheck','total'],maxima=Object.fromEntries(names.map(k=>[k,null]));
let bridge=null,last=null,samples=0,successful=0,unavailable=0,counterSamples=0;
while(!exited){
 try{
  if(!bridge){const p=JSON.parse(await readFile(out+'/candidate.json','utf8'));const expected=resolve(p.candidateDirectory);if(!expected.startsWith('/home/enjixiong/academics/AIAA3800-sage/runtime/holdout-b-20261110/run.'))throw Error('Observer candidate boundary');bridge=JSON.parse(await readFile(expected+'/.runtime/bridge.json','utf8'));if(!['127.0.0.1','localhost','[::1]'].includes(new URL(bridge.origin).hostname))throw Error('Observer origin boundary');}
  samples++;const response=await fetch(new URL('/api/state',bridge.origin),{headers:{'X-Sage-Token':bridge.token},signal:AbortSignal.timeout(2500)});if(!response.ok)throw Error('State unavailable');const state=await response.json();successful++;
  const calls=state.taskFlow?.modelCalls,values=Object.fromEntries(names.map(k=>[k,Number.isSafeInteger(calls?.[k])&&calls[k]>=0?calls[k]:null]));
  if(names.some(k=>values[k]!==null)){counterSamples++;for(const k of names)if(values[k]!==null)maxima[k]=Math.max(maxima[k]??0,values[k]);}
  const safe={active:state.taskFlow?.active===true,busy:state.taskFlow?.busy===true,stopped:state.taskFlow?.stopped===true,modelCalls:values};
  const key=JSON.stringify(safe);if(key!==last){await appendFile(audit+'/counter-observations.jsonl',JSON.stringify({at:new Date().toISOString(),...safe})+'\n');last=key;}
 }catch(e){unavailable++;}
 await sleep(120);
}
await completion;stdout.end();stderr.end();
const result={schema:1,completedAt:new Date().toISOString(),exitCode,exitSignal,stateFetchAttempts:samples,successfulStateReads:successful,unavailableObservations:unavailable,counterSamples,maxima,counterDefinition:'runtime-accepted stream-entry attempts; not HTTP requests or billed calls',method:'Per-counter maximum over all passive state observations, including active and reset boundaries',coverage:counterSamples?'observed':'unknown',frozenRunnerUnchanged:true,extraUserMessages:0};
await writeFile(audit+'/model-call-audit.json',JSON.stringify(result,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(result));
process.exitCode=exitCode??1;
