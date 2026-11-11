import test,{before} from 'node:test';
import assert from 'node:assert/strict';
import {access,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {describePageTarget} from '../lib/page-label.mjs';
import {pageEvidenceScript} from '../lib/chrome-observer.mjs';
import {taskTargetScript} from '../lib/task-cue.mjs';
import {reviewFragments,concreteReview} from '../lib/review-evidence.mjs';
import {validateGuidance} from '../lib/guidance.mjs';
import {createWorkflowProgress,validateWorkflow} from '../lib/workflow-progress.mjs';

let chrome,results;
for(const file of [process.env.SAGE_TEST_CHROME,'/usr/bin/google-chrome','/usr/bin/chromium'].filter(Boolean))try{await access(file);chrome=file;break;}catch{}
const check=(name,fn)=>test(name,{skip:!chrome},fn);
before(async()=>{
 if(!chrome)return;
 const html=`<main><table><caption>Saved items</caption><tr><td colspan="4"><button>Add item</button></td></tr><tr><th><a href="#add">Add another</a></th><th>Item</th><th>Quantity</th><th>Optional note</th></tr><tr id="saved"><td><input type="hidden" value="PRIVATE_BACKING"></td><td id="value">PRIVATE_STORED_VALUE</td><td>2</td><td></td></tr><tr><td colspan="4">Total</td></tr></table>
 <table><tr><td>Key</td><td>PRIVATE_METADATA</td></tr><tr id="metadata"><td>Name</td><td>PRIVATE_NAME</td></tr></table>
 <table><tr><th colspan="2">Merged</th></tr><tr id="merged"><td>A</td><td>B</td></tr></table>
 <table><tr><th>A</th><th>B</th></tr><tr><td rowspan="2">Shared</td><td>First</td></tr><tr id="shifted"><td>Second</td><td>Wrong offset</td></tr></table>
 <table><tr><th>A</th><th>B</th></tr><tr id="editable"><td><input aria-label="A" value="PRIVATE_INPUT"></td><td>Existing</td></tr><tr id="empty"><td></td><td></td></tr><tr id="hidden" hidden><td>Hidden</td><td>Hidden</td></tr></table>
 <table><tr><th>A</th><th>A</th></tr><tr id="duplicate"><td>First</td><td>Second</td></tr></table>
 <table><tr><th>A</th><th>B</th></tr><tr id="one"><td>First</td><td>Second</td></tr></table><table><tr><th>A</th><th>B</th></tr><tr id="two"><td>Third</td><td>Fourth</td></tr></table>
 </main><pre id="result"></pre>`;
 const script=`try{
 const describe=(${describePageTarget}),observe=(${pageEvidenceScript()});
 const first=observe(),target=first.find(e=>e.ui.widget==='record-row'&&e.ui.section==='Saved items');
 const runCue=()=> (0,eval)('('+${JSON.stringify(taskTargetScript({placeholder:true}))}.replace('{"placeholder":true}',JSON.stringify({url:location.href,epoch:performance.timeOrigin,target,inspect:true,requireUnique:true}))+')')();
 const cue=runCue(),unchanged=describe(document.querySelector('#saved')).recordRevision===target.ui.recordRevision;
 const table=document.querySelector('#saved').closest('table');table.outerHTML=table.outerHTML;
 const unchangedRerender=describe(document.querySelector('#saved')).recordRevision===target.ui.recordRevision;
 document.querySelector('#value').textContent='PRIVATE_CHANGED_VALUE';const staleCue=runCue();
 const after=observe().find(e=>e.ui.section==='Saved items'&&e.ui.widget==='record-row');
 const rejected=Object.fromEntries(['metadata','merged','shifted','editable','empty','hidden','duplicate'].map(id=>[id,describe(document.getElementById(id))]));
 const ambiguous=first.filter(e=>e.ui.widget==='record-row'&&e.ui.section==='').map(e=>e.ui.ambiguous);
 document.querySelector('#result').textContent=JSON.stringify({target,after,cue,staleCue,unchanged,unchangedRerender,rejected,ambiguous});
 }catch(error){document.querySelector('#result').textContent=JSON.stringify({error:error.stack});}`;
 const server=createServer((req,res)=>{res.setHeader('Content-Type','text/html; charset=utf-8');res.end('<!doctype html>'+html+'<script>'+script+'</script>');});
 const profile=await mkdtemp(join(tmpdir(),'sage-record-summary-'));
 try{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const {stdout}=await promisify(execFile)(chrome,['--headless=new','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check','--user-data-dir='+profile,'--dump-dom','http://127.0.0.1:'+server.address().port],{timeout:20000,maxBuffer:2*1024*1024});
  const raw=stdout.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1];assert.ok(raw);
  results=JSON.parse(raw.replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&'));assert.equal(results.error,undefined,results.error);
 }finally{await new Promise(r=>server.close(r));await rm(profile,{recursive:true,force:true});}
});
check('saved record is observable and locatable without exporting its values',()=>{
 assert.equal(results.target.ui.readOnly,true);assert.equal(results.target.ui.widget,'record-row');assert.equal(results.cue.tag,'TR');assert.equal(results.unchanged,true);assert.equal(results.unchangedRerender,true);
 assert.deepEqual(results.target.ui.recordColumns,[{label:'Item',presence:'present'},{label:'Quantity',presence:'present'},{label:'Optional note',presence:'empty'}]);
 assert.doesNotMatch(JSON.stringify(results),/PRIVATE_/);
});
check('metadata, shifted columns, inputs, blank/hidden rows and duplicate headers do not become saved records',()=>{
 for(const [id,entry]of Object.entries(results.rejected))assert.equal(entry,null,id);
 assert.deepEqual(results.ambiguous,[true,true]);
});
check('a changed saved value invalidates the old cue and concrete review fragments',()=>{
 assert.equal(results.staleCue.error,'ambiguous_or_missing');assert.notEqual(results.target.ui.recordRevision,results.after.ui.recordRevision);
 const entry={id:'p0',...results.target},selection={page:{id:'p',evidence:[entry]}};
 const first=reviewFragments(entry,selection,'doc');assert.deepEqual(first.map(r=>r.text),['Item','Quantity']);
 const changed={...entry,...results.after},next={page:{id:'p',evidence:[changed]}};
 assert.equal(concreteReview({fragmentId:first[0].id,quote:first[0].text},changed,next,'doc'),false);
});
check('saved rows support concrete read guidance and reject click/write instructions',()=>{
 const target={id:'p0',...results.target},selection={page:{id:'p',evidence:[target]},region:{id:'r',label:'Page'}},sources=['p0'];
 const raw={status:'ready',mode:'steps',summary:'Inspect saved item',sourceIds:sources,clarification:null,missing:[],nextStep:{instruction:'Inspect',preconditions:[],expectedObservation:'Inspect',uiAction:'read',targetId:'p0',sourceIds:sources,materials:[],reviewItems:[{sourceId:'p0',quote:'Item'}]}};
 const options={selection,decision:{mode:'steps',revision:1},formContext:{knownText:[]}};
 const checked=validateGuidance(raw,options);assert.equal(checked.nextStep.uiAction,'read');assert.match(checked.summary,/框出的/);assert.equal(checked.nextStep.pageControl.recordRevision,target.ui.recordRevision);
 for(const uiAction of ['open','fill','select','upload'])assert.equal(validateGuidance({...raw,nextStep:{...raw.nextStep,uiAction}},options).nextStep,null,uiAction);
});
check('changed saved results invalidate both the check and requirements verified through it',()=>{
 const entry={id:'p0',...results.target},selection={page:{id:'p',evidence:[entry]}};
 const w=createWorkflowProgress(),requirement=(key,kind)=>({key,label:key,kind,sourceIds:['task'],dependsOn:[]});
 w.apply(validateWorkflow({requirements:[requirement('item','field'),{...requirement('review','check'),verifies:['item']}],currentKey:'review'},{selection,goal:'Review item'}));
 const s={workflowKey:'review',uiAction:'read',targetId:'p0',reviewItems:[{sourceId:'p0',quote:'Item'}]};w.bind(s,selection.page);
 w.complete(s,{actionStatus:'user-confirmed',targetCurrent:true,pageChanged:false,observation:'unknown'},selection,'doc');assert.ok(w.state().nodes.every(n=>n.status==='checked'));
 w.observe({id:'p',evidence:[{...entry,...results.after}]});assert.ok(w.state().nodes.every(n=>n.status==='pending'));
});
