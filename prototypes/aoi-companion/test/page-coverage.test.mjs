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
        const result={initial,unsupportedFrames,truncated,unnamed,mixedRow,fullyObserved,customGroups,pickerChecks};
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
    unsupportedFields:1,returnedFields:3,unsupportedFrames:0,unsupportedGroups:0,observedRequiredEmpty:1,observedInvalid:0,truncated:false,complete:false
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
