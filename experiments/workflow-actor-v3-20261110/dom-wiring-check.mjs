// Zero-model DOM wiring check on a dedicated copy of the public synthetic fixture.
// This seeds only this disposable check page from a retained observation; never a formal run.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdtemp,rm,readdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomBytes,createHash} from 'node:crypto';
import {serve} from '../full-workflow-holdout-20261110/fixture.mjs';
import {connectObserver} from '../full-workflow-holdout-20261110/observer.mjs';
import {readPage} from '../full-workflow-holdout-20261110/page.mjs';
import {makeReviewObservation,bindReviewItems} from './review-observer.mjs';
import {makeReviewObservation as makePreviousObservation,bindReviewItems as bindPreviousItems} from '../workflow-actor-v2-20261110/review-observer.mjs';
import {verifyActorFreeze} from './protocol-integrity.mjs';

const output=fileURLToPath(new URL('./DOM-WIRING-CHECK.json',import.meta.url));
const freeze=await verifyActorFreeze();
const recordedBytes=await readFile(new URL('../workflow-actor-v2-20261110/results-0246-v2/decisions.jsonl',import.meta.url));
const recorded=recordedBytes.toString().trim().split('\n').map(JSON.parse).at(-1);
assert.equal(recorded.view.view,'review');
assert.equal(recorded.row.step.uiAction,'read');
assert.equal(recorded.row.step.reviewItems.length,4);
const work=fileURLToPath(new URL('../../../runtime/continuation-0210-20261109/',import.meta.url));
const temp=await mkdtemp(join(work,'actor-v3-dom.'));
const profile=join(temp,'profile'),id=randomBytes(8).toString('hex'),web=await serve();
const root=web.origin+'/'+id;
let chrome,observer,exit,report,remaining=[];
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function ready(fn,label){
 for(let i=0;i<300;i++){try{const value=await fn();if(value)return value;}catch{}if(chrome?.exitCode!==null)throw Error('Disposable Chrome exited');await sleep(100);}
 throw Error('Infrastructure readiness failed: '+label);
}
function addCue({key,childSelector=null}){
 const doc=document.querySelector('iframe').contentDocument,node=doc.querySelector('[data-eval="'+key+'"]');
 if(!node)throw Error('Missing recorded cue target');
 doc.querySelector('[data-sage-task-cue]')?.remove();
 const anchor=childSelector?node.querySelector(childSelector):node;
 if(!anchor)throw Error('Missing diagnostic cue anchor');
 const r=anchor.getBoundingClientRect(),wrap=doc.createElement('div'),box=doc.createElement('div');
 wrap.setAttribute('data-sage-task-cue','diagnostic-only');
 wrap.style.pointerEvents='none';
 box.style.cssText='position:fixed;pointer-events:none;left:'+r.left+'px;top:'+r.top+'px;width:'+r.width+'px;height:'+r.height+'px;border:1px solid transparent;box-sizing:border-box';
 wrap.append(box);doc.body.append(wrap);
 return {key,hasArea:r.width>0&&r.height>0};
}
try {
 web.register(id);
 const initial=web.session(id).values;let seededEvents=0;
 for(const [key,value] of Object.entries(recorded.server.values)){
  if(initial[key]===value)continue;
  const response=await fetch(root+'/event',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key,value})});
  assert.equal(response.status,200);seededEvents++;
 }
 assert.deepEqual(web.session(id).values,recorded.server.values);
 chrome=spawn('/usr/bin/google-chrome',['--headless','--window-size=1280,1100','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,root],{stdio:'ignore'});
 exit=new Promise(resolve=>chrome.once('exit',(code,signal)=>resolve({code,signal})));
 const marker=join(profile,'DevToolsActivePort');
 await ready(async()=>{await readFile(marker);return true;},'private CDP marker');
 observer=await connectObserver(marker,web.origin);
 await ready(async()=>{await observer.attach(root);return true;},'single synthetic root page');
 await ready(async()=>(await observer.evaluate(readPage)).ready,'initial iframe');
 await observer.evaluate(({id})=>{document.querySelector('iframe').src='/'+id+'/review';return true;},{id});
 await ready(async()=>{const view=await observer.evaluate(readPage);return view.ready&&view.view==='review';},'review iframe');
 const cue=await observer.evaluate(addCue,{key:recorded.view.hit});assert.equal(cue.hasArea,true);
 const observed=await observer.evaluate(makeReviewObservation(readPage));
 assert.deepEqual(observed.view.values,recorded.view.values);
 const binding=bindReviewItems(observed.review,recorded.row.step.reviewItems);
 assert.equal(binding.ok,true,JSON.stringify(binding));
 assert.equal(binding.items.length,4);
 const previous=await observer.evaluate(makePreviousObservation(readPage));
 const previousBinding=bindPreviousItems(previous.review,recorded.row.step.reviewItems);
 assert.equal(previousBinding.ok,false);
 assert.equal(previousBinding.reason,'ambiguous-mixed-text-region');
 const actualCustomText=observed.view.customText;
 assert.ok(actualCustomText);
 await observer.evaluate(addCue,{key:'custom-panel',childSelector:'h3'});
 const customObserved=await observer.evaluate(makeReviewObservation(readPage));
 const customBinding=bindReviewItems(customObserved.review,[{quote:actualCustomText}]);
 assert.equal(customBinding.ok,true,'A real independent text block must bind from its actual observed text.');
 assert.equal(customBinding.items.length,1);
 await observer.evaluate(addCue,{key:recorded.view.hit});
 await observer.evaluate(()=>{
  const doc=document.querySelector('iframe').contentDocument,region=doc.createElement('section'),control=doc.createElement('input');
  region.setAttribute('data-eval','diagnostic-mixed-region');
  region.setAttribute('data-diagnostic-only','');
  control.type='checkbox';control.setAttribute('data-eval','diagnostic-mixed-control');
  region.append(doc.createTextNode('Unrelated diagnostic information.'),control);
  doc.querySelector('main').append(region);return true;
 });
 const unrelated=await observer.evaluate(makeReviewObservation(readPage));
 const unrelatedBinding=bindReviewItems(unrelated.review,recorded.row.step.reviewItems);
 assert.equal(unrelatedBinding.ok,true,'Unrelated unresolved text must not block known quotes.');
 assert.ok(unrelated.review.unresolved.length>0,'The added mixed region must remain explicit.');
 const quote=recorded.row.step.reviewItems[0].quote;
 await observer.evaluate(({quote})=>{
  const doc=document.querySelector('iframe').contentDocument,span=doc.createElement('span');
  span.setAttribute('data-diagnostic-duplicate','');span.textContent=quote;
  doc.querySelector('[data-eval="diagnostic-mixed-region"]').append(span);return true;
 },{quote});
 const duplicated=await observer.evaluate(makeReviewObservation(readPage));
 const duplicateBinding=bindReviewItems(duplicated.review,recorded.row.step.reviewItems);
 assert.equal(duplicateBinding.ok,false,'An extra unresolved occurrence must not be treated as uniquely bound.');
 await observer.evaluate(()=>{
  document.querySelector('iframe').contentDocument.querySelector('[data-diagnostic-duplicate]').remove();return true;
 });
 const restored=await observer.evaluate(makeReviewObservation(readPage));
 assert.equal(bindReviewItems(restored.review,recorded.row.step.reviewItems).ok,true);
 assert.equal(web.session(id).submissions,0);
 report={kind:'zero-model real-browser fixture DOM wiring check',protocol:freeze.protocol,actorFreeze:freeze,
  recordedObservation:{source:'0.24.6 A-v2 observation 11',sourceSha256:createHash('sha256').update(recordedBytes).digest('hex'),usedFor:'This dedicated check page only; no model or formal workflow is run.'},
  productVersionChanged:false,modelCalls:0,harnessStarted:false,providerConnected:false,formalWorkflowRun:false,workflowPassEstablished:false,
  seededSyntheticEvents:seededEvents,testCueInjected:true,actualSageCueValidated:false,
  checks:{
   knownQuotes:{pass:binding.ok,items:binding.items},
   independentPlainTextBlock:{pass:customBinding.ok,items:customBinding.items,quoteSource:'actual native observer customText',readingPerformed:false,completionReported:false},
   unrelatedMixedRegion:{diagnosticOnlyRegionAdded:true,retainedUnresolved:true,count:unrelated.review.unresolved.length,issues:unrelated.review.unresolved.map(x=>x.issue),knownQuotesStillBind:unrelatedBinding.ok,priorV2RejectedOnOriginalPage:previousBinding.reason},
   additionalUnresolvedDuplicate:{rejected:!duplicateBinding.ok,reason:duplicateBinding.reason,duplicatedQuote:quote},
   restoredPage:{knownQuotesBind:true},
   submissions:0
  },scope:'Original fixture DOM and frozen observer wiring only; no model behavior, actual SAGE cue, workflow completion or user satisfaction inferred.'};
} finally {
 observer?.close();await web.close();
 if(chrome&&chrome.exitCode===null){chrome.kill('SIGTERM');await exit;}
 for(const pid of await readdir('/proc')){
  if(!/^\d+$/.test(pid))continue;
  try{const parts=(await readFile('/proc/'+pid+'/cmdline')).toString().split('\0');if(parts.some(x=>x.includes(profile)))remaining.push(Number(pid));}catch{}
 }
 if(remaining.length)throw Error('Run-owned Chrome process remained; temporary profile retained.');
 await rm(temp,{recursive:true,force:true});
}
report.cleanup={ownBrowserStopped:true,ownFixtureStopped:true,ownTemporaryProfileRemoved:true,productionTouched:false};
await writeFile(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
console.log(JSON.stringify({modelCalls:0,checks:report.checks,cleanup:report.cleanup,workflowPassEstablished:false}));
