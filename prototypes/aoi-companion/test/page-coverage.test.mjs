import test,{before} from 'node:test';
import assert from 'node:assert/strict';
import {access,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {pageObservationScript} from '../lib/chrome-observer.mjs';
import {taskTargetScript} from '../lib/task-cue.mjs';
import {validateAttention,attentionKey,buildInput} from '../lib/attention.mjs';
import {validateGuidance} from '../lib/guidance.mjs';

const full={scope:'visible_declared_fields',visibleControls:1,visibleFields:1,namedFields:1,unnamedFields:0,
  unsupportedFields:0,returnedFields:1,unsupportedFrames:0,unsupportedGroups:0,observedRequiredEmpty:0,observedInvalid:0,truncated:false,complete:true};
const attention=coverage=>({version:1,source:'manual',timestamp:1000,confidence:1,dwellMs:0,page:{title:'Test',coverage},region:{id:'r',label:'Test'}});
test('coverage schema whitelists counts and refuses inconsistent completeness',()=>{
  const safe=validateAttention(attention({...full,value:'PRIVATE',fileName:'SECRET',names:['HIDDEN']}),1000);
  assert.deepEqual(safe.page.coverage,full);
  assert.doesNotMatch(JSON.stringify(safe),/PRIVATE|SECRET|HIDDEN/);
  assert.equal(validateAttention(attention({...full,truncated:true}),1000).page.coverage.complete,false);
  assert.equal(validateAttention(attention({...full,visibleFields:2}),1000).page.coverage,undefined);
  assert.equal(validateAttention(attention({...full,unsupportedFields:-1}),1000).page.coverage,undefined);
  const changed=validateAttention(attention({...full,unsupportedFrames:1}),1000);
  assert.notEqual(attentionKey(safe),attentionKey(changed));
  assert.deepEqual(JSON.parse(buildInput(changed,'Next')).evidence.pageCoverage,changed.page.coverage);
});
test('omission detail survives the whitelist and rejects inconsistent or partial counters',()=>{
  const detail={omittedFields:0,omittedContent:0,omittedShellNavigation:37,evidenceTruncated:true};
  const safe=validateAttention(attention({...full,...detail}),1000);
  assert.equal(safe.page.coverage.complete,true);
  assert.deepEqual(Object.fromEntries(Object.keys(detail).map(key=>[key,safe.page.coverage[key]])),detail);
  for(const change of [
    {omittedFields:1},{omittedContent:1},{omittedShellNavigation:-1},{omittedShellNavigation:'37'},
    {evidenceTruncated:false},{evidenceTruncated:'true'},{omittedContent:undefined},
  ]) assert.equal(validateAttention(attention({...full,...detail,...change}),1000).page.coverage,undefined);
  assert.equal(validateAttention(attention({...full,omittedFields:0}),1000).page.coverage,undefined);
});
let chrome;
for(const path of [process.env.SAGE_TEST_CHROME,'/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].filter(Boolean)){
  try{await access(path);chrome=path;break;}catch{}
}
const check=(name,fn)=>test(name,{skip:!chrome},fn);
let results;
before(async()=>{
  if(!chrome)return;
  const fields='<!doctype html><form><label>Agreement<input id="agreement" type="checkbox" checked></label><label>Project name<input id="project" data-val="true" data-val-required="PRIVATE_ERROR_MESSAGE"></label><input id="unnamed" value="PRIVATE_INPUT_VALUE"><div role="textbox" aria-label="Custom editor">PRIVATE_EDITABLE_VALUE</div></form><iframe id="nested" hidden src="/nested"></iframe>';
  const script=`
    addEventListener('load',()=>{
      try{
        const read=(${pageObservationScript()});
        const initial=read(),fieldFrame=document.getElementById('fields'),doc=fieldFrame.contentDocument;
        document.getElementById('opaque').hidden=false;doc.getElementById('nested').hidden=false;
        const unsupportedFrames=read().coverage;
        document.getElementById('opaque').remove();doc.getElementById('nested').remove();
        doc.body.innerHTML=Array.from({length:30},(_,i)=>'<label>Field '+i+'<input required></label>').join('');
        const truncated=read().coverage;
        doc.body.innerHTML='<input value="PRIVATE_UNNAMED_VALUE">';
        const unnamed=read();
        doc.body.innerHTML='<table><tr><th>Summary:</th><td colspan="3"><input><em>*</em><select aria-required="true"><option value="">Choose invoice status</option></select><em>*</em><select aria-required="true"><option value="">Choose paper status</option></select></td></tr></table>';
        const mixedRow=read();
        doc.body.innerHTML='<label>Existing choice<input type="checkbox" checked></label><label>Ready field<input required value="PRIVATE_READY_VALUE"></label>';
        const fullyObserved=read();
        doc.body.insertAdjacentHTML('beforeend','<table><tr><th>Payee:</th><td colspan="3"><input type="hidden" value="PRIVATE_ACCOUNT_VALUE"><span>Displayed details<span>PRIVATE_DISPLAY_VALUE</span></span><em><span>*</span></em><input type="button" value="Choose"><input type="button" value="Reset"></td></tr><tr><th>Project:</th><td><input type="hidden" value="PRIVATE_PROJECT_VALUE"><span>PRIVATE_PROJECT_DISPLAY</span><input type="button" value="Choose"></td></tr></table>');
        const customGroups=read(),pickerChecks=[];
        for(const target of customGroups.evidence.filter(e=>e.label==='Choose')){
          const code=${JSON.stringify(taskTargetScript({testPlaceholder:true}))}.replace('{"testPlaceholder":true}',JSON.stringify({
            url:location.href,epoch:performance.timeOrigin,target,inspect:true,requireUnique:true
          }));
          pickerChecks.push({section:target.ui.section,result:(0,eval)('('+code+')')()});
        }
        const outerLinks='<nav>'+Array.from({length:42},(_,i)=>'<a href="/catalog/'+i+'">Site link '+i+'</a>').join('')+'</nav>';
        const readyMain='<main><h2>Final review</h2><label>Reviewed<input type="checkbox" checked required></label><button>Submit</button></main>';
        doc.body.innerHTML=outerLinks+readyMain;
        const shellOnlyOmissions=read();
        doc.querySelector('nav').insertAdjacentHTML('beforeend','<button>Add detail</button>');
        const omittedShellAction=read();
        doc.body.innerHTML=outerLinks+'<main>'+Array.from({length:30},(_,i)=>'<h2>Detail section '+i+'</h2>').join('')+'<button>Add detail</button></main>';
        const omittedSummaryAction=read();
        doc.body.innerHTML='<main>'+outerLinks+'<label>Reviewed<input type="checkbox" checked required></label></main>';
        const contentNavigation=read();
        doc.body.innerHTML=outerLinks+readyMain;
        doc.querySelector('nav').insertAdjacentHTML('beforeend','<a href="/next" aria-current="step">Next task step</a>');
        const workflowNavigation=read();
        doc.body.innerHTML=outerLinks;
        const navigationOnly=read();
        const result={initial,unsupportedFrames,truncated,unnamed,mixedRow,fullyObserved,customGroups,pickerChecks,
          shellOnlyOmissions,omittedShellAction,omittedSummaryAction,contentNavigation,workflowNavigation,navigationOnly};
        document.getElementById('result').textContent=JSON.stringify(result);
      }catch(error){document.getElementById('result').textContent=JSON.stringify({error:error.stack});}
    });
  `;
  const html='<!doctype html><iframe id="fields" src="/fields"></iframe><iframe id="opaque" hidden sandbox srcdoc="<button>Opaque</button>"></iframe><pre id="result"></pre><script>'+script+'</script>';
  const server=createServer((req,res)=>{res.setHeader('Content-Type','text/html; charset=utf-8');res.end(req.url==='/fields'?fields:req.url==='/nested'?'<!doctype html><input aria-label="Nested field">':html);});
  const profile=await mkdtemp(join(tmpdir(),'sage-coverage-'));
  try{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const {stdout}=await promisify(execFile)(chrome,['--headless=new','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--user-data-dir='+profile,'--dump-dom','http://127.0.0.1:'+server.address().port],{timeout:20000,maxBuffer:2*1024*1024});
    const raw=stdout.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1];
    assert.ok(raw,'Chrome did not return coverage results');
    results=JSON.parse(raw.replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&'));
    assert.equal(results.error,undefined,results.error);
    if(process.env.SAGE_COVERAGE_RESULT_PATH)await writeFile(process.env.SAGE_COVERAGE_RESULT_PATH,JSON.stringify({test:'isolated Chrome; boolean/count coverage only',...results},null,2)+'\n');
  }finally{await new Promise(resolve=>server.close(resolve));await rm(profile,{recursive:true,force:true});}
});
check('unnamed and unsupported visible fields prevent complete observation',()=>{
  assert.deepEqual(results.initial.coverage,{
    scope:'visible_declared_fields',visibleControls:4,visibleFields:4,namedFields:3,unnamedFields:1,
    unsupportedFields:1,returnedFields:3,unsupportedFrames:0,unsupportedGroups:0,observedRequiredEmpty:1,observedInvalid:0,
    omittedFields:0,omittedContent:0,omittedShellNavigation:0,evidenceTruncated:false,truncated:false,complete:false
  });
  const checked=results.initial.evidence.find(e=>e.label==='Agreement');
  assert.equal(checked.ui.fieldState.checked,true);
  assert.equal(checked.ui.fieldState.empty,false);
});
check('opaque and nested visible frames are disclosed rather than silently treated as covered',()=>{
  assert.equal(results.unsupportedFrames.unsupportedFrames,2);
  assert.equal(results.unsupportedFrames.complete,false);
});
check('coverage counts missing required fields beyond the bounded evidence list',()=>{
  assert.equal(results.truncated.visibleFields,30);
  assert.equal(results.truncated.returnedFields,24);
  assert.equal(results.truncated.observedRequiredEmpty,30);
  assert.equal(results.truncated.truncated,true);
  assert.equal(results.truncated.complete,false);
});
check('coverage survives zero named fields and never exports private field or validation contents',()=>{
  assert.equal(results.unnamed.evidence.length,0);
  assert.equal(results.unnamed.coverage.visibleFields,1);
  assert.equal(results.unnamed.coverage.unnamedFields,1);
  assert.equal(results.unnamed.coverage.complete,false);
  assert.doesNotMatch(JSON.stringify(results),/PRIVATE_/);
});
check('complete coverage is scoped to declared visible fields with independent current checkbox state',()=>{
  assert.equal(results.fullyObserved.coverage.scope,'visible_declared_fields');
  assert.equal(results.fullyObserved.coverage.complete,true);
  assert.equal(results.fullyObserved.coverage.observedRequiredEmpty,0);
  assert.equal(results.fullyObserved.evidence.find(e=>e.label==='Existing choice').ui.fieldState.checked,true);
});

check('a mixed table cell names only its primary text field and reports missing auxiliary captions',()=>{
  assert.deepEqual(results.mixedRow.evidence.map(e=>e.label),['Summary']);
  assert.equal(results.mixedRow.coverage.visibleFields,3);
  assert.equal(results.mixedRow.coverage.unnamedFields,2);
  assert.equal(results.mixedRow.coverage.observedRequiredEmpty,3);
  assert.equal(results.mixedRow.coverage.complete,false);
  assert.equal(results.mixedRow.evidence[0].ui.fieldState.required,true);
});

check('custom picker groups prevent complete coverage and scope repeated buttons without exposing display values',()=>{
  assert.equal(results.customGroups.coverage.unsupportedGroups,2);
  assert.equal(results.customGroups.coverage.complete,false);
  assert.deepEqual(results.customGroups.evidence.filter(e=>e.label==='Choose').map(e=>e.ui.section),['Payee','Project']);
  assert.ok(results.customGroups.evidence.filter(e=>e.label==='Choose').every(e=>!e.ui.ambiguous));
  assert.doesNotMatch(JSON.stringify(results.customGroups),/PRIVATE_/);
  assert.deepEqual(results.pickerChecks.map(check=>check.section),['Payee','Project']);
  assert.ok(results.pickerChecks.every(check=>check.result.label==='Choose'&&!check.result.error));
});

check('forty-two surrounding site links do not imply omitted task fields or content',()=>{
  const result=results.shellOnlyOmissions,c=result.coverage;
  assert.equal(c.visibleFields,1);assert.equal(c.returnedFields,1);
  assert.equal(c.omittedFields,0);assert.equal(c.omittedContent,0);
  assert.equal(c.omittedShellNavigation,36);assert.equal(c.evidenceTruncated,true);
  assert.equal(c.truncated,false);assert.equal(c.complete,true);
  assert.ok(result.evidence.some(e=>e.label==='Submit'));
  const safe=validateAttention(attention(c),1000);
  assert.equal(safe.page.coverage.complete,true);
  assert.equal(safe.page.coverage.evidenceTruncated,true);
});
check('omitted business controls still prevent an end even on a zero-field summary',()=>{
  for(const result of [results.omittedShellAction,results.omittedSummaryAction]){
    assert.ok(!result.evidence.some(e=>e.label==='Add detail'));
    assert.ok(result.coverage.omittedContent>0);assert.equal(result.coverage.truncated,true);
    assert.equal(result.coverage.complete,false);
  }
  const result=results.omittedSummaryAction;
  assert.equal(result.coverage.visibleFields,0);
  const selected=validateAttention({...attention(result.coverage),page:{...attention(result.coverage).page,id:'summary',evidence:result.evidence}},1000);
  const current=selected.page.evidence.find(e=>e.kind==='heading');
  const progress={pageKey:'summary-key',current:null,completed:[{id:'last',status:'completed',origin:'user-confirmed',uiAction:'read',stopBeforeSubmit:true,
    pageId:'summary',pageKey:'summary-key',reviewItems:[{sourceId:current.id,quote:current.label}],missing:[]}]};
  const response={status:'ready',summary:'本次准备先到这里，尚未提交。',mode:'steps',sourceIds:[current.id],nextStep:null,clarification:null,missing:[],preparationBoundary:true};
  const grounded=validateGuidance(response,{selection:selected,decision:{mode:'steps',revision:0},formContext:{knownText:['继续填写详情，不要提交'],taskProgress:progress}});
  assert.equal(grounded.preparationBoundary,undefined);assert.equal(grounded.replan.reason,'incomplete_observation');
});
check('task-local navigation, current-step links and navigation-only pages remain incomplete when omitted',()=>{
  for(const result of [results.contentNavigation,results.workflowNavigation,results.navigationOnly]){
    assert.ok(result.coverage.omittedContent>0);
    assert.equal(result.coverage.truncated,true);assert.equal(result.coverage.complete,false);
  }
  assert.equal(results.contentNavigation.coverage.omittedShellNavigation,0);
  assert.equal(results.navigationOnly.coverage.omittedShellNavigation,0);
});
