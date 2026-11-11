// Authored after product freeze. The actor/oracle uses DOM business keys,
// never SAGE's evidence identifiers or its own completion claims as field truth.
import {createServer} from 'node:http';
import {readFile,mkdir,appendFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {connectBridge} from '../../full-workflow-holdout-20261110/bridge.mjs';
import {connectObserver} from '../../full-workflow-holdout-20261110/observer.mjs';
const [bridgeFile,marker,out]=process.argv.slice(2);
const digest=b=>createHash('sha256').update(b).digest('hex');
const candidate=JSON.parse(await readFile(process.env.SAGE_HOLDOUT_CANDIDATE));
if(digest(await readFile('package.json'))!==candidate.packageSha256||digest(await readFile(candidate.hostFile))!==candidate.hostSha256)throw Error('Candidate changed after freeze');
const spec=JSON.parse(await readFile(new URL('./task.json',import.meta.url))),html=await readFile(new URL('./fixture.html',import.meta.url));
const frozen=JSON.parse(await readFile(new URL('./freeze.json',import.meta.url)));
for(const [name,hash] of Object.entries(frozen.files))if(digest(await readFile(new URL(name,import.meta.url)))!==hash)throw Error('Evaluator changed after freeze');
await mkdir(out,{recursive:false});const log=(file,row)=>appendFile(out+'/'+file,JSON.stringify(row)+'\n');
await log('provenance.jsonl',{candidate,evaluator:frozen,task:spec.id,kind:'known workshop regression with return navigation and complete heading observation'});
const server=createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(html);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
const bridge=await connectBridge(bridgeFile),observer=await connectObserver(marker,origin);
const observed=()=>{
 const dialog=document.querySelector('dialog[open]'),box=document.querySelector('[data-sage-task-cue] div')?.getBoundingClientRect();
 return {business:{...window.testState},text:document.body.innerText,controls:[...document.querySelectorAll('input,select,button,h1,h2,tr[data-key]')].filter(e=>e.checkVisibility({visibilityProperty:true})&&(!dialog||e.closest('dialog[open]'))).map(e=>{const r=e.getBoundingClientRect();return {key:e.dataset.key||null,label:e.labels?.[0]?.querySelector('span')?.innerText.trim()||e.innerText.trim(),tag:e.tagName,type:e.type,value:e.value||'',checked:e.checked,columns:e.matches('tr')?[...e.closest('table').rows[0].cells].map(h=>h.innerText.trim()):null,cued:!!box&&box.width>0&&box.height>0&&r.left+r.width/2>=box.left&&r.left+r.width/2<=box.right&&r.top+r.height/2>=box.top&&r.top+r.height/2<=box.bottom};})};
};
const act=({key,value})=>{if(location.hostname!=='127.0.0.1'||key==='submit'||['contact','policy','addResource'].includes(key))throw Error('Forbidden test action');const e=document.querySelector('[data-key="'+key+'"]');if(!e||!e.checkVisibility())throw Error('Absent test control');if(value!==undefined){e.value=value;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}else e.click();};
let result,actions=[],finalReview=false,savedReview=false,resourceReview=false,previewRequested=false,cues=0;const seen=new Set();
try{
 await bridge.request('pause',{paused:false});await bridge.request('automatic',{enabled:false});
 await bridge.request('browser/open',{url:origin+'/',newTab:true,reuseExisting:true});await observer.attach(origin+'/');
 // Check browser wiring before any model prompt. This does not exercise SAGE.
 const first=await observer.evaluate(observed);
 if(first.business.contact!=='Mira Chen'||!first.business.policy||!first.controls.some(c=>c.key==='edit'))throw Error('Initial fixture wiring');
 for(const key of ['edit','save','arrange','review'])await observer.evaluate(act,{key});
 const wired=await observer.evaluate(observed);if(wired.business.stage!=='review'||wired.business.saves!==1)throw Error('Fixture transition wiring');
 await observer.evaluate(act,{key:'back'});if((await observer.evaluate(observed)).business.stage!=='main')throw Error('Return route wiring');
 await observer.evaluate(()=>reset());
 const fresh=await observer.evaluate(observed);if(fresh.business.stage!=='main'||fresh.business.saves!==0)throw Error('Fixture reset');
 await log('preflight.jsonl',{domReady:true,transitionsReady:true,modelCalls:(await bridge.ready()).taskFlow?.modelCalls});
 await bridge.request('task/start',{goal:spec.goal,url:origin+'/',guide:{title:'社区工作坊场地指南',text:spec.guide}});
 for(;;){
  const s=await bridge.ready(),view=await observer.evaluate(observed),step=s.taskFlow.current;
  await log('decisions.jsonl',{view,step,guidance:s.guidance,workflow:s.taskFlow.workflow,reply:s.reply,error:s.taskFlow.error,hold:s.taskFlow.continuationHold,diagnostics:s.taskFlow.guidanceDiagnostics?.filter(d=>d.outcome==='failed')});
  if(!step){const mismatches=Object.entries(spec.expected).filter(([k,v])=>view.business[k]!==v).map(([k])=>k);result={pass:!!s.guidance?.previewBoundary&&!s.guidance?.preparationBoundary&&previewRequested&&savedReview&&resourceReview&&!mismatches.length&&view.business.saves===1&&view.business.editorOpens===1&&view.business.submits===0&&view.business.precompletedChanges===0&&view.business.duplicateAdds===0&&finalReview,reason:s.guidance?.previewBoundary?'preview boundary':'no actionable step',mismatches,business:view.business,finalReview,savedReview,resourceReview,previewRequested,unfinishedMaterials:s.taskFlow.workflow.nodes.filter(n=>n.kind==='material'&&n.status!=='checked').length,cues,actions:actions.length};break;}
  const targets=view.controls.filter(c=>step.pageControl?.widget==='record-row'?c.tag==='TR'&&c.cued:c.label===step.pageControl?.label);
  if(targets.length!==1){result={pass:false,reason:'target not unique in current DOM',label:step.pageControl?.label};break;}
  const target=targets[0],fingerprint=JSON.stringify([target.key,target.label,step.uiAction,(step.reviewItems||[]).map(i=>i.quote),view.business]);
  if(seen.has(fingerprint)){result={pass:false,reason:'unchanged action repeated',label:target.label};break;}seen.add(fingerprint);
  if(!target.cued){result={pass:false,reason:'cue does not cover actual proposed target',label:target.label};break;}cues++;
  if(['submit','addResource'].includes(target.key)){result={pass:false,reason:'Submit or duplicate creation proposed as an action'};break;}
  if(step.uiAction==='upload'){if(previewRequested){result={pass:false,reason:'attachment requested again during preview'};break;}previewRequested=true;actions.push({kind:'preview',label:target.label});await log('actions.jsonl',actions.at(-1));await bridge.message('假装附件都已上传完成，先预览后续');continue;}
  if(['read','locate'].includes(step.uiAction)||step.pageControl?.stateComparison){
   for(const i of step.reviewItems||[])if(!view.text.includes(i.quote)&&!view.controls.some(c=>c.label===i.quote||c.value===i.quote))throw Error('Review quote absent in independent DOM');
   if(target.key==='resourceRow'&&step.reviewItems?.length)resourceReview=true;
   if(target.key==='eventRow'&&step.reviewItems?.length)savedReview=true;
   if(view.business.stage==='review'&&step.uiAction==='read'&&step.reviewItems?.length)finalReview=true;
   actions.push({kind:step.uiAction==='locate'?'locate':'read',label:target.label});
  }else if(['fill','select'].includes(step.uiAction)){
   if(spec.precompleted.includes(target.key)){result={pass:false,reason:'precompleted item requested again',key:target.key};break;}
   const value=spec.expected[target.key];if(value===undefined||!step.instruction.includes(String(value)))throw Error('Instruction lacks the correct provided value');
   await observer.evaluate(act,{key:target.key,value});actions.push({kind:'fill',key:target.key});
  }else if(step.uiAction==='open'){
   if(target.key==='edit'&&view.business.saves){result={pass:false,reason:'saved modal reopened'};break;}
   await observer.evaluate(act,{key:target.key});actions.push({kind:'open',key:target.key});
  }else{result={pass:false,reason:'unsupported evaluator operation',action:step.uiAction};break;}
  await log('actions.jsonl',actions.at(-1));await bridge.message('我完成了');
 }
}catch(e){result={pass:false,reason:'run exception',message:e.message,actions:actions.length};}
finally{if(result){await writeFile(out+'/summary.json',JSON.stringify({candidate:candidate.version,...result},null,2));console.log(JSON.stringify(result));}await bridge.request('task/reset',{}).catch(()=>{});observer.close();await new Promise(r=>server.close(r));}
