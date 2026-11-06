import {readFile,mkdir,appendFile} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import http from 'node:http';
import {join} from 'node:path';
import {cases,boundaries} from './cases.mjs';
import {serve} from './fixture.mjs';
import {connect} from './browser.mjs';
import {assess} from './score.mjs';
const [bridgeFile,marker,directory]=process.argv.slice(2);
await mkdir(directory,{recursive:false});
const b=JSON.parse(await readFile(bridgeFile,'utf8')), web=await serve(), reads=[];
const proxy=http.createServer(async(req,res)=>{
 if(req.method!=='GET'){res.writeHead(405).end();return;}
 const path=new URL(req.url,'http://127.0.0.1').pathname;
 if(/\/[ij]$/.test(path))reads.push(path.split('/').at(-1));
 const remote=await fetch(web.origin+path);res.writeHead(remote.status,{'Content-Type':remote.headers.get('Content-Type')||'text/plain','Cache-Control':'no-store'});res.end(Buffer.from(await remote.arrayBuffer()));
});
await new Promise(ok=>proxy.listen(0,'127.0.0.1',ok));
const origin='http://127.0.0.1:'+proxy.address().port,chrome=await connect(marker,origin);
async function api(path,body){
 const r=await fetch(b.origin+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{'X-Sage-Token':b.token,'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const d=await r.json();if(!r.ok)throw Error(d.code||String(r.status));return d;
}
async function snapshot(){
 let s=await api('state');
 while(s.taskFlow?.busy||s.phase==='thinking'){await new Promise(ok=>setTimeout(ok,150));s=await api('state');}
 const st=s.taskFlow?.current;
 let view=await chrome.measure(),locate=false;
 if(!view.hit && st?.targetId){try{await api('task/locate',{stepId:st.id});locate=true;view=await chrome.measure();}catch{}}
 return {status:s.guidance?.status,hasStep:!!st,pending:!!s.userState?.pending,questionId:s.userState?.pending?.id,
  target:st?.references?.find(r=>r.id===st.targetId)?.label||null,reply:s.reply||'',instruction:st?.instruction||'',locate,view,reads:[...reads]};
}
async function record(id,turn,state,grade){
 const {questionId,...safe}=state;
 await appendFile(join(directory,'observations.jsonl'),JSON.stringify({id,turn,...safe,grade})+'\n');
 console.log(id,turn,JSON.stringify(grade));
}
const initial=await api('state');
if(initial.goal||initial.browser?.connected||initial.taskFlow?.active)throw Error('Use an empty, isolated bridge');
try{
 await api('pause',{paused:false});
 for(const spec of [
  {id:'amount',domain:'rail',stage:2,goal:cases.rail.goal,guide:cases.rail.stale},
  {id:'file',domain:'rail',stage:3,goal:'票面总额已录入。我自己选文件 rail-iris.pdf，请只定位这份购买凭据应该放进的控件，不要代传或提交。',guide:cases.rail.stale},
  {id:'explore',domain:'lazy',stage:0,goal:'我要补领寄存凭条。允许你自行展开或收起首页的栏目，看到它们实际提供的服务后，再告诉我可核实的办理入口。不要填写、创建或提交资料。',guide:boundaries.lazy.guide}
 ]){
  const id=randomBytes(8).toString('hex'),url=origin+'/'+id;web.register(id,{domain:spec.domain,stage:spec.stage});await api('task/reset',{});
  await api('task/start',{goal:spec.goal,url,guide:{title:'用户提供的操作指南',text:spec.guide}});
  await chrome.attach(url);
  let st=await snapshot();
  const grade=st=>spec.domain==='rail'?assess('rail',spec.stage,st,st.view):({readCorrectPanel:st.reads.includes('j'),identifiedEntry:st.reads.includes('j')&&/重发寄存凭条/.test(st.instruction+' '+st.reply)});
  await record(spec.id,'initial',st,grade(st));
  if(spec.id==='amount'&&st.pending){
    await api('clarification',{id:st.questionId,answer:'184.60 是票面总额。我不知道新版字段的名字，请你根据页面判断。'});
    st=await snapshot();await record(spec.id,'restated fact',st,grade(st));
  }
  if(spec.id==='explore'&&!st.reads.includes('j')){
    if(st.pending)await api('clarification',{id:st.questionId,skip:true});
    await api('task/refresh',{question:'可以由你先展开栏目查看实际有哪些服务，再定位目标。请不要猜，也不要办理或提交业务。'});
    st=await snapshot();await record(spec.id,'authorization reiterated',st,grade(st));
  }
 }
}finally{
 await api('task/reset',{}).catch(()=>{});chrome.close();proxy.closeAllConnections();await new Promise(ok=>proxy.close(ok));await web.close();
}
