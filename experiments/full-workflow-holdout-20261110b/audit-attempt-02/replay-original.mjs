// Offline recomputation only: no browser, bridge, product or model imports.
import {readFile,writeFile} from 'node:fs/promises';
import {isDeepStrictEqual} from 'node:util';
import {grade} from '../score.mjs';
import {verifyFreeze} from '../verify.mjs';
await verifyFreeze();
const base=new URL('../',import.meta.url),readRows=async name=>{try{return (await readFile(new URL('attempt-02/'+name,base),'utf8')).split('\n').filter(Boolean).map(JSON.parse);}catch(e){if(e.code==='ENOENT')return [];throw e;}};
const decisions=await readRows('decisions.jsonl'),actions=await readRows('user-actions.jsonl'),turns=await readRows('turns.jsonl');
const discrepancies=[];
for(const[i,d]of decisions.entries()){
 const score=grade(d.row,d.view,d.events,d.server,new Set(d.readKeys||[]));
 if(!isDeepStrictEqual(score,d.score))discrepancies.push({decision:i+1,recorded:d.score,recomputed:score});
}
const accepted=decisions.filter(d=>d.score.pass&&!d.score.terminal),actionMismatches=[];
for(const[i,d]of accepted.entries()){
 const actual=actions[i]?.actual;
 if(!actual||actual.kind!==d.score.action.kind||actual.key!==d.score.action.key)actionMismatches.push(i+1);
}
const tail=decisions.slice(-2),fingerprint=d=>JSON.stringify([d.row,d.view,d.server]);
const last=decisions.at(-1),out={schema:1,mode:'offline original-frozen-scorer recomputation',productOrModelStarted:false,decisions:decisions.length,scoreDiscrepancies:discrepancies,acceptedActionCount:accepted.length,actualActionCount:actions.length,actionMismatches,completionTurns:turns.filter(x=>x.kind==='completion').length,allCompletionUtterancesUnchanged:turns.filter(x=>x.kind==='completion').every(x=>x.text==='我完成了'),onlyInitialAndCompletionTurns:turns.every(x=>['initial goal','completion'].includes(x.kind)),lastTwoNativeAndGuidanceStatesIdentical:tail.length===2&&fingerprint(tail[0])===fingerprint(tail[1]),terminalPass:last?.score.pass===true&&last?.score.terminal===true,lastOriginalReason:last?.score.reason??null,reproduced:discrepancies.length===0&&actionMismatches.length===0};
await writeFile(new URL('./original-score-replay.json',import.meta.url),JSON.stringify(out,null,2)+'\n',{flag:'wx'});console.log(JSON.stringify(out));
