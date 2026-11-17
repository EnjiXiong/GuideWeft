import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createJournal,readJournal,unionMs,intervalSummary} from '../lib/journal.mjs';
test('journal serializes concurrent appends, refuses overwrite and detects mutation/truncation',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'sage-journal-')),path=join(dir,'events.jsonl');
  try{
    const j=await createJournal(path,{runId:'r',evidenceKind:'software_smoke'});
    await Promise.all(Array.from({length:20},(_,i)=>j.append('observation',{i})));
    await j.close();assert.equal((await readJournal(path)).length,21);
    await assert.rejects(createJournal(path,{runId:'r',evidenceKind:'software_smoke'}),/EEXIST/);
    const text=await readFile(path,'utf8');
    await writeFile(path,text.replace('"i":0','"i":99'));
    await assert.rejects(readJournal(path),/integrity/);
    await writeFile(path,text.slice(0,-1));await assert.rejects(readJournal(path),/Truncated/);
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('credentials, raw recordings and participant runs are refused',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'sage-private-'));
  try{
    await assert.rejects(createJournal(join(dir,'p'),{runId:'p',evidenceKind:'human_study'}),/evidence kind/);
    const j=await createJournal(join(dir,'s'),{runId:'r',evidenceKind:'software_smoke'});
    for(const data of [{apiKey:'secret'},{nested:{rawAudio:'binary'}},{text:'sk-'+'a'.repeat(30)}])assert.throws(()=>j.append('observation',data),/Forbidden|Credential/);
    await j.close();
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('overlapping inference and blocking intervals are not double counted',()=>{
  assert.equal(unionMs([[0,10],[5,20],[25,30]]),25);
  assert.deepEqual(intervalSummary([{kind:'model',start:0,end:10},{kind:'model',start:5,end:20}]),{modelSumMs:25,modelUnionMs:20,userBlockedMs:null});
  assert.equal(intervalSummary([{kind:'user_blocked',start:1,end:4},{kind:'user_blocked',start:2,end:6}]).userBlockedMs,5);
  assert.throws(()=>unionMs([[3,2]]),/Invalid interval/);
});
