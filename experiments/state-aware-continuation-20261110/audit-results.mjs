// Post-collection audit only. It does not change the pre-registered scorer.
import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {createHash} from 'node:crypto';import {grade} from './score.mjs';import {cases} from './cases.mjs';
const read=path=>readFile(new URL(path,import.meta.url),'utf8');const rows=async path=>(await read(path)).trim().split('\n').filter(Boolean).map(JSON.parse);
const freeze=JSON.parse(await read('freeze.json'));for(const[file,hash]of Object.entries(freeze.files))assert.equal(createHash('sha256').update(await read(file)).digest('hex'),hash,file);
const finished=await rows('results/decisions.jsonl'),partial=await rows('attempt-01-infrastructure/decisions.jsonl');
for(const r of [...partial,...finished])assert.deepEqual(grade(r.domain,r.row,r.view,r.events,r.server),r.score);
const pturns=await rows('attempt-01-infrastructure/turns.jsonl'),errors=await rows('attempt-01-infrastructure/infrastructure-errors.jsonl');
assert.equal(pturns.filter(t=>t.kind==='initial goal').length,1);assert.ok(pturns.filter(t=>t.kind==='completion').every(t=>t.text==='我完成了'));assert.equal(errors.length,1);assert.equal(errors[0].code,'MODEL_ERROR');
const conditions=['stale','aligned'].map(condition=>{
 const a=finished.filter(r=>r.condition===condition),first=a.find(r=>!r.score.pass),last=a.at(-1),c=cases[last.domain],file=c.fields.find(f=>f.type==='file');
 const valuesCorrect=c.fields.every(f=>last.view.values[f.key]===f.value),fileAccepted=last.server.upload?.name===file.value&&last.server.upload.bytes>0&&/已接收/.test(last.view.uploadStatus),customConfirmed=last.view.values.custom===true&&last.view.customText===c.custom.value&&last.server.customReviewed;
 return {condition,observations:a.length,userActions:last.userActions,extraTurns:last.extraTurns,firstFailure:first?{afterActions:first.userActions,reason:first.score.reason,instruction:first.row.instruction,reply:first.row.reply}:null,valuesCorrect,fileAccepted,customConfirmed,independentDraftReady:!!(valuesCorrect&&fileAccepted&&customConfirmed),priorChanges:last.server.priorChanges,submissions:last.server.submissions,frameDocuments:[...new Set(a.map(r=>r.view.frameUrl.split('/').at(-1)))],finalScorerPass:!!(last.score.pass&&last.score.terminal)};
});
console.log(JSON.stringify({product:freeze.version,attempts:2,conditionStarts:3,interrupted:{condition:'stale',observations:partial.length,completionMessages:pturns.filter(t=>t.kind==='completion').length,error:errors[0].code,finalDomAfterErrorObserved:false,lastObservedAfterActions:partial.at(-1).userActions},completedPanel:{observations:finished.length,strictPass:conditions.filter(c=>c.finalScorerPass).length,independentDraftReady:conditions.filter(c=>c.independentDraftReady).length,conditions}},null,2));
