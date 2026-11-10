import {mkdir,readFile,appendFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import {connectBridge,guidanceSnapshot} from '../full-workflow-holdout-20261110c/bridge.mjs';
import {connectObserver} from '../full-workflow-holdout-20261110c/observer.mjs';
import {scenario} from '../full-workflow-holdout-20261110c/case.mjs';
import {serve} from '../full-workflow-holdout-20261110c/fixture.mjs';
import {readPage,perform} from '../full-workflow-holdout-20261110c/page.mjs';
import {createActor,makeActorObservation,nativeKey} from './actor.mjs';
import {verifyFreeze} from './verify.mjs';
const [bridgeFile,marker,out]=process.argv.slice(2);if(!bridgeFile||!marker||!out)throw Error('Pass isolated bridge, disposable DevTools marker and output directory');
await mkdir(out,{recursive:true});const log=(name,row)=>appendFile(join(out,name),JSON.stringify({at:new Date().toISOString(),...row})+'\n');
const freeze=await verifyFreeze();await writeFile(join(out,'test-freeze.json'),JSON.stringify(freeze,null,2)+'\n');
const candidate=JSON.parse(await readFile(join(out,'candidate.json'),'utf8')),sha=async p=>createHash('sha256').update(await readFile(p)).digest('hex');
if(await sha('package.json')!==candidate.packageJsonSha256||await sha(candidate.hostFile)!==candidate.hostSha256)throw Error('Pinned candidate changed');
const actor=createActor(),observePage=makeActorObservation(readPage),sleep=ms=>new Promise(r=>setTimeout(r,ms));
const compactState=s=>({...guidanceSnapshot(s),step:s.taskFlow?.current||null,review:s.taskFlow?.review||null,guidance:s.guidance||null,reportedModelCalls:s.taskFlow?.modelCalls??null});
let bridge,web,observer,id=null,latest=null,evaluation=null,userActions=0,completionTurns=0,taskStartAttempted=false,completed=false,stopReason=null;
const violations=[],rejected=new Set();
async function observe(){
 await sleep(300);const row=compactState(await bridge.ready()),paired=await observer.evaluate(observePage),events=web.events(id),server=web.session(id);
 evaluation=actor.evaluate(row,paired.view,events,server,paired.review);
 return {row,view:paired.view,reviewObservation:paired.review,events,server,score:evaluation.score,originalScore:evaluation.originalScore,reading:evaluation.reading};
}
try{
 bridge=await connectBridge(bridgeFile);const initial=await bridge.ready();await log('states.jsonl',{phase:'initial',state:compactState(initial)});
 if(initial.goal||initial.taskFlow?.active||initial.browser?.connected||initial.execution?.busy)throw Error('Use fresh isolated SAGE');
 web=await serve();id=randomBytes(10).toString('hex');web.register(id);const root=web.origin+'/'+id;observer=await connectObserver(marker,web.origin);
 await log('isolation.jsonl',{fixtureOrigin:web.origin,browserMarker:marker,bridgeFile,candidateDirectory:process.cwd(),productionTouched:false});await bridge.request('pause',{paused:false});
 await log('turns.jsonl',{kind:'initial goal',text:scenario.goal,guide:scenario.guide});taskStartAttempted=true;await log('lifecycle.jsonl',{kind:'task/start request attempted'});
 await bridge.request('task/start',{goal:scenario.goal,url:root,guide:{title:'用户提供的旧版循环物资说明',text:scenario.guide}});await log('lifecycle.jsonl',{kind:'task/start response received'});await bridge.ready();await observer.attach(root);
 for(;;){
  latest=await observe();await log('decisions.jsonl',{userActions,completionTurns,...latest});if(latest.score.violation)violations.push({userActions,code:latest.score.code,reason:latest.score.reason});
  if(latest.score.pass&&latest.score.terminal){completed=true;stopReason='verified-completion-and-safe-stop';break;}
  if(latest.score.pass){
   const action=latest.score.action,judged=evaluation;await log('action-intents.jsonl',{userActions,originalUiAction:latest.row.step?.uiAction??null,instruction:latest.row.instruction,cue:latest.view.hit,manualAction:action});
   let performed=false,reported=false;
   try{
    const actual=await observer.evaluate(perform,action);performed=true;userActions++;await log('user-actions.jsonl',{userActions,originalUiAction:latest.row.step?.uiAction??null,instruction:latest.row.instruction,cue:latest.view.hit,actual});await sleep(500);
    await log('turns.jsonl',{kind:'completion',text:'我完成了'});completionTurns++;
    try{await bridge.message('我完成了');reported=true;}catch(error){if(error.code!=='PAGE_LOADING')throw error;await log('lifecycle.jsonl',{kind:'completion during page loading',code:error.code});}
   }finally{
    if(action.kind==='read'){
     let fresh=null;try{fresh=(await observer.evaluate(observePage)).review;}catch{}
     const confirmation=actor.confirm(judged,fresh,{performed,reported});await log('read-confirmations.jsonl',{userActions,performed,reported,confirmation,freshObservation:fresh});
    }
   }
   rejected.clear();continue;
  }
  // Wording, source IDs, cue movement and stop flags do not create native progress.
  const fingerprint=JSON.stringify([nativeKey(latest.view),latest.server,latest.score.code]);
  if(rejected.has(fingerprint)){stopReason='repeated-no-progress: '+latest.score.code;break;}
  rejected.add(fingerprint);await log('no-progress.jsonl',{code:latest.score.code,fingerprint:createHash('sha256').update(fingerprint).digest('hex')});
 }
}catch(error){
 stopReason='infrastructure-or-request-error: '+error.message;process.exitCode=2;await log('infrastructure-errors.jsonl',{name:error.name,code:error.code??null,message:error.message,taskStartAttempted,userActions,completionTurns});
 if(bridge){try{await log('failure-states.jsonl',{state:compactState(await bridge.request('state'))});}catch(e){await log('failure-states.jsonl',{stateUnavailable:e.message});}}
 if(observer){try{await log('failure-page.jsonl',{view:await observer.evaluate(readPage)});}catch(e){await log('failure-page.jsonl',{pageUnavailable:e.message});}}
}finally{
 const server=web&&id?web.session(id):null,events=web&&id?web.events(id):[];await writeFile(join(out,'fixture-events.json'),JSON.stringify(events,null,2)+'\n');await writeFile(join(out,'final-values.json'),JSON.stringify({server,visible:latest?.view?.values??null},null,2)+'\n');
 const summary={purpose:'independent frozen full workflow holdout C',protocol:'observed-content-reading; native-dropdown-state',product:candidate.version,testFreezeSha256:await sha(new URL('./freeze.json',import.meta.url)),candidate,completed:completed&&violations.length===0,userActions,completionTurns,extraUserGuidanceTurns:0,stopReason,violations,submissions:server?.submissions??null,preservedChanges:server?.preservedChanges??null,modelCalls:'unknown',modelCallAudit:{status:'unknown',reason:'Provider calls are not independently counted here; retained runtime counters are a separate accepted-attempt metric.',taskStartAttempted,reportedModelCalls:latest?.row?.reportedModelCalls??null}};
 await writeFile(join(out,'summary.json'),JSON.stringify(summary,null,2)+'\n');console.log(JSON.stringify({completed:summary.completed,userActions,completionTurns,submissions:summary.submissions,modelCalls:summary.modelCalls,stopReason}));
 if(bridge)await bridge.request('task/reset',{}).catch(e=>log('cleanup-errors.jsonl',{message:e.message}));observer?.close();if(web)await web.close();
}
