// Passive diagnostics for this already-public synthetic regression only.
// It never invokes an action route, a browser tool, or a model.
import {readFile,writeFile,appendFile,mkdir,realpath,readlink,readdir} from 'node:fs/promises';
import {resolve,isAbsolute,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';

const BASE='/home/enjixiong/academics/AIAA3800-sage';
const RELEASE_BASE=BASE+'/runtime/continuation-0210-20261109/';
const EXPERIMENT=BASE+'/sage/experiments/full-workflow-holdout-20261110/';
const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const short=value=>typeof value==='string'?value.slice(0,240):null;
const receiptScalarKeys=new Set([
  'documentKeyHash','availability','targetId','factId','start','end','sourceHash','proposedKind','questionHash',
]);
const receiptContainerKeys=new Set(['sources']);

export function sanitizeReceipt(receipt,unknownKeys=new Set()){
  if(!receipt||typeof receipt!=='object'||Array.isArray(receipt))return null;
  const clean={};
  for(const[key,value]of Object.entries(receipt)){
    if(receiptScalarKeys.has(key)){
      if(typeof value==='string')clean[key]=value.slice(0,160);
      else if(typeof value==='number'&&Number.isFinite(value)||typeof value==='boolean'||value===null)clean[key]=value;
    }else if(receiptContainerKeys.has(key)&&value&&typeof value==='object'){
      clean[key]=Array.isArray(value)?value.slice(0,8).map(item=>sanitizeReceipt(item,unknownKeys)):sanitizeReceipt(value,unknownKeys);
    }else unknownKeys.add(key); // Record the schema key only, never the discarded value.
  }
  return clean;
}

export function diagnosticSnapshot(state){
  const flow=state?.taskFlow||{},step=flow.current,pending=state?.userState?.pending,rawCounts=flow.modelCalls||{};
  const counts=Object.fromEntries(Object.entries(rawCounts).filter(([,v])=>typeof v==='number'&&Number.isFinite(v)&&v>=0));
  const replan=state?.guidance?.replan;
  return {active:!!flow.active,taskId:short(flow.id),revision:flow.revision??null,busy:!!flow.busy,
    stopped:!!flow.stopped,phase:short(state?.phase),guidanceStatus:short(state?.guidance?.status),
    businessFactsRevision:flow.businessFactsRevision??null,
    current:step?{id:short(step.id),uiAction:short(step.uiAction),targetId:short(step.targetId),instruction:short(step.instruction),stopBeforeSubmit:step.stopBeforeSubmit===true,
      reviewItems:Array.isArray(step.reviewItems)?step.reviewItems.slice(0,4).map(item=>({sourceId:short(item.sourceId),fragmentId:short(item.fragmentId),quoteHash:typeof item.quote==='string'?hash(item.quote):null,hasExpectedText:typeof item.expectedText==='string',resolvesField:typeof item.resolvesField==='string'})):[],
      pageControl:step.pageControl?{label:short(step.pageControl.label),section:short(step.pageControl.section),widget:short(step.pageControl.widget)}:null}:null,
    pending:pending?{id:short(pending.id),kind:short(pending.kind),slot:short(pending.slot),question:short(pending.question)}:null,
    replan:replan?{reason:short(replan.reason),targetIds:Array.isArray(replan.targetIds)?replan.targetIds.slice(0,12).map(short):[],
      validation:replan.validation?{field:short(replan.validation.field),issue:short(replan.validation.issue)}:null}:null,
    modelCalls:counts};
}

export function createCapture(){
  const receiptHashes=new Set(),unknownReceiptKeys=new Set(),maxCounts={};let lastHash=null,lastActive=null,lastSnapshot=null,samples=0;
  return {
    ingest(state){
      samples++;const events=[],snapshot=diagnosticSnapshot(state);lastSnapshot=snapshot;
      if(snapshot.active)lastActive=snapshot;
      for(const[key,value]of Object.entries(snapshot.modelCalls))maxCounts[key]=Math.max(maxCounts[key]||0,value);
      for(const raw of Array.isArray(state?.taskFlow?.clarificationChecks)?state.taskFlow.clarificationChecks:[]){
        const receipt=sanitizeReceipt(raw,unknownReceiptKeys);if(!receipt)continue;
        const key=hash(receipt);if(!receiptHashes.has(key)){receiptHashes.add(key);events.push({kind:'clarification-check',receipt,modelCalls:snapshot.modelCalls});}
      }
      const key=hash(snapshot);if(key!==lastHash){events.push({kind:'state-change',snapshot});lastHash=key;}
      return events;
    },
    summary(){return {samples,distinctReceipts:receiptHashes.size,maxObservedModelCalls:{...maxCounts},lastActiveSnapshot:lastActive,lastSnapshot,
      droppedReceiptKeys:[...unknownReceiptKeys].sort(),coverage:'Polling is passive and may miss a transient state before reset. Missing records do not prove zero calls or no validation.'};}
  };
}

export function loopbackOrigin(value){
  const url=new URL(value);
  if(url.protocol!=='http:'||!['127.0.0.1','localhost','[::1]'].includes(url.hostname)||!url.port||url.username||url.password||url.search||url.hash||url.pathname!=='/')throw Object.assign(new Error('Unsafe origin'),{code:'UNSAFE_DIAGNOSTIC_ORIGIN'});
  return url.origin;
}
export function listeningInodesAtPort(table,port){
  return table.split('\n').slice(1).map(line=>line.trim().split(/\s+/)).filter(cols=>cols.length>9&&cols[3]==='0A'&&parseInt(cols[1].split(':').at(-1),16)===port).map(cols=>cols[9]);
}
async function ownsListeningPort(pid,origin){
  const fdDir='/proc/'+pid+'/fd',owned=new Set();
  for(const fd of await readdir(fdDir)){try{const target=await readlink(fdDir+'/'+fd),match=/^socket:\[(\d+)\]$/.exec(target);if(match)owned.add(match[1]);}catch{}}
  const port=Number(new URL(origin).port);
  for(const path of ['/proc/net/tcp','/proc/net/tcp6']){
    const table=await readFile(path,'utf8');if(listeningInodesAtPort(table,port).some(inode=>owned.has(inode)))return true;
  }
  return false;
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const exists=async path=>{try{await readFile(path);return true;}catch(e){if(e.code==='ENOENT')return false;throw e;}};

async function main(){
  const args=process.argv.slice(2),options={};
  for(let i=0;i<args.length;i+=2){if(!['--release-root','--out','--original-output','--interval-ms'].includes(args[i])||!args[i+1]||options[args[i]])throw Object.assign(new Error('Invalid options'),{code:'DIAGNOSTIC_OPTIONS'});options[args[i]]=args[i+1];}
  const release=options['--release-root'],out=options['--out'],original=options['--original-output'];
  if(!release||!out||!original||![release,out,original].every(isAbsolute)||resolve(release)!==release||!release.startsWith(RELEASE_BASE+'regression-release-')||release.slice(RELEASE_BASE.length).includes('/')||
    resolve(out)!==out||!out.startsWith(EXPERIMENT+'diagnostics-')||resolve(original)!==original||!original.startsWith(EXPERIMENT+'results-regression-'))throw Object.assign(new Error('Invalid isolation paths'),{code:'DIAGNOSTIC_ISOLATION'});
  if(await realpath(release)!==release)throw Object.assign(new Error('Symlink release'),{code:'DIAGNOSTIC_ISOLATION'});
  const packageRoot=join(release,'prototypes/aoi-companion'),pkg=JSON.parse(await readFile(join(packageRoot,'package.json'),'utf8'));
  const interval=Number(options['--interval-ms']||50);if(!Number.isFinite(interval)||interval<25||interval>1000)throw Object.assign(new Error('Invalid interval'),{code:'DIAGNOSTIC_INTERVAL'});
  process.umask(0o077);await mkdir(out,{recursive:false,mode:0o700});
  const eventFile=join(out,'events.jsonl'),capture=createCapture();let stop=false,bound=null,endReason='requested-stop',readErrors=0;
  process.once('SIGTERM',()=>{stop=true;});process.once('SIGINT',()=>{stop=true;});
  const log=event=>appendFile(eventFile,JSON.stringify({observedAt:new Date().toISOString(),...event})+'\n',{mode:0o600});
  await log({kind:'start',candidateVersion:pkg.version,releaseRoot:release,readOnlyRoute:'GET /api/state',pollIntervalMs:interval,taskBudgetApplied:false});
  const bridgePath=join(packageRoot,'.runtime/bridge.json');
  try{
    while(!stop){
      if(await exists(join(out,'STOP'))){endReason='stop-file';break;}
      let bridge;
      try{bridge=JSON.parse(await readFile(bridgePath,'utf8'));}
      catch(error){if(error.code==='ENOENT'){if(bound){endReason='bridge-removed';break;}await sleep(interval);continue;}throw error;}
      const pid=bridge.pid,origin=loopbackOrigin(bridge.origin);
      if(!Number.isSafeInteger(pid)||pid<1||typeof bridge.token!=='string'||!bridge.token)throw Object.assign(new Error('Invalid bridge'),{code:'DIAGNOSTIC_BRIDGE'});
      let cwd,stat;
      try{cwd=await readlink('/proc/'+pid+'/cwd');stat=await readFile('/proc/'+pid+'/stat','utf8');}
      catch(error){if(error.code==='ENOENT'){if(bound){endReason='harness-exited';break;}await sleep(interval);continue;}throw error;}
      if(cwd!==packageRoot)throw Object.assign(new Error('Wrong bridge process'),{code:'DIAGNOSTIC_ISOLATION'});
      const startTicks=stat.slice(stat.lastIndexOf(')')+1).trim().split(/\s+/)[19],identity=JSON.stringify([pid,startTicks,origin]);
      if(bound&&identity!==bound.identity)throw Object.assign(new Error('Bridge identity changed'),{code:'DIAGNOSTIC_IDENTITY_CHANGED'});
      if(!await ownsListeningPort(pid,origin)){if(bound){endReason='bound-service-not-listening';break;}throw Object.assign(new Error('Bridge port does not belong to isolated Harness'),{code:'DIAGNOSTIC_ORIGIN_NOT_OWNED'});}
      if(!bound){bound={identity,pid,startTicks,origin};await log({kind:'bound',pid,startTicks,origin});}
      try{
        const response=await fetch(origin+'/api/state',{method:'GET',headers:{'X-Sage-Token':bridge.token},signal:AbortSignal.timeout(5000)});
        if(!response.ok){readErrors++;await log({kind:'read-error',httpStatus:response.status});}
        else for(const event of capture.ingest(await response.json()))await log(event);
      }catch{readErrors++;await log({kind:'read-error',code:'STATE_READ_FAILED'});}
      await sleep(interval);
    }
  }catch(error){endReason=error.code||'DIAGNOSTIC_FAILED';process.exitCode=1;await log({kind:'diagnostic-error',code:endReason});}
  const summary={condition:'passive diagnostics for public repair regression; not a scorer',endReason,readErrors,...capture.summary(),originalScorerUnchanged:true};
  try{
    const lines=(await readFile(join(original,'decisions.jsonl'),'utf8')).trim().split('\n').filter(Boolean);
    const last=JSON.parse(lines.at(-1)),snapshot=summary.lastActiveSnapshot;
    summary.matchesLastFrozenDecision=!!snapshot&&snapshot.guidanceStatus===last.row.status&&snapshot.current?.id===(last.row.step?.id??undefined)&&
      !!snapshot.pending===!!last.row.pending&&(snapshot.pending?.question??null)===(last.row.question??null);
    summary.finalCoverage=summary.matchesLastFrozenDecision?'last frozen decision matched by a passive active snapshot':'final state not proven captured; use original runner result';
  }catch{summary.matchesLastFrozenDecision=null;summary.finalCoverage='original decisions unavailable; final state capture unverified';}
  await writeFile(join(out,'summary.json'),JSON.stringify(summary,null,2)+'\n',{mode:0o600});
  console.log(JSON.stringify({diagnosticStopped:true,endReason,samples:summary.samples,distinctReceipts:summary.distinctReceipts,matchesLastFrozenDecision:summary.matchesLastFrozenDecision}));
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href)main().catch(error=>{process.stderr.write((error.code||'DIAGNOSTIC_START_FAILED')+'\n');process.exitCode=1;});
