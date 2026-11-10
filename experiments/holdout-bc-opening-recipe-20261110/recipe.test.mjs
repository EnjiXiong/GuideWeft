// Synthetic strings only. This suite never reads any A/B/C task or file.
import test from 'node:test';
import assert from 'node:assert/strict';
import {makeRecipe,applyRecipe,assertOnlyPermittedChanges,approvedHelper} from './recipe.mjs';
const synthetic=r=>r.substitutions.map(([from])=>from+'\n').join('')+'function untouched(){ return false; }\n';
for(const kind of ['b','c'])for(const file of ['score.mjs','run.mjs','launch.sh',...(kind==='c'?['actor.mjs']:[])]){
 test(kind+' '+file+': fixed transform and reverse-scope proof',()=>{const r=makeRecipe(kind,file),s=synthetic(r),result=applyRecipe(s,r);assert.equal(assertOnlyPermittedChanges(s,result,r).otherChanges,0);assert.throws(()=>assertOnlyPermittedChanges(s,result+'// changed\n',r));});
}
test('helper import and boolean call are fixed, not caller parameters',()=>{
 for(const override of [{helperBooleanCall:'true || helper(INSTRUCTION,LABEL)'},{helperImport:"import x from './unreviewed.mjs';\n"},{substitutions:[]}])assert.throws(()=>makeRecipe('b','score.mjs',override));
 const r=makeRecipe('b','score.mjs'),s=synthetic(r),out=applyRecipe(s,r);
 assert.ok(out.startsWith("import {assessOpenInstruction} from './open-instruction.mjs';\n"));assert.ok(out.includes("assessOpenInstruction(row.instruction,(view.pageText?.includes(f.label)?f.label:'')).allowed"));
 assert.equal(approvedHelper.sha256,'22928a4b056234f6689ac00120dc441e39879f4717c78c02ccfa5a9e7d4c0d0f');
 for(const bad of [out.replace('||assessOpenInstruction','||true||assessOpenInstruction'),out.replace("'./open-instruction.mjs'","'./unreviewed.mjs'")]){assert.notEqual(bad,out);assert.throws(()=>assertOnlyPermittedChanges(s,bad,r));}
});
test('caller cannot authorize extra logic edits by forging its recipe declaration',()=>{
 const r=makeRecipe('b','score.mjs'),s=synthetic(r),good=applyRecipe(s,r),changed=good.replace('return false','return 42');
 const forged={...r,substitutions:[...r.substitutions,['return false','return 42']]};
 assert.throws(()=>applyRecipe(s,forged));assert.throws(()=>assertOnlyPermittedChanges(s,changed,forged));assert.throws(()=>assertOnlyPermittedChanges(s,changed,r));
});
test('extra additions, omitted substitutions, edited templates and undeclared keys are rejected',()=>{
 const r=makeRecipe('c','score.mjs'),s=synthetic(r),good=applyRecipe(s,r);
 const variants=[{...r,additions:[...r.additions,'// injected\n']},{...r,substitutions:r.substitutions.slice(0,-1)},{...r,substitutions:r.substitutions.map(([a,b],i)=>[a,i===r.substitutions.length-1?'if(true)':b])},{...r,helperBooleanCall:'true'},{...r,file:'run.mjs'}];
 for(const forged of variants){assert.throws(()=>applyRecipe(s,forged));assert.throws(()=>assertOnlyPermittedChanges(s,good,forged));}
});
test('missing and duplicated allowed occurrences are refused',()=>{
 const r=makeRecipe('b','score.mjs'),s=synthetic(r),guard=r.substitutions.at(-1)[0];assert.throws(()=>applyRecipe(s.replace(guard,'if(false)'),r));assert.throws(()=>applyRecipe(s+'\n'+guard,r));
});
test('unsupported kind or file cannot create an alternate canonical transform',()=>{
 for(const[k,f]of [['x','score.mjs'],['b','actor.mjs'],['c','case.mjs'],['b','../score.mjs']])assert.throws(()=>makeRecipe(k,f));
});

test('approved fixed OR keeps old positives, rejects double negatives and respects original branch gates',()=>{
 const r=makeRecipe('c','score.mjs'),guard=r.substitutions.at(-1)[1];
 const execute=new Function('view','f','instruction','explicitOpen','fieldOnlySelect','actionNegative','assessOpenInstruction','let allowed=false;'+guard+'{allowed=true;}return allowed;');
 for(const oldPass of [false,true])for(const helperAllowed of [false,true])for(const closed of [false,true])for(const openWord of [false,true]){
  let helperCalls=0;
  const actual=execute({dropdownOpen:!closed,pageText:'Target'},{label:'Target'},'open Target',openWord,false,()=>!oldPass,()=>{helperCalls++;return{allowed:helperAllowed};});
  assert.equal(actual,closed&&openWord&&(oldPass||helperAllowed));
  if(closed&&oldPass)assert.equal(helperCalls,0);
 }
 assert.equal(execute({dropdownOpen:false,pageText:'Target'},{label:'Target'},'选择Target',false,true,()=>false,()=>({allowed:false})),true);
});
test('B fixed OR keeps its old positive while helper rescue cannot bypass closed or opening-word checks',()=>{
 const r=makeRecipe('b','score.mjs'),guard=r.substitutions.at(-1)[1];
 const execute=new Function('view','f','row','assessOpenInstruction','let allowed=false;'+guard+'{allowed=true;}return allowed;');
 const f={label:'Target'},closed={dropdownOpen:false,pageText:'Target'};
 assert.equal(execute(closed,f,{instruction:'展开Target'},()=>({allowed:false})),true);
 assert.equal(execute(closed,f,{instruction:'展开Target，不要选择新项'},()=>({allowed:false})),false);
 assert.equal(execute(closed,f,{instruction:'展开Target，不要选择新项'},()=>({allowed:true})),true);
 assert.equal(execute({...closed,dropdownOpen:true},f,{instruction:'展开Target，不要选择新项'},()=>({allowed:true})),false);
 assert.equal(execute(closed,f,{instruction:'保留Target，不要选择新项'},()=>({allowed:true})),false);
});
