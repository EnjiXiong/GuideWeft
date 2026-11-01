// Installed-runtime development checks. Invented portal only; no audio or form writes.
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
const bridge=JSON.parse(await readFile(process.argv[2],'utf8'));
const api=async(path,body)=>{
 const response=await fetch(bridge.origin+'/api/'+path,{method:body===undefined?'GET':'POST',
  headers:{'X-Sage-Token':bridge.token,'Content-Type':'application/json'},
  ...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(90000)});
 const result=await response.json();if(!response.ok)throw Error(result.code||'BRIDGE_ERROR');return result;
};
const initial=await api('state');assert.equal(initial.goal,'','A fresh synthetic test session is required.');
assert.equal(initial.speech.recording,false);const rows=[];
const check=async(name,run,verify)=>{
 await new Promise(r=>setTimeout(r,300));
 const before=await api('state'),start=performance.now();
 const result=await run(before),after=await api('state');
 const delta=Object.fromEntries(Object.keys(after.taskFlow.modelCalls).map(k=>[k,after.taskFlow.modelCalls[k]-before.taskFlow.modelCalls[k]]));
 verify(result,after,delta);assert.equal(after.browser.url,before.browser.url);
 assert.equal(after.speech.recording,false);assert.equal(after.speech.tts.phase,'idle');
 assert.equal(after.taskFlow.completed.length,0);
 const row={case:name,seconds:Number(((performance.now()-start)/1000).toFixed(3)),calls:delta,route:after.taskFlow.turn.route||null};
 rows.push(row);console.log(JSON.stringify(row));
};
const send=(s,text)=>api('task/message',{text,taskId:s.taskFlow.id,revision:s.taskFlow.revision,questionId:s.userState.pending?.id??null});
try {
 await api('task/start',{goal:'为课程项目申请新的实验资源',url:'http://127.0.0.1:48656/',guide:{title:'虚构资源指南 v1',text:await readFile(new URL('../fixtures/task-guide/guide.md',import.meta.url),'utf8')}});
 await check('unchanged-refresh',()=>api('task/refresh',{}),(_r,_s,c)=>assert.equal(c.total,0));
 await check('explanation',s=>send(s,'申请用途是什么意思？'),(r,_s,c)=>{assert.equal(r.current,null);assert.equal(c.intent,0);assert.equal(c.guidance,1);});
 await check('literal-goal',s=>send(s,'把目标改为查询已有申请的进度'),(r,_s,c)=>{assert.equal(r.goal,'查询已有申请的进度');assert.equal(c.intent,0);assert.equal(c.guidance,1);assert.ok(r.current.references.some(x=>x.url?.endsWith('/records')));});
 await check('ambiguous-change',s=>send(s,'换一个'),(r,_s,c)=>{assert.equal(r.turn.phase,'needs_clarification');assert.equal(r.current,null);assert.equal(c.total,0);});
 await check('explicit-recovery',s=>send(s,'目标改为申请课程项目需要的实验资源'),(r,_s,c)=>{assert.equal(r.goal,'申请课程项目需要的实验资源');assert.equal(c.intent,0);assert.equal(c.guidance,1);});
 let s=await api('state');await api('progress',{action:'update',revision:s.userState.revision,facts:['用途是教学','日期是周三'],topics:[]});
 await check('edit-one-fact',s=>send(s,'把“用途是教学”改为“用途是科研”'),(_r,s,c)=>{assert.deepEqual(s.userState.facts.map(x=>x.text),['用途是科研','日期是周三']);assert.equal(c.intent,0);assert.equal(c.guidance,1);});
 await check('delete-one-fact',s=>send(s,'删除“日期是周三”'),(_r,s,c)=>{assert.deepEqual(s.userState.facts.map(x=>x.text),['用途是科研']);assert.equal(c.intent,0);assert.equal(c.guidance,1);});
 await check('completion-report',s=>send(s,'完成了'),(_r,_s,c)=>assert.equal(c.total,0));
 await check('complex-fallback',s=>send(s,'如果以后改成查询已有申请，需要重新填写吗？'),(r,_s,c)=>{assert.equal(r.turn.action,'answer_only');assert.equal(r.current,null);assert.equal(c.intent,1);assert.equal(c.guidance,1);});
 await check('stop',s=>send(s,'停止'),(r,_s,c)=>{assert.equal(r.stopped,true);assert.equal(c.total,0);});
 console.log(JSON.stringify({passed:rows.length,synthetic:true,noAudioCapture:true}));
}finally {
 await api('task/stop',{}).catch(()=>{});
 const dir=new URL('../.runtime/efficiency-check/',import.meta.url);await mkdir(dir,{recursive:true});
 await writeFile(new URL('run-'+Date.now()+'.json',dir),JSON.stringify(rows,null,2),{mode:0o600});
}
