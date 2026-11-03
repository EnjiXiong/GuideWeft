import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {patchTrackerDiagnostics} from '../scripts/tracker-diagnostics.mjs';
test('pinned instrumentation retains the original filter and clipping, exposing separate copies',async()=>{
 const source=await readFile(new URL('../vendor/WebEyeTrack/js/src/WebEyeTrack.ts',import.meta.url),'utf8');
 const patched=patchTrackerDiagnostics(source);
 assert.ok(patched.includes('rawNormPog: normPog[0].slice()'));
 assert.ok(patched.indexOf('const filteredNormPog = kalmanOutput.slice();')<patched.indexOf('kalmanOutput[0] = Math.max'));
 assert.equal(patched.replace('const filteredNormPog = kalmanOutput.slice();\n    ','').replace('\n      ...{rawNormPog: normPog[0].slice(), filteredNormPog},',''),source);
 assert.throws(()=>patchTrackerDiagnostics(patched),/no longer matches/);
});
