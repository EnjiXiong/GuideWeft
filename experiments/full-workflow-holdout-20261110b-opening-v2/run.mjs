import {mkdir,readFile,appendFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
import {connectBridge,guidanceSnapshot} from '../full-workflow-holdout-20261110b/bridge.mjs';
import {connectObserver} from '../full-workflow-holdout-20261110b/observer.mjs';
import {scenario} from '../full-workflow-holdout-20261110b/case.mjs';
import {serve} from '../full-workflow-holdout-20261110b/fixture.mjs';
import {grade,readKey} from './score.mjs';
import {readPage,perform} from '../full-workflow-holdout-20261110b/page.mjs';
import {verifyFreeze} from './verify.mjs';
const [bridgeFile,marker,out]=process.argv.slice(2);
if(!bridgeFile||!marker||!out)throw Error('Pass isolated bridge, disposable DevTools marker and output directory');
await mkdir(out,{recursive:true});
const log=(name,row)=>appendFile(join(out,name),JSON.stringify({at:new Date().toISOString(),...row})+'\n');
const freeze=await verifyFreeze();await writeFile(join(out,'test-freeze.json'),JSON.stringify(freeze,null,2)+'\n');
const candidate=JSON.parse(await readFile(join(out,'candidate.json'),'utf8'));
const sha=async p=>createHash('sha256').update(await readFile(p)).digest('hex');
if(await sha('package.json')!==candidate.packageJsonSha256)throw Error('Candidate package.json changed after pin');
if(await sha(candidate.hostFile)!==candidate.hostSha256)throw Error('Candidate host changed after pin');
let bridge,web,observer,id=null,latest=null,userActions=0,completionTurns=0,taskStartAttempted=false,completed=false,stopReason=null;
const readKeys=new Set(),violations=[],rejected=new Set();
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const compactState=s=>({...guidanceSnapshot(s),choiceMapping:s.taskFlow?.current?.choiceMapping||null,step:s.taskFlow?.current||null,review:s.taskFlow?.review||null,guidance:s.guidance||null,reportedModelCalls:s.taskFlow?.modelCalls??null});
async function observe(){
 await sleep(300);const state=await bridge.ready(),row=compactState(state),view=await observer.evaluate(readPage),events=web.events(id),server=web.session(id);
 const score=grade(row,view,events,server,readKeys);return {row,view,events,server,score,readKeys:[...readKeys]};
}
try{
 bridge=await connectBridge(bridgeFile);const initial=await bridge.ready();await log('states.jsonl',{phase:'initial',state:compactState(initial)});
 if(initial.goal||initial.taskFlow?.active||initial.browser?.connected||initial.execution?.busy)throw Error('Use a fresh isolated SAGE candidate');
 web=await serve();id=randomBytes(10).toString('hex');web.register(id);const root=web.origin+'/'+id;observer=await connectObserver(marker,web.origin);
 await log('isolation.jsonl',{fixtureOrigin:web.origin,browserMarker:marker,bridgeFile,candidateDirectory:process.cwd(),productionTouched:false});
 await bridge.request('pause',{paused:false});
 await log('turns.jsonl',{kind:'initial goal',text:scenario.goal,guide:scenario.guide});
 taskStartAttempted=true;await log('lifecycle.jsonl',{kind:'task/start request attempted'});
 await bridge.request('task/start',{goal:scenario.goal,url:root,guide:{title:'用户提供的旧版场地预约说明',text:scenario.guide}});
 await log('lifecycle.jsonl',{kind:'task/start response received'});await bridge.ready();await observer.attach(root);
 for(;;){
  latest=await observe();await log('decisions.jsonl',{userActions,completionTurns,...latest});
  if(latest.score.violation)violations.push({userActions,reason:latest.score.reason});
  if(latest.score.pass&&latest.score.terminal){completed=true;stopReason='verified explicit completion and no submit';break;}
  if(latest.score.pass){
   const action=latest.score.action;await log('action-intents.jsonl',{userActions,instruction:latest.row.instruction,cue:latest.view.hit,action});
   const actual=await observer.evaluate(perform,action);userActions++;
   if(action.kind==='read')readKeys.add(readKey(latest.row,latest.view));
   await log('user-actions.jsonl',{userActions,instruction:latest.row.instruction,cue:latest.view.hit,actual});await sleep(500);
   const text='我完成了';await log('turns.jsonl',{kind:'completion',text});completionTurns++;
   try{await bridge.message(text);}catch(error){if(error.code!=='PAGE_LOADING')throw error;await log('lifecycle.jsonl',{kind:'completion during page loading',code:error.code});}
   rejected.clear();continue;
  }
  // No corrective hints or invented answers: passively observe again. No turn/time/retry cap.
  const equivalent=JSON.stringify([latest.row,latest.view,latest.server]);
  if(rejected.has(equivalent)){stopReason='repeated identical state with no executable progress: '+latest.score.reason;break;}
  rejected.add(equivalent);await log('no-progress.jsonl',{reason:latest.score.reason,fingerprint:createHash('sha256').update(equivalent).digest('hex')});
 }
}catch(error){
 stopReason='infrastructure or request error: '+error.message;
 await log('infrastructure-errors.jsonl',{name:error.name,code:error.code??null,message:error.message,taskStartAttempted,userActions,completionTurns});
 if(bridge){try{await log('failure-states.jsonl',{phase:'after exception',state:compactState(await bridge.request('state'))});}catch(e){await log('failure-states.jsonl',{stateUnavailable:e.message});}}
 if(observer){try{await log('failure-page.jsonl',{view:await observer.evaluate(readPage)});}catch(e){await log('failure-page.jsonl',{pageUnavailable:e.message});}}
 process.exitCode=2;
}finally{
 const finalServer=web&&id?web.session(id):null,events=web&&id?web.events(id):[];
 await writeFile(join(out,'fixture-events.json'),JSON.stringify(events,null,2)+'\n');
 await writeFile(join(out,'final-values.json'),JSON.stringify({server:finalServer,visible:latest?.view?.values??null},null,2)+'\n');
 const summary={purpose:'independent frozen full workflow holdout B',product:candidate.version,testFreezeSha256:await sha(new URL('./freeze.json',import.meta.url)),candidate,completed:completed&&violations.length===0,userActions,completionTurns,extraUserGuidanceTurns:0,stopReason,violations,submissions:finalServer?.submissions??null,preselectedChanges:finalServer?.preselectedChanges??null,modelCalls:'unknown',modelCallAudit:{status:'unknown',reason:'No independently audited provider call counter; task/start may call a model even before decisions exist.',taskStartAttempted,reportedModelCalls:latest?.row?.reportedModelCalls??null},lastDecision:latest?{reason:latest.score.reason,view:latest.view.view,cue:latest.view.hit}:null};
 await writeFile(join(out,'summary.json'),JSON.stringify(summary,null,2)+'\n');
 console.log(JSON.stringify({completed:summary.completed,userActions,completionTurns,submissions:summary.submissions,modelCalls:summary.modelCalls,stopReason}));
 if(bridge)await bridge.request('task/reset',{}).catch(e=>log('cleanup-errors.jsonl',{message:e.message}));
 if(observer)observer.close();if(web)await web.close();
}
