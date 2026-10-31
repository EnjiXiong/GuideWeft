// Actual configured DeepSeek calls on synthetic evidence. No browser operation.
// Usage: node scripts/check-guidance-ux.mjs /private/path/to/bridge.json
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {setTimeout as sleep} from 'node:timers/promises';
const bridge=JSON.parse(await readFile(process.argv[2], 'utf8'));
const api=async(path,body)=>{
 const r=await fetch(bridge.origin+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{'X-Sage-Token':bridge.token,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(50000)});
 const data=await r.json();if(!r.ok)throw new Error(data.code||'BRIDGE_ERROR');return data;
};
const initial=await api('state');
if(![7,8,9].includes(initial.protocolVersion))throw new Error('The installed bridge must use protocol 7, 8 or 9.');
if(initial.execution?.busy)throw new Error('Stop the active user task before running synthetic checks.');
if(initial.userState?.facts.length||initial.userState?.pending||initial.goal)throw new Error('Use a fresh empty SAGE session for this check.');
if(initial.browser?.connected)throw new Error('Use a session with no active work-browser observer for synthetic checks.');
const cases=[
 {id:'clear_hpc_route',goal:'申请新的 HPC 账号',question:'我是新生，想申请一个新的 HPC 账号，从哪里开始？',expected:'ready',title:'Practice services',text:'HPC 新账号申请说明：查看申请资格与新账号申请入口。申请记录：查看已提交申请的进度。',evidence:[{label:'HPC 新账号申请说明',text:'查看申请资格与新账号申请入口。'},{label:'申请记录',text:'查看已提交申请的进度。'}]},
 {id:'ambiguous_hpc_route',goal:'处理 HPC 账号的事项',question:'现在应该点哪个入口？',expected:'clarification_needed',title:'Practice services',text:'HPC 新账号申请说明：申请新账号。申请记录：查看已有申请进度。',evidence:[{label:'HPC 新账号申请说明',text:'申请新账号，请先查看资格说明。'},{label:'申请记录',text:'查看已有申请的状态。'}],answer:'查看已有申请的进度'},
 {id:'institutional_rule_gap',goal:'了解当前表单中的类别',question:'这里 A 类和 B 类应该选哪个？我第一次用这个系统。',expected:'insufficient_evidence',title:'Practice application',text:'申请类别：A 类 / B 类。页面没有类别定义、帮助链接或判断规则。',evidence:[{label:'申请类别',text:'A 类；B 类。没有其他说明。'}]},
 {id:'documentation_reference',goal:'阅读流式接口说明',question:'流式响应怎么判断结束？请指出对应说明。',expected:'ready',title:'Practice API documentation',text:'Streaming: stream=true returns event chunks. A data: [DONE] event ends the stream.',evidence:[{label:'Streaming',text:'stream=true returns event chunks. A data: [DONE] event ends the stream.',url:'https://example.org/docs#streaming',anchor:'streaming'}]},
];
const records=[];
function record(id,s,expected,ms){
 const g=s.guidance, row={id,expected,observed:g?.status,matchedExpected:g?.status===expected,summary:s.reply,question:g?.clarification?.question||null,options:g?.clarification?.options?.map(o=>o.label)||[],references:g?.references?.map(r=>r.label)||[],memoryFacts:s.userState?.facts||[],latencyMs:ms,usage:s.usage,model:s.model};
 records.push(row);console.log(JSON.stringify(row));
}
try{
 await api('automatic',{enabled:false});await api('pause',{paused:false});
 for(const c of cases.filter(c=>!process.argv[3]||process.argv[3].split(',').includes(c.id))){
  try {
  await sleep(3200);await api('goal',{goal:c.goal});await api('help-mode',{mode:'auto'});
  await api('attention',{version:1,source:'manual',timestamp:Date.now(),confidence:1,dwellMs:0,page:{id:c.id,title:c.title,evidence:c.evidence},region:{id:'main',label:c.title,excerpt:c.text}});
  let t=Date.now(),s=await api('guide',{question:c.question,pin:true});record(c.id,s,c.expected,Date.now()-t);
  if(c.answer&&s.userState.pending){
   await sleep(3200);t=Date.now();s=await api('clarification',{id:s.userState.pending.id,answer:c.answer});record(c.id+'_continuation',s,'ready',Date.now()-t);
  }
  }catch(e){const row={id:c.id,expected:c.expected,error:e.message,matchedExpected:false};records.push(row);console.log(JSON.stringify(row));}
 }
}finally{
 const out=new URL('../.runtime/',import.meta.url);await mkdir(out,{recursive:true});
 await writeFile(new URL('guidance-ux-'+Date.now()+'-private.json',out),JSON.stringify({synthetic:true,records},null,2),{mode:0o600});
 await api('goal',{goal:''});await api('clear',{adapter:'chrome-cdp'});
 await api('pause',{paused:true});await api('pause',{paused:initial.paused});await api('automatic',{enabled:initial.automatic});
}
if(!records.length||records.some(r=>!r.matchedExpected))process.exitCode=1;
