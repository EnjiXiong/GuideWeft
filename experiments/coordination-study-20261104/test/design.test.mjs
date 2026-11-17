import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {loadTasks,makeSchedule,validateDataset} from '../lib/data.mjs';
import {createFreeze,verifyFreeze} from '../lib/freeze.mjs';
import {readJSON,writeJSON,digest} from '../lib/util.mjs';
import {runStudy} from '../lib/runner.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
test('candidate corpus has the declared split and fully covered 288-row reproducible schedule',async()=>{
  assert.equal((await validateDataset(root)).test,24);
  const tasks=await loadTasks(root,'test'),s=makeSchedule(tasks);
  assert.equal(s.length,288);assert.deepEqual(s,makeSchedule(tasks));
  assert.notDeepEqual(s,makeSchedule(tasks,{seed:45}));
  for(const t of tasks)for(const a of ['R','S','S-no-local','S-no-timing'])assert.equal(s.filter(r=>r.taskId===t.id&&r.arm===a).length,3);
  assert.throws(()=>makeSchedule(tasks,{arms:[]}),/Invalid arms/);
  assert.throws(()=>makeSchedule(tasks,{seed:0}),/Invalid seed/);
});
test('pending human review blocks freezing rather than fabricating approval',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'sage-freeze-'));
  try{await assert.rejects(createFreeze(root,{reviewPath:join(root,'review/review-template.json'),model:'fixture',out:join(dir,'f.json')}),/Independent human review pending/);}finally{await rm(dir,{recursive:true,force:true});}
});
test('candidate test cannot be used in model development; formal requires reviewed freeze',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'sage-gate-'));
  try{
    await assert.rejects(runStudy(root,{out:join(dir,'dev'),mode:'development',split:'test'}),/cannot use candidate test/);
    await assert.rejects(runStudy(root,{out:join(dir,'formal'),mode:'formal',split:'test'}),/reviewed freeze/);
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('freeze consistency detects model, endpoint, code and human-review changes',async()=>{
  // Simulated approval exists ONLY inside this disposable unit-test directory.
  // It is not independent human review and is never retained as research data.
  const dir=await mkdtemp(join(tmpdir(),'sage-freeze-unit-'));
  try{
    const review=await readJSON(join(root,'review/review-template.json'));
    review.cases=review.cases.map(c=>({...c,decision:'approved',reviewerId:'UNIT_TEST_ONLY_PERSON',humanAttestation:true}));
    const reviewPath=join(dir,'simulated-unit-record.json'),out=join(dir,'unit-freeze.json');await writeJSON(reviewPath,review);
    const manifest=await createFreeze(root,{reviewPath,model:'UNIT_TEST_MODEL',out});
    assert.equal((await verifyFreeze(root,out,{model:'UNIT_TEST_MODEL'})).hash,manifest.hash);
    await assert.rejects(verifyFreeze(root,out,{model:'another'}),/Model differs/);
    await assert.rejects(verifyFreeze(root,out,{endpoint:'https://different.invalid/model'}),/Endpoint differs/);
    let changed=structuredClone(manifest);changed.sourceHashes['PROTOCOL.md']='wrong';delete changed.hash;changed.hash=digest(changed);await writeJSON(out,changed);
    await assert.rejects(verifyFreeze(root,out),/Code or protocol changed/);
    changed=structuredClone(manifest);changed.review.cases.forEach(c=>{c.humanAttestation=false;});changed.reviewHash=digest(changed.review);delete changed.hash;changed.hash=digest(changed);await writeJSON(out,changed);
    await assert.rejects(verifyFreeze(root,out),/Independent human review pending/);
  }finally{await rm(dir,{recursive:true,force:true});}
});
