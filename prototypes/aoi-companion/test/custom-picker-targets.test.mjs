import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {validateAttention} from '../lib/attention.mjs';
import {describePageTarget} from '../lib/page-label.mjs';
import {pageObservationScript} from '../lib/chrome-observer.mjs';
import {taskTargetScript} from '../lib/task-cue.mjs';

test('custom trees and dialog cards are observed and cueable without authorizing automatic choice',async()=>{
 function inspect(describeSource,readSource,cueSource){
  try{
   const describe=(0,eval)('('+describeSource+')'),read=(0,eval)('('+readSource+')');
   const initial=read(),target=initial.evidence.find(e=>e.label==='Seat licenses');
   let clicks=0;document.getElementById('card').addEventListener('click',()=>clicks++);
   const cue=extra=>(0,eval)('('+cueSource.replace('{"placeholder":true}',JSON.stringify({url:location.href,epoch:performance.timeOrigin,target,...extra}))+')')();
   const located=cue({inspect:true,requireUnique:true}),denied=cue({activateNavigation:{proof:'not-navigation'}});
   document.getElementById('card').style.cursor='auto';
   const stale=cue({inspect:true});document.getElementById('card').style.cursor='pointer';
   const negatives=['plain','inherited','tableData','outside','fakeTree'].map(id=>describe(document.getElementById(id)));
   document.getElementById('branch').classList.add('tree-node-selected');
   const budget=initial.evidence.find(e=>e.label==='Lab services / Teaching materials');
   const budgetCue=cue({target:budget,inspect:true,requireUnique:true});
   const unprovenRadio=describe(document.getElementById('unprovenRadio'));
   document.getElementById('budgetChoice').checked=true;
   const rowTarget=initial.evidence.find(e=>e.label==='Dr Rowan');
   const rowCue=cue({target:rowTarget,inspect:true,requireUnique:true});
   document.getElementById('personRow').classList.add('datagrid-row-selected');
   const refreshed=read();
   const heading=document.querySelector('.panel-title');
   heading.textContent='Account statement';
   const ordinaryTable=describe(document.getElementById('personName'));
   heading.textContent='Choose access';
   // A category picker can have a tree plus many cards. A late visible card
   // must reach both the evidence validator and its independently checked cue.
   const cards=document.querySelector('.cards');
   for(let i=0;i<30;i++){const card=document.createElement('div');card.textContent='Catalogue choice '+i;cards.append(card);}
   const dense=read(),late=dense.evidence.find(e=>e.label==='Catalogue choice 29');
   const lateCue=cue({target:late,inspect:true,requireUnique:true});
   for(let i=30;i<90;i++){const card=document.createElement('div');card.textContent='Catalogue choice '+i;cards.append(card);}
   const overflow=read();
   document.getElementById('result').textContent=JSON.stringify({initial,target,located,denied,stale,negatives,clicks,refreshed,rowTarget,rowCue,ordinaryTable,budget,budgetCue,unprovenRadio,dense,late,lateCue,overflow});
  }catch(e){document.getElementById('result').textContent=JSON.stringify({error:e.stack});}
 }
 const html='<!doctype html><style>[hidden]{display:none!important}.window-mask{position:fixed;inset:0;z-index:9000}.window{position:absolute;left:10px;top:10px;width:700px;z-index:9002;background:white}.tree-node{cursor:pointer}.cards>div{cursor:pointer;padding:8px;margin:4px;border:1px solid}.parent-pointer{cursor:pointer}</style>'+
 '<div id="outside" style="cursor:pointer">Outside card</div><div class="window-mask"></div><div class="panel window"><div class="panel-header"><div class="panel-title">Choose access</div></div><div class="window-body">'+
 '<ul class="tree"><li><div id="branch" class="tree-node"><span class="tree-title">Hosted tools</span></div></li><li><div class="tree-node"><span class="tree-title">Local tools</span></div></li></ul>'+
 '<div class="cards"><div id="card">Seat licenses</div><div>Metered workspace</div><div>Duplicate</div><div>Duplicate</div><div hidden>Hidden choice</div><div aria-disabled="true">Unavailable choice</div></div>'+
 '<div id="plain">Plain prose</div><div class="parent-pointer"><span id="inherited">Inherited pointer</span></div>'+
 '<table><tr><td><div id="tableData" style="cursor:pointer">PRIVATE_TABLE_VALUE</div></td></tr></table>'+
 '<div class="tree-node"><span id="fakeTree" class="tree-title">Not in a tree</span></div>'+
 '<div class="datagrid-view"><div class="datagrid-header"><table><tr><td field="person"><div>Name</div></td><td field="email"><div>Email</div></td></tr></table></div><div class="datagrid-body"><table><tr id="personRow" class="datagrid-row"><td field="person"><div id="personName" class="datagrid-cell">Dr Rowan</div></td><td field="email"><div class="datagrid-cell">PRIVATE_EMAIL@example.invalid</div></td></tr></table></div></div>'+
 '<table><tr><th></th><th>Project name</th><th>Budget subject</th><th>Balance</th></tr><tr><td><input id="budgetChoice" type="radio" name="budget"></td><td>Lab services</td><td>Teaching materials</td><td>PRIVATE_BALANCE</td></tr></table>'+
 '<table><tr><td></td><td>Project name</td></tr><tr><td><input id="unprovenRadio" type="radio"></td><td>PRIVATE_UNPROVEN</td></tr></table>'+
 '<label>Required description<input required value=""></label><label>Existing note<input value="PRIVATE_INPUT_VALUE"></label>'+
 '<button>Confirm</button></div></div><pre id="result"></pre><script>('+inspect+')('+JSON.stringify(describePageTarget.toString())+','+JSON.stringify(pageObservationScript())+','+JSON.stringify(taskTargetScript({placeholder:true}))+');</script>';
 const server=createServer((req,res)=>res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html));
 const profile=await mkdtemp(join(tmpdir(),'sage-custom-picker-'));
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const {stdout}=await promisify(execFile)('/usr/bin/google-chrome',['--headless=new','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--user-data-dir='+profile,'--virtual-time-budget=500','--dump-dom','http://127.0.0.1:'+server.address().port],{timeout:20000,maxBuffer:2*1024*1024});
  const raw=stdout.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1];assert.ok(raw);
  const r=JSON.parse(raw.replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&'));
  assert.equal(r.error,undefined,r.error);
  assert.equal(r.target.ui.widget,'choice-card');assert.equal(r.located.label,'Seat licenses');
  assert.equal(r.denied.error,'navigation_changed');assert.equal(r.clicks,0);assert.equal(r.stale.error,'ambiguous_or_missing');
  assert.ok(r.negatives.every(v=>v===null));
  assert.equal(r.initial.evidence.find(e=>e.label==='Hosted tools').ui.widget,'treeitem');
  assert.equal(r.initial.evidence.find(e=>e.label==='Hosted tools').ui.selected,false);
  assert.equal(r.refreshed.evidence.find(e=>e.label==='Hosted tools').ui.selected,true);
  assert.ok(r.initial.evidence.filter(e=>e.label==='Duplicate').every(e=>e.ui.ambiguous));
  assert.equal(r.initial.evidence.find(e=>e.label==='Unavailable choice').ui.enabled,false);
  assert.ok(!r.initial.evidence.some(e=>e.label==='Hidden choice'));
  assert.ok(r.initial.evidence.find(e=>e.label==='Required description').ui.fieldState.empty);
  assert.equal(r.budget.ui.widget,'radio');
  assert.equal(r.budget.ui.fieldState.checked,false);
  assert.equal(r.budgetCue.label,'Lab services / Teaching materials');
  assert.equal(r.refreshed.evidence.find(e=>e.label===r.budget.label).ui.fieldState.checked,true);
  assert.equal(r.unprovenRadio,null);
  assert.equal(r.rowTarget.ui.widget,'picker-row');
  assert.equal(r.rowCue.label,'Dr Rowan');
  assert.equal(r.rowTarget.ui.selected,false);
  assert.equal(r.refreshed.evidence.find(e=>e.label==='Dr Rowan').ui.selected,true);
  assert.equal(r.ordinaryTable,null);
  assert.ok(r.dense.evidence.length>24);
  assert.equal(r.lateCue.label,'Catalogue choice 29');
  assert.equal(r.dense.coverage.truncated,false);
  assert.ok(r.dense.coverage.unnamedFields>0);
  const attention=validateAttention({version:1,source:'manual',timestamp:Date.now(),confidence:1,dwellMs:0,
    page:{id:'picker',title:'Choose access',evidence:r.dense.evidence,coverage:r.dense.coverage},
    region:{id:'picker',label:'Choose access',excerpt:'Current picker'}});
  assert.ok(attention.page.evidence.some(e=>e.label==='Catalogue choice 29'));
  assert.equal(r.overflow.evidence.length,64);
  assert.equal(r.overflow.coverage.truncated,true);
  assert.equal(r.overflow.coverage.complete,false);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_/);
 }finally{await new Promise(resolve=>server.close(resolve));await rm(profile,{recursive:true,force:true});}
});
