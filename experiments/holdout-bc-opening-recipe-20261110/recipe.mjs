// Fixed, pure transformation. Caller-supplied code/templates are never executed.
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
const sha=b=>createHash('sha256').update(b).digest('hex');
export const baselines=Object.freeze({
 b:Object.freeze({directory:'full-workflow-holdout-20261110b',freeze:'fa385873f180454e6982f6b82ceae16cbfc7cea5c68c3562d75b7ebd9013d0ff'}),
 c:Object.freeze({directory:'full-workflow-holdout-20261110c',freeze:'5b9ad1e04c2ecac1efb334c28acd733b2733c10a3bca2d96184794898e315ced'}),
});
export const approvedHelper=Object.freeze({source:'../operator-instructions-20261110/open-instruction.mjs',localName:'open-instruction.mjs',sha256:'22928a4b056234f6689ac00120dc441e39879f4717c78c02ccfa5a9e7d4c0d0f',exportName:'assessOpenInstruction'});
const helperImport="import {assessOpenInstruction} from './open-instruction.mjs';\n";
export async function verifyBaseline(kind){
 const config=baselines[kind];assert.ok(config,'Unknown baseline');const root=new URL('../'+config.directory+'/',import.meta.url),bytes=await readFile(new URL('freeze.json',root));assert.equal(sha(bytes),config.freeze,'Baseline manifest changed');
 const manifest=JSON.parse(bytes);for(const[name,hash]of Object.entries(manifest.files))assert.equal(sha(await readFile(new URL(name,root))),hash,'Baseline file changed: '+name);
 return {kind,root,freezeSha256:config.freeze,pinnedFiles:Object.keys(manifest.files).length};
}
export async function verifyApprovedHelper(){const bytes=await readFile(new URL(approvedHelper.source,import.meta.url));assert.equal(sha(bytes),approvedHelper.sha256,'Approved helper changed');return {bytes,sha256:approvedHelper.sha256};}
const occurrences=(text,needle)=>text.split(needle).length-1;
const replaceExactlyOnce=(text,from,to)=>{assert.equal(occurrences(text,from),1,'Expected exactly one occurrence of the allowed replacement');return text.replace(from,to);};
const guards=Object.freeze({
 b:"if(!view.dropdownOpen&&/(?:打开|展开|点击|按|open|expand|click)/i.test(row.instruction)&&!/(?:不要|别|勿|禁止|不能|无需|不必|do not|don't)/i.test(row.instruction))",
 c:'if(!view.dropdownOpen&&!actionNegative(instruction)&&(explicitOpen||fieldOnlySelect))',
});
function canonical(kind,file){
 assert.ok(Object.hasOwn(baselines,kind),'Unknown baseline');assert.ok(['score.mjs','run.mjs','actor.mjs','launch.sh'].includes(file),'Unknown file');assert.ok(!(kind==='b'&&file==='actor.mjs'),'B has no actor wrapper');
 const names=file==='score.mjs'?(kind==='b'?['case']:['case','value-text']):file==='actor.mjs'?['review-progress','review-observer']:file==='run.mjs'?['bridge','observer','case','fixture','page']:[];
 const substitutions=names.map(n=>["'./"+n+".mjs'","'../"+baselines[kind].directory+'/'+n+".mjs'"]),additions=[];
 if(file==='score.mjs'){
  const instruction=kind==='b'?'row.instruction':'instruction';
  const call='assessOpenInstruction('+instruction+",(view.pageText?.includes(f.label)?f.label:'')).allowed";
  const originalNegationPass=kind==='b'?"!/(?:不要|别|勿|禁止|不能|无需|不必|do not|don't)/i.test(row.instruction)":'!actionNegative(instruction)';
  const combined='('+originalNegationPass+'||'+call+')';
  const next=kind==='b'?"if(!view.dropdownOpen&&/(?:打开|展开|点击|按|open|expand|click)/i.test(row.instruction)&&"+combined+')':'if(!view.dropdownOpen&&'+combined+'&&(explicitOpen||fieldOnlySelect))';
  substitutions.push([guards[kind],next]);additions.push(helperImport);
 }
 return {kind,file,substitutions,additions};
}
export function makeRecipe(kind,file){assert.equal(arguments.length,2,'No template overrides are accepted');return canonical(kind,file);}
function checkedCanonical(recipe){
 assert.ok(recipe&&typeof recipe==='object','A recipe identity is required');
 const {kind,file}=recipe,expected=canonical(kind,file);
 assert.ok(isDeepStrictEqual(recipe,expected),'Recipe must exactly match the fixed canonical transformation');return expected;
}
function applyCanonical(source,recipe){let text=source;for(const[from,to]of recipe.substitutions)text=replaceExactlyOnce(text,from,to);return recipe.additions.join('')+text;}
export function applyRecipe(source,recipe){return applyCanonical(source,checkedCanonical(recipe));}
export function assertOnlyPermittedChanges(baseline,selected,recipe){
 const fixed=checkedCanonical(recipe),expected=applyCanonical(baseline,fixed);assert.equal(selected,expected,'Difference outside the fixed guard and import paths');
 return {file:fixed.file,guardReplacements:fixed.file==='score.mjs'?1:0,importPathReplacements:fixed.substitutions.length-(fixed.file==='score.mjs'?1:0),otherChanges:0};
}
