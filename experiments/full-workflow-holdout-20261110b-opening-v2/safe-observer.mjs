// Passive sidecar only. No task/model request, action selection or actor input.
import {spawn} from 'node:child_process';
import {readFile,writeFile,appendFile,mkdir,access} from 'node:fs/promises';
import {createWriteStream} from 'node:fs';
import {finished} from 'node:stream/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {safeState,counterNames} from './safe-diagnostics.mjs';
import {captureRuntime,compareRuntime} from './capture-runtime.mjs';
const sha=bytes=>createHash('sha256').update(bytes).digest('hex'),sleep=ms=>new Promise(r=>setTimeout(r,ms));
export async function runObserved(args){
 const [artifactArg,outputArg,version,runId,archiveHash,manifestHash,hostHash]=args,here=dirname(fileURLToPath(import.meta.url));
 if(args.length!==7||!/^\d+\.\d+\.\d+$/.test(version)||!/^[a-z0-9][a-z0-9-]{0,80}$/.test(runId)||![archiveHash,manifestHash,hostHash].every(x=>/^[0-9a-f]{64}$/.test(x)))throw Error('SIDECAR_ARGUMENTS');
 const artifact=resolve(artifactArg),output=resolve(outputArg),audit=output+'-audit';if(dirname(output)!==here)throw Error('SIDECAR_OUTPUT_BOUNDARY');
 for(const path of [output,audit]){try{await access(path);throw Error('SIDECAR_REFUSES_EXISTING_ATTEMPT');}catch(e){if(e.code!=='ENOENT')throw e;}}
 const {verifyFreeze}=await import('./verify.mjs'),protocol=await verifyFreeze();if(sha(await readFile(artifact))!==archiveHash)throw Error('SIDECAR_ARTIFACT_IDENTITY');
 await mkdir(audit);const before=await captureRuntime({runId,phase:'before'});await writeFile(audit+'/runtime-before.json',JSON.stringify(before,null,2)+'\n',{flag:'wx'});
 await writeFile(audit+'/run-start.json',JSON.stringify({protocol:protocol.protocol,runId,version,artifact,artifactTgzSha256:archiveHash,packageJsonSha256:manifestHash,hostSha256:hostHash,observerSha256:sha(await readFile(fileURLToPath(import.meta.url))),startedAt:new Date().toISOString(),singleInvocation:true,purelyPassiveDiagnostics:true},null,2)+'\n',{flag:'wx'});
 const stdout=createWriteStream(audit+'/launcher.stdout.log',{flags:'wx'}),stderr=createWriteStream(audit+'/launcher.stderr.log',{flags:'wx'}),child=spawn('/bin/bash',[here+'/launch.sh',artifact,output,version],{stdio:['ignore','pipe','pipe']});child.stdout.pipe(stdout);child.stderr.pipe(stderr);
 let exited=false,exitCode=null,launchError=false;const completion=new Promise(r=>{child.once('error',()=>{launchError=true;exited=true;r();});child.once('close',code=>{exitCode=code;exited=true;r();});});
 let bridge=null,last=null,sampleCount=0,successful=0,unavailable=0,counterSamples=0;const maxima=Object.fromEntries(counterNames.map(k=>[k,null])),seen=new Set();
 while(!exited){
  try{
   if(!bridge){const c=JSON.parse(await readFile(output+'/candidate.json','utf8'));if(c.version!==version||c.artifactTgzSha256!==archiveHash||c.packageJsonSha256!==manifestHash||c.hostSha256!==hostHash)throw Error('SIDECAR_CANDIDATE_IDENTITY');const cwd=resolve(c.candidateDirectory);if(!/^\/home\/enjixiong\/academics\/AIAA3800-sage\/runtime\/holdout-[bc]-20261110\/run\.[A-Za-z0-9]+\/candidate$/.test(cwd))throw Error('SIDECAR_CANDIDATE_BOUNDARY');const proposedBridge=JSON.parse(await readFile(cwd+'/.runtime/bridge.json','utf8'));if(!['127.0.0.1','localhost','[::1]'].includes(new URL(proposedBridge.origin).hostname))throw Error('SIDECAR_BRIDGE_BOUNDARY');bridge=proposedBridge;}
   sampleCount++;const response=await fetch(new URL('/api/state',bridge.origin),{headers:{'X-Sage-Token':bridge.token},signal:AbortSignal.timeout(2500)});if(!response.ok)throw Error('SIDECAR_STATE_UNAVAILABLE');const safe=safeState(await response.json());successful++;
   if(counterNames.some(k=>safe.modelCalls[k]!==null)){counterSamples++;for(const k of counterNames)if(safe.modelCalls[k]!==null)maxima[k]=Math.max(maxima[k]??0,safe.modelCalls[k]);}
   const at=new Date().toISOString(),serialized=JSON.stringify(safe);
   if(serialized!==last){await appendFile(audit+'/safe-state-observations.jsonl',JSON.stringify({at,sample:sampleCount,...safe})+'\n');last=serialized;}
   for(const event of safe.diagnostics){const key=JSON.stringify(event);if(!seen.has(key)){seen.add(key);await appendFile(audit+'/safe-diagnostics.jsonl',JSON.stringify({at,sample:sampleCount,event})+'\n');}}
  }catch{unavailable++;}
  await sleep(120);
 }
 await completion;await Promise.all([finished(stdout),finished(stderr)]);
 const after=await captureRuntime({runId,phase:'after'});await writeFile(audit+'/runtime-after.json',JSON.stringify(after,null,2)+'\n',{flag:'wx'});await writeFile(audit+'/runtime-comparison.json',JSON.stringify(compareRuntime(before,after),null,2)+'\n',{flag:'wx'});
 const result={runId,exitCode,launchError,successfulStateReads:successful,stateFetchAttempts:sampleCount,unavailableObservations:unavailable,counterSamples,acceptedStreamAttemptMaxima:maxima,counterDefinition:'runtime-accepted stream-entry attempts; not HTTP requests or billed calls',providerCallCount:'unknown',distinctSafeDiagnosticProjections:seen.size,diagnosticLimit:'Polling a 64-entry ring can miss transient/overwritten events; identical safe projections are deduplicated and event counts are not model-call counts.',decisionInfluence:false,extraUserMessages:0};
 await writeFile(audit+'/sidecar-summary.json',JSON.stringify(result,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(result));return exitCode??1;
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){try{process.exitCode=await runObserved(process.argv.slice(2));}catch{process.stderr.write('SIDECAR_FAILED\n');process.exitCode=2;}}
