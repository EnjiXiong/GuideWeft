// Installed Harness walkthrough. Only an invented, owned loopback page is read
// or edited. Never print the private bridge token or Chrome endpoint.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import http from 'node:http';
import assert from 'node:assert/strict';
const bridge=JSON.parse(await readFile(process.argv[2],'utf8'));
const api=async(path,body)=>{
 const res=await fetch(bridge.origin+'/api/'+path,{method:body===undefined?'GET':'POST',
  headers:{'X-Sage-Token':bridge.token,'Content-Type':'application/json'},
  ...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(100000)});
 const data=await res.json();if(!res.ok)throw new Error(data.code||'BRIDGE_ERROR');return data;
};
const before=await api('state');
assert.ok(!before.goal&&!before.reply&&!before.taskFlow.active&&!before.execution.busy&&!before.speech.recording,'Use an idle session');
const html=await readFile(new URL('../fixtures/review/index.html',import.meta.url),'utf8');
// The owned fixture reports its own DOM state. A second Chrome debugging
// connection would request a separate browser permission and is unnecessary.
let command=null,sequence=0;const pending=new Map();
const fixtureDriver=`<script>
window.reviewEvents=0;
for(const e of ['input','change','invalid','submit'])document.addEventListener(e,()=>window.reviewEvents++,true);
let handled=0;
setInterval(async()=>{try{
 const c=await(await fetch('/control')).json();if(!c||c.id<=handled)return;handled=c.id;
 if(c.name==='edit'){
  const n=document.querySelector('#name');n.focus();n.value='Synthetic person';n.dispatchEvent(new Event('input',{bubbles:true}));
  const e=document.querySelector('#email');e.value='different-invalid';e.dispatchEvent(new Event('input',{bubbles:true}));
  document.querySelector('#leave').focus();window.scrollTo(0,0);
 }
 if(c.name==='resolve'){const e=document.querySelector('#email');e.value='test@example.org';e.dispatchEvent(new Event('input',{bubbles:true}));}
 await fetch('/report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id:c.id,events:window.reviewEvents,cue:!!document.querySelector('[data-sage-task-cue]'),focused:document.hasFocus(),visible:!document.hidden})});
 if(c.name==='close'){window.close();setTimeout(()=>{location.replace('about:blank')},100);}
}catch{}},250);
</script>`;
const server=http.createServer(async(req,res)=>{
 if(req.url==='/control'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify(command));return;}
 if(req.url==='/report'&&req.method==='POST'){
  const chunks=[];let bytes=0;for await(const chunk of req){bytes+=chunk.length;if(bytes>2048){res.writeHead(413);res.end();return;}chunks.push(chunk);}
  try{const data=JSON.parse(Buffer.concat(chunks));pending.get(data.id)?.(data);pending.delete(data.id);}catch{}
  res.end('ok');return;
 }
 res.setHeader('Content-Type','text/html; charset=utf-8');res.end(html.replace('</html>',fixtureDriver+'</html>'));
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const fixtureUrl='http://127.0.0.1:'+server.address().port+'/';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const fixture=name=>new Promise((resolve,reject)=>{
 const id=++sequence,timer=setTimeout(()=>{pending.delete(id);reject(new Error('FIXTURE_REPORT_TIMEOUT'));},7000);
 pending.set(id,data=>{clearTimeout(timer);resolve(data);});command={id,name};
});
const evidence={synthetic:true,cameraOpened:false,checks:[]};
try{
 if(before.paused)await api('pause',{paused:false});
 await api('desktop',{});
 try{await api('task/start',{goal:'检查这份虚构项目申请表的填写状态。内容由我自行填写，不要保存或提交。',url:fixtureUrl});}
 catch(error){
  // An unavailable initial model must not prevent local review. Preserve the
  // startup failure in the evidence rather than calling this a guidance pass.
  if(!['MODEL_ERROR','GUIDANCE_SCHEMA'].includes(error.message))throw error;
  const failed=await api('state');assert.ok(failed.taskFlow.active&&!failed.taskFlow.busy&&failed.browser.connected&&failed.browser.url===fixtureUrl);
  evidence.initialGuidanceFailure=error.message;
 }
 let state=await api('state');const calls=structuredClone(state.taskFlow.modelCalls);
 evidence.initialGuidanceStatus=state.guidance?.status||'unavailable';
 await fixture('observe');
 const start=performance.now();
 await api('task/message',{taskId:state.taskFlow.id,revision:state.taskFlow.revision,questionId:state.userState.pending?.id||null,text:'帮我检查一下'});
 state=await api('state');assert.ok(state.taskFlow.review.notice);assert.equal(state.taskFlow.turn.route,'local_review');
 assert.deepEqual(state.taskFlow.modelCalls,calls);assert.equal(state.taskFlow.completed.length,0);
 evidence.explicitReviewMs=performance.now()-start;evidence.checks.push('local explicit review: zero additional model calls');
 const reviewId=state.taskFlow.review.notice.id;
 assert.ok(state.taskFlow.review.notice.items.some(i=>i.label==='联系人'&&i.level==='problem'));
 await delay(2400);state=await api('state');assert.equal(state.taskFlow.review.notice?.id,reviewId,'cue should not invalidate its own notice');
 await api('task/review/locate',{id:reviewId});const located=await fixture('observe');assert.equal(located.cue,true);
 assert.equal(located.events,0);evidence.checks.push('fresh locate without form writes/events');
 await api('task/review/dismiss',{id:reviewId});assert.equal((await api('state')).taskFlow.completed.length,0);
 evidence.checks.push('dismiss does not complete');
 await api('compose',{active:false});const edited=await fixture('edit');assert.ok(edited.focused&&edited.visible,'keep the owned fixture foreground for boundary checks');
 let automatic;
 for(let i=0;i<55;i++){await delay(500);state=await api('state');if(state.taskFlow.review?.notice&&!state.taskFlow.review.notice.explicit){automatic=state.taskFlow.review.notice;break;}}
 assert.ok(automatic,'edited-group boundary should produce a bounded automatic reminder');
 assert.deepEqual(automatic.items.map(i=>i.label),['邮箱']);assert.deepEqual(state.taskFlow.modelCalls,calls);
 evidence.checks.push('group-boundary reminder: no untouched-group flood, no model calls');
 await fixture('resolve');
 for(let i=0;i<16;i++){await delay(300);state=await api('state');if(!state.taskFlow.review.notice)break;}
 assert.equal(state.taskFlow.review.notice,null);evidence.checks.push('resolved problem clears stale reminder');
 assert.equal(state.vision.camera,'off');assert.deepEqual(state.taskFlow.modelCalls,calls);
 evidence.modelCallsForReview=0;evidence.checks.push('camera-free completion of review flow');
 console.log(JSON.stringify(evidence));
}finally{
 await api('task/reset',{}).catch(()=>{});
 if(before.paused)await api('pause',{paused:true}).catch(()=>{});
 await fixture('close').catch(()=>{});server.close();server.closeAllConnections();
 await mkdir(new URL('../.runtime/review-check/',import.meta.url),{recursive:true});
 await writeFile(new URL('../.runtime/review-check/installed.json',import.meta.url),JSON.stringify(evidence,null,2),{mode:0o600});
}
