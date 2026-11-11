import test, {before} from 'node:test';
import assert from 'node:assert/strict';
import {access,mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {pageEvidenceScript,PAGE_OVERVIEW} from '../lib/chrome-observer.mjs';
import {taskTargetScript} from '../lib/task-cue.mjs';

let chrome;
for (const path of [process.env.SAGE_TEST_CHROME,'/usr/bin/google-chrome','/usr/bin/chromium','/usr/bin/chromium-browser'].filter(Boolean)) {
  try {await access(path);chrome=path;break;} catch {}
}
const check=(name,fn)=>test(name,{skip:!chrome},fn);
let results;
before(async()=>{
  if(!chrome)return;
  const detail='<!doctype html><label>Entry title<input value="PRIVATE_INPUT_SENTINEL"></label><button>Add line item</button><a role="tab">Attachments</a><button>Complete purchase</button><table><tr><td>Amount</td><td>PRIVATE_TABLE_SENTINEL</td></tr></table>';
  const manyFields='<!doctype html>'+Array.from({length:30},(_,i)=>'<label>Secondary field '+(i+1)+'<input></label>').join('');
  const hidden='<!doctype html><h1>Hidden document</h1><button>Hidden action</button>';
  const script=`
    addEventListener('load',()=>{
      try {
        let events=0;for(const frame of document.querySelectorAll('iframe'))for(const event of ['click','input','change','submit'])frame.contentDocument.addEventListener(event,()=>events++);
        const read=(${pageEvidenceScript()}), overview=(${PAGE_OVERVIEW});
        const summarize=entries=>entries.map(e=>({label:e.label,kind:e.kind,widget:e.ui.widget}));
        const initial=read(), summary=overview();
        const inspections=[];
        for(const label of ['Add line item','Attachments','Complete purchase']){
          const target=initial.find(e=>e.label===label);
          const code=${JSON.stringify(taskTargetScript({testPlaceholder:true}))}
            .replace('{"testPlaceholder":true}',JSON.stringify({url:location.href,epoch:performance.timeOrigin,target,inspect:true,requireUnique:true}));
          inspections.push((0,eval)('('+code+')')());
        }
        const detailDoc=document.querySelector('iframe').contentDocument, original=detailDoc.body.innerHTML;
        detailDoc.body.innerHTML=Array.from({length:14},(_,i)=>'<button>Toolbar '+i+'</button>').join('')+
          '<h2>Request sections</h2><label>PRIVATE_NAME_LABEL</label><p><label>PRIVATE_AMOUNT_LABEL</label></p><label>PRIVATE_EXTRA_LABEL</label>'+
          Array.from({length:6},(_,i)=>'<a role="tab" aria-selected="'+(i===0?'true':'false')+'">Section '+i+'</a>').join('');
        const crowded=read(),crowdedSummary=overview();
        const tabInspections=[];
        for(const target of crowded.filter(e=>typeof e.ui.selected==='boolean')){
          const code=${JSON.stringify(taskTargetScript({testPlaceholder:true}))}
            .replace('{"testPlaceholder":true}',JSON.stringify({url:location.href,epoch:performance.timeOrigin,target,inspect:true,requireUnique:true}));
          tabInspections.push((0,eval)('('+code+')')());
        }
        const list=detailDoc.createElement('ul');
        for(const tab of detailDoc.querySelectorAll('[role=tab]')){
          tab.removeAttribute('role');tab.removeAttribute('aria-selected');
          const item=detailDoc.createElement('li');if(!list.children.length)item.className='hover';
          item.append(tab);list.append(item);
        }
        detailDoc.body.append(list);
        const unmarkedTabs=read(),unmarkedInspections=[];
        for(const target of unmarkedTabs.filter(e=>e.label.startsWith('Section '))){
          const code=${JSON.stringify(taskTargetScript({testPlaceholder:true}))}
            .replace('{"testPlaceholder":true}',JSON.stringify({url:location.href,epoch:performance.timeOrigin,target,inspect:true,requireUnique:true}));
          unmarkedInspections.push((0,eval)('('+code+')')());
        }
        const inventedSelection=unmarkedTabs.filter(e=>e.label.startsWith('Section ')).some(e=>Object.hasOwn(e.ui,'selected'));
        detailDoc.body.innerHTML=original;
        const nav=document.querySelector('nav'), plain=document.createElement('div');
        plain.innerHTML=nav.innerHTML;nav.replaceWith(plain);
        const unmarkedShell=read();
        document.getElementById('secondary').hidden=false;
        const multipleFrames=read();
        document.querySelectorAll('iframe').forEach(frame=>frame.remove());
        const main=document.createElement('main');main.innerHTML='<button>Main content action</button>';document.body.append(main);
        const sameDocument=read();
        main.remove();
        const navigationOnly=read();
        document.getElementById('result').textContent=JSON.stringify({
          initial:summarize(initial),unmarkedShell:summarize(unmarkedShell),multipleFrames:summarize(multipleFrames),
          sameDocument:summarize(sameDocument),navigationOnly:summarize(navigationOnly),
          summary:summary.text,inspections,events,crowded:summarize(crowded),crowdedSummary:crowdedSummary.text,tabInspections,
          unmarkedTabs:summarize(unmarkedTabs),unmarkedInspections,inventedSelection,
          crowdedPrivateExposed:JSON.stringify(crowded).includes('PRIVATE_')||JSON.stringify(crowdedSummary).includes('PRIVATE_'),
          privateContentExposed:JSON.stringify(initial).includes('PRIVATE_')||JSON.stringify(summary).includes('PRIVATE_')
        });
      }catch(error){document.getElementById('result').textContent=JSON.stringify({error:error.stack});}
    });
  `;
  const html='<!doctype html><nav>'+Array.from({length:30},(_,i)=>'<a href="/portal/'+i+'">Portal '+(i+1)+'</a> ').join('')+'<details><summary>More services</summary><a href="/extra">Hidden child</a></details></nav><iframe src="/detail"></iframe><iframe id="secondary" hidden src="/fields"></iframe><iframe hidden src="/hidden"></iframe><iframe style="width:0;height:0;border:0" src="/hidden"></iframe><pre id="result"></pre><script>'+script+'</script>';
  const server=createServer((request,response)=>{
    response.setHeader('Content-Type','text/html; charset=utf-8');
    response.end(request.url==='/detail'?detail:request.url==='/fields'?manyFields:request.url==='/hidden'?hidden:html);
  });
  const profile=await mkdtemp(join(tmpdir(),'sage-evidence-budget-'));
  try {
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const {stdout}=await promisify(execFile)(chrome,['--headless=new','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check','--user-data-dir='+profile,'--dump-dom','http://127.0.0.1:'+server.address().port],{timeout:20000,maxBuffer:2*1024*1024});
    const raw=stdout.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1];
    assert.ok(raw,'Chrome did not return the fixture result');
    results=JSON.parse(raw.replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&'));
    assert.equal(results.error,undefined,results.error);
    if(process.env.SAGE_BUDGET_RESULT_PATH)await writeFile(process.env.SAGE_BUDGET_RESULT_PATH,JSON.stringify({test:'isolated real Chrome; embedded evidence budget',...results},null,2)+'\n');
  }finally{
    await new Promise(resolve=>server.close(resolve));
    await rm(profile,{recursive:true,force:true});
  }
});
check('visible embedded fields and detail controls survive thirty outer navigation links',()=>{
  for(const entries of [results.initial,results.unmarkedShell]){
    const labels=entries.map(e=>e.label);
    for(const label of ['Entry title','Add line item','Attachments','Complete purchase'])assert.ok(labels.includes(label),label);
    assert.ok(entries.length<=24);
    assert.ok(labels.includes('More services'));
    const shell=labels.filter(label=>label.startsWith('Portal '));
    assert.ok(shell.length>0&&shell.length<=6);
  }
});
check('multiple visible documents share the bounded budget and hidden or zero-size frames do not compete',()=>{
  assert.equal(results.multipleFrames.length,24);
  assert.ok(results.multipleFrames.some(e=>e.label.startsWith('Secondary field ')));
  assert.ok(results.multipleFrames.some(e=>e.label==='Add line item'));
  assert.ok(results.multipleFrames.some(e=>e.label==='Attachments'));
  assert.doesNotMatch(JSON.stringify(results.initial),/Secondary field|Hidden/);
  assert.doesNotMatch(JSON.stringify(results.multipleFrames),/Hidden/);
});
check('same-document main content is preserved and pure navigation retains its original budget',()=>{
  assert.ok(results.sameDocument.some(e=>e.label==='Main content action'));
  assert.equal(results.navigationOnly.length,24);
});
check('embedded summary contains safe captions without detail table or input values',()=>{
  assert.match(results.summary,/Add line item/);
  assert.match(results.summary,/Attachments/);
  assert.doesNotMatch(results.summary,/Hidden|PRIVATE_/);
  assert.equal(results.privateContentExposed,false);
});
check('newly retained business controls can be revalidated without dispatching actions',()=>{
  assert.deepEqual(results.inspections.map(e=>e.label),['Add line item','Attachments','Complete purchase']);
  assert.ok(results.inspections.every(e=>!e.error));
  assert.equal(results.events,0);
});

check('six observed tabs precede crowded toolbar controls and remain locatable',()=>{
  for(let i=0;i<6;i++)assert.ok(results.crowded.some(e=>e.label==='Section '+i));
  assert.equal(results.tabInspections.length,6);
  assert.ok(results.tabInspections.every(e=>!e.error));
  assert.ok(results.crowded.length<=24);
});
check('unbound labels neither consume control slots nor leak through summary or heading context',()=>{
  assert.equal(results.crowdedPrivateExposed,false);
  assert.ok(results.crowded.every(e=>e.widget!=='label'));
  assert.doesNotMatch(results.crowdedSummary,/PRIVATE_/);
});

check('unmarked list entry groups survive toolbar crowding without inventing selected state',()=>{
  for(let i=0;i<6;i++)assert.ok(results.unmarkedTabs.some(e=>e.label==='Section '+i));
  assert.equal(results.unmarkedInspections.length,6);
  assert.ok(results.unmarkedInspections.every(e=>!e.error));
  assert.equal(results.inventedSelection,false);
  assert.ok(results.unmarkedTabs.length<=24);
});
