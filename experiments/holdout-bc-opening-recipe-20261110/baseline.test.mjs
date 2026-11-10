// Author-only actual-byte checks. Generic reviewers use recipe.test.mjs only.
import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {verifyBaseline,verifyApprovedHelper,makeRecipe,applyRecipe,assertOnlyPermittedChanges} from './recipe.mjs';
test('reviewed helper has the exact cleared hash',async()=>assert.equal((await verifyApprovedHelper()).sha256,'22928a4b056234f6689ac00120dc441e39879f4717c78c02ccfa5a9e7d4c0d0f'));
for(const kind of ['b','c'])test(kind+': actual frozen source admits only the canonical guard/import delta',async()=>{
 const b=await verifyBaseline(kind);assert.equal(b.pinnedFiles,kind==='b'?13:20);
 for(const file of ['score.mjs','run.mjs','launch.sh',...(kind==='c'?['actor.mjs']:[])]){const source=await readFile(new URL(file,b.root),'utf8'),r=makeRecipe(kind,file),selected=applyRecipe(source,r);assert.equal(assertOnlyPermittedChanges(source,selected,r).otherChanges,0);}
});
