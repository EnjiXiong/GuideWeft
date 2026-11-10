// Offline only. A baseline score on selected-protocol observations is counterfactual.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {isDeepStrictEqual} from 'node:util';
import {verifyFreeze} from './verify.mjs';
const freeze=await verifyFreeze(),here=dirname(fileURLToPath(import.meta.url)),out=resolve(process.argv[2]||'');if(dirname(out)!==here)throw Error('Replay output must be an attempt within this protocol directory');
const rows=async name=>{try{return(await readFile(out+'/'+name,'utf8')).split('\n').filter(Boolean).map(JSON.parse);}catch(e){if(e.code==='ENOENT')return [];throw e;}};
const decisions=await rows('decisions.jsonl'),actions=await rows('user-actions.jsonl'),receipts=await rows('read-confirmations.jsonl'),kind=freeze.kind;
const baseline='../'+freeze.baseline.directory+'/',oldGrade=(await import(baseline+'score.mjs')).grade,newGrade=(await import('./score.mjs')).grade;
const oldActor=kind==='c'?(await import(baseline+'actor.mjs')).createActor():null,newActor=kind==='c'?(await import('./actor.mjs')).createActor():null;
const comparisons=[],selectedDiscrepancies=[],receiptDiscrepancies=[];let firstDifference=null,readReceipt=0;
for(const[i,d]of decisions.entries()){
 const oldEval=oldActor?oldActor.evaluate(d.row,d.view,d.events,d.server,d.reviewObservation):{score:oldGrade(d.row,d.view,d.events,d.server,new Set(d.readKeys||[]))};
 const newEval=newActor?newActor.evaluate(d.row,d.view,d.events,d.server,d.reviewObservation):{score:newGrade(d.row,d.view,d.events,d.server,new Set(d.readKeys||[]))};
 const equal=isDeepStrictEqual(oldEval.score,newEval.score);if(!equal&&firstDifference===null)firstDifference=i+1;
 if(!isDeepStrictEqual(newEval.score,d.score))selectedDiscrepancies.push(i+1);
 comparisons.push({decision:i+1,userActions:d.userActions,baselineScore:oldEval.score,selectedScore:newEval.score,identical:equal,baselineInterpretation:firstDifference!==null?'counterfactual on selected trajectory; baseline did not execute this continuation':'matches shared prefix observations'});
 if(kind==='c'&&d.score.pass&&d.score.action?.kind==='read'){
  const receipt=receipts[readReceipt++];if(!receipt){receiptDiscrepancies.push({decision:i+1,reason:'missing-receipt'});continue;}
  const outcome={performed:receipt.performed,reported:receipt.reported},confirmed=newActor.confirm(newEval,receipt.freshObservation,outcome);if(!isDeepStrictEqual(confirmed,receipt.confirmation))receiptDiscrepancies.push({decision:i+1,reason:'confirmation-mismatch'});
  if(oldEval.score.pass&&oldEval.score.action?.kind==='read')oldActor.confirm(oldEval,receipt.freshObservation,outcome);
 }
}
const readChecks=[],coverage=new Map();
for(const a of actions.filter(x=>x.actual?.kind==='read')){
 const d=decisions.find(x=>x.userActions===a.userActions-1&&x.score?.pass&&x.score?.action?.kind==='read'),text=String(a.actual.pageText||''),quotes=(d?.row?.step?.reviewItems||[]).map(x=>String(x.quote||'').trim()).filter(Boolean),key=JSON.stringify([d?.view?.view,a.actual.key,d?.view?.values,d?.view?.customText]);
 const bound=quotes.length>0&&quotes.every(q=>text.includes(q)&&text.indexOf(q)===text.lastIndexOf(q));
 if(!bound){readChecks.push({userAction:a.userActions,status:'requires-manual-semantic-audit',reason:'No uniquely observable quote evidence in retained original read'});continue;}
 const previous=coverage.get(key)||new Set(),fresh=quotes.some(q=>!previous.has(q));for(const q of quotes)previous.add(q);coverage.set(key,previous);readChecks.push({userAction:a.userActions,status:fresh?'new-retained-observed-quote':'same-object-content-repeat',sourceIdsOrWordingCounted:false});
}
const result={protocol:freeze.protocol,offlineOnly:true,modelCalls:0,decisions:decisions.length,firstDifferentDecision:firstDifference,selectedScoreDiscrepancies:selectedDiscrepancies,readReceiptDiscrepancies:receiptDiscrepancies,selectedReproduced:selectedDiscrepancies.length===0&&receiptDiscrepancies.length===0,originalFullTrajectoryExecuted:false,baselineCounterfactualAfterFirstDifference:true,comparisons,actualReadCount:readChecks.length,readChecks,semanticAuditLimit:'B audit matches uniquely retained actual page quotes within the real cue/native state; partial overlapping/rephrased evidence or missing quotes require manual review. C additionally replays its live DOM-object coverage receipts. This audit never alters an actor action or baseline result.'};
await writeFile(out+'-audit/offline-protocol-replay.json',JSON.stringify(result,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify({protocol:result.protocol,decisions:result.decisions,firstDifferentDecision:firstDifference,selectedReproduced:result.selectedReproduced,actualReadCount:result.actualReadCount,baselineCounterfactualAfterFirstDifference:true}));
