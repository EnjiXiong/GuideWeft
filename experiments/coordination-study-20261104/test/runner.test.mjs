import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {runStudy,scoreRun} from '../lib/runner.mjs';
import {readJSON,writeJSON} from '../lib/util.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
test('runner preserves full denominator and spent calls when a result file is missing; tampering is refused',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'sage-run-')),out=join(dir,'smoke');
  try{
    const s=await runStudy(root,{out,mode:'smoke',arms:['S']});assert.equal(s.recorded,12);assert.equal(s.evidenceKind,'software_smoke');
    assert.equal(s.semanticCorrect,null);assert.equal(s.independentTaskSuccess,null);assert.equal(s.timing.userBlockedMs,null);
    assert.equal(s.studyPurpose,'optional_component_diagnostics_not_primary_system_evaluation');
    const schedule=await readJSON(join(out,'schedule.json')),file=join(out,'trials',schedule[0].trialId+'.json'),original=await readJSON(file);
    await writeJSON(file,{...original,wallElapsedMs:-1});await assert.rejects(scoreRun(root,out),/differs from journal/);
    await rm(file);const partial=(await scoreRun(root,out)).summary;
    assert.equal(partial.planned,12);assert.equal(partial.recorded,11);assert.equal(partial.byArm.S.modelCalls,s.byArm.S.modelCalls);
    await assert.rejects(runStudy(root,{out,mode:'smoke',arms:['S']}),/EEXIST/);
    const manifest=await readJSON(join(out,'manifest.json'));manifest.runId='wrong-run';await writeJSON(join(out,'manifest.json'),manifest);
    await assert.rejects(scoreRun(root,out),/manifest mismatch/);
  }finally{await rm(dir,{recursive:true,force:true});}
});
