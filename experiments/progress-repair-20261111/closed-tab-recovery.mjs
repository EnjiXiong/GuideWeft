// Connection regression, not a new held-out task. Only the disposable local
// browser from launch.sh is accessible through this marker and fixture origin.
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {connectBridge} from '../full-workflow-holdout-20261110/bridge.mjs';
const [bridgeFile,marker,out]=process.argv.slice(2);
await mkdir(out,{recursive:false});
const server=createServer((req,res)=>{res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end('<!doctype html><meta charset="utf-8"><title>联系申请</title><main><h1>联系申请</h1><label>联系事由<input></label><button>Submit</button></main>');});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
const [port,path]=(await readFile(marker,'utf8')).trim().split('\n');const socket=new WebSocket('ws://127.0.0.1:'+port+path);
await new Promise((r,j)=>{socket.onopen=r;socket.onerror=j;});let seq=0;const pending=new Map();socket.onmessage=e=>{const m=JSON.parse(e.data),p=pending.get(m.id);if(p){pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}};
const cdp=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});
const bridge=await connectBridge(bridgeFile);let result;
try{
 await bridge.request('pause',{paused:false});await bridge.request('task/start',{url,goal:'请指导我在联系申请填写联系事由 weekly check，最后停在 Submit 前。',guide:{title:'联系申请说明',text:'填写联系事由，核对后停在 Submit 前，不提交。'}});
 const before=await bridge.ready();if(!before.taskFlow.current?.targetId)throw Error('Initial cue absent');
 const pages=(await cdp('Target.getTargets')).targetInfos.filter(p=>p.type==='page'&&p.url===url);if(pages.length!==1)throw Error('Fixture origin is not unique');
 const replacement=await cdp('Target.createTarget',{url});await cdp('Target.closeTarget',{targetId:pages[0].targetId});
 await bridge.request('task/refresh',{});const after=await bridge.ready();
 result={pass:after.taskFlow.id===before.taskFlow.id&&after.taskFlow.goal===before.taskFlow.goal&&after.taskFlow.guideText===before.taskFlow.guideText&&after.taskFlow.current?.pageControl?.label==='联系事由'&&after.browser.connected&&!after.taskFlow.error,oldTargetClosed:true,replacementCreated:true,sameTask:after.taskFlow.id===before.taskFlow.id,goalRetained:after.taskFlow.goal===before.taskFlow.goal,guideRetained:after.taskFlow.guideText===before.taskFlow.guideText,target:after.taskFlow.current?.pageControl?.label,error:after.taskFlow.error,browserConnected:after.browser.connected,formWrites:0,submissions:0};
 await writeFile(out+'/state.json',JSON.stringify({before,after},null,2));
}catch(e){result={pass:false,error:e.message};}
finally{await writeFile(out+'/summary.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));await bridge.request('task/reset',{}).catch(()=>{});socket.close();await new Promise(r=>server.close(r));}
