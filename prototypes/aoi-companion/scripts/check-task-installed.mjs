// Actual model calls on an invented local portal. Use an empty test session.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import assert from 'node:assert/strict';
const bridge=JSON.parse(await readFile(process.argv[2],'utf8'));
const api=async(path,body)=>{
 const r=await fetch(bridge.origin+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{'X-Sage-Token':bridge.token,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(100000)});
 const result=await r.json();if(!r.ok)throw new Error(result.code||'BRIDGE_ERROR');return result;
};
const initial=await api('state');
assert.equal(initial.protocolVersion,9);
assert.equal(initial.execution.busy,false);
assert.equal(initial.goal,'','Use a fresh test session; never reset a user task for this check.');
const records=[];
const record=async(event,result,start)=>{
 const state=await api('state');const g=state.guidance;
 const row={event,seconds:(Date.now()-start)/1000,status:g?.status,instruction:result.current?.instruction,
   targetId:result.current?.targetId,materials:result.current?.materials,references:g?.references,
   formatRepairs:g?.formatRepairs,model:state.model};
 records.push(row);console.log(JSON.stringify(row));return g;
};
try{
 await api('desktop',{});
 let start=Date.now();
 let result=await api('task/start',{goal:'我要为课程项目申请实验资源，帮我准备申请。',url:'http://127.0.0.1:48656/',
  guide:{title:'虚构资源指南 v1',text:await readFile(new URL('../fixtures/task-guide/guide.md',import.meta.url),'utf8')}});
 let g=await record('start',result,start);
 assert.equal(g.status,'ready');assert.ok(result.current);
 assert.equal(result.current.references.find(r=>r.id===result.current.targetId)?.kind,'link');
 await new Promise(r=>setTimeout(r,3200));start=Date.now();
 result=await api('task/open',{stepId:result.current.id});
 g=await record('open-and-continue',result,start);
 assert.equal(g.status,'ready');assert.ok(result.current);
 assert.ok(g.references.some(r=>r.kind==='guide-excerpt'));
 assert.ok(result.current.materials.some(m=>m.label.includes('项目简介')));
 assert.equal(result.current.references.find(r=>r.id===result.current.targetId)?.kind,'form-field');
 const located=await api('task/locate',{stepId:result.current.id});assert.equal(located.shown,true);
 console.log(JSON.stringify({targetLocated:true,formWrites:0,synthetic:true}));
}finally{
 await mkdir(new URL('../.runtime/task-check/',import.meta.url),{recursive:true});
 await writeFile(new URL('../.runtime/task-check/model-'+Date.now()+'.json',import.meta.url),JSON.stringify(records,null,2),{mode:0o600});
}
