// Passive counter observer for one invocation of the unchanged frozen launcher.
import {spawn} from 'node:child_process';
import {readFile,writeFile,appendFile,access} from 'node:fs/promises';
import {createWriteStream} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const dir='/home/enjixiong/academics/AIAA3800-sage/sage/experiments/full-workflow-holdout-20261110b';
const audit=dir+'/audit-attempt-02',out=dir+'/attempt-02',archive='/home/enjixiong/academics/AIAA3800-sage/runtime/pbms-followup-20261109/sage-web-aoi-companion-0.24.9.tgz';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
try{await access(out);throw Error('Attempt directory already exists; refuses a rerun');}catch(e){if(e.code!=='ENOENT')throw e;}
const startup={schema:1,protocol:'original frozen B',attemptNumber:2,modelContactClassification:'first model contact after preserved 0.24.8 admission failure',previousAttempt:'attempt-01',oneInvocation:true,startedAt:new Date().toISOString(),sourceCommit:'6c9470c66c473be1150ac3086d4f7f6b3fe30410',freezeSha256:'fa385873f180454e6982f6b82ceae16cbfc7cea5c68c3562d75b7ebd9013d0ff',archive,artifactTgzSha256:'efba776b750bc66fe7d48ea340b167e19b145a3abcc04b07d69a0ea3ec181cb1',hostSha256:'dd80bb61cde0c5b2b952fb33586beee52e6977916451af76e53048a22b4f32b6',packageJsonSha256:'c796b0fceb8c3e4e69c94b15e5947907b03518db38d52b8c361ce3bd9a2f86e7'};
await writeFile(audit+'/run-start.json',JSON.stringify(startup,null,2)+'\n',{flag:'wx'});
const stdout=createWriteStream(audit+'/launcher.stdout.log',{flags:'wx'}),stderr=createWriteStream(audit+'/launcher.stderr.log',{flags:'wx'});
const child=spawn('/bin/bash',[dir+'/launch.sh',archive,out,'0.24.9'],{stdio:['ignore','pipe','pipe']});child.stdout.pipe(stdout);child.stderr.pipe(stderr);
let exited=false,exitCode=null,exitSignal=null;const completion=new Promise(r=>child.on('exit',(code,signal)=>{exited=true;exitCode=code;exitSignal=signal;r();}));
const names=['intent','guidance','repair','factCheck','total'],maxima=Object.fromEntries(names.map(k=>[k,null]));
let bridge=null,last=null,samples=0,successful=0,unavailable=0,counterSamples=0;
while(!exited){
 try{
  if(!bridge){const p=JSON.parse(await readFile(out+'/candidate.json','utf8'));const expected=resolve(p.candidateDirectory);if(!expected.startsWith('/home/enjixiong/academics/AIAA3800-sage/runtime/holdout-b-20261110/run.'))throw Error('Observer candidate boundary');bridge=JSON.parse(await readFile(expected+'/.runtime/bridge.json','utf8'));if(!['127.0.0.1','localhost','[::1]'].includes(new URL(bridge.origin).hostname))throw Error('Observer origin boundary');}
  samples++;const response=await fetch(new URL('/api/state',bridge.origin),{headers:{'X-Sage-Token':bridge.token},signal:AbortSignal.timeout(2500)});if(!response.ok)throw Error('State unavailable');const state=await response.json();successful++;
  const calls=state.taskFlow?.modelCalls,values=Object.fromEntries(names.map(k=>[k,Number.isSafeInteger(calls?.[k])&&calls[k]>=0?calls[k]:null]));
  if(names.some(k=>values[k]!==null)){counterSamples++;for(const k of names)if(values[k]!==null)maxima[k]=Math.max(maxima[k]??0,values[k]);}
  const diagnosticSources=[state.taskFlow?.guidanceDiagnostics,state.guidanceDiagnostics,state.guidance?.diagnostics].filter(x=>x&&typeof x==='object');
  const diagnostics={available:diagnosticSources.length>0,dispatchedTrue:0,dispatchedFalse:0,invalidPreparedCall:0};
  function scanDiagnostic(x){if(!x||typeof x!=='object')return;if(x.dispatched===true)diagnostics.dispatchedTrue++;if(x.dispatched===false)diagnostics.dispatchedFalse++;if(x.sdkCode==='INVALID_PREPARED_CALL')diagnostics.invalidPreparedCall++;for(const v of Object.values(x))if(v&&typeof v==='object')scanDiagnostic(v);}
  for(const x of diagnosticSources)scanDiagnostic(x);
  const safe={diagnostics,active:state.taskFlow?.active===true,busy:state.taskFlow?.busy===true,stopped:state.taskFlow?.stopped===true,modelCalls:values};
  const key=JSON.stringify(safe);if(key!==last){await appendFile(audit+'/counter-observations.jsonl',JSON.stringify({at:new Date().toISOString(),...safe})+'\n');last=key;}
 }catch(e){unavailable++;}
 await sleep(120);
}
await completion;stdout.end();stderr.end();
const result={schema:1,completedAt:new Date().toISOString(),exitCode,exitSignal,stateFetchAttempts:samples,successfulStateReads:successful,unavailableObservations:unavailable,counterSamples,maxima,counterDefinition:'runtime-accepted stream-entry attempts; not HTTP requests or billed calls',method:'Per-counter maximum over all passive state observations, including active and reset boundaries',coverage:counterSamples?'observed':'unknown',frozenRunnerUnchanged:true,extraUserMessages:0};
await writeFile(audit+'/model-call-audit.json',JSON.stringify(result,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(result));
process.exitCode=exitCode??1;
