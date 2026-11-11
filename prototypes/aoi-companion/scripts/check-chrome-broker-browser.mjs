// Disposable Chrome only. No production browser or model requests.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createServer} from 'node:http';
import {createRequire} from 'node:module';
import {readFile,writeFile,mkdir,stat,open} from 'node:fs/promises';
import {join,dirname,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';
import {loadMcpSdk} from '../lib/mcp-sdk.mjs';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const work=resolve(process.env.SAGE_BROKER_CHECK_DIR||join(root,'.runtime','broker-browser-check'));
await mkdir(work,{recursive:true,mode:0o700});
const sdkRoot=process.env.SAGE_MCP_SDK_ROOT;
assert(sdkRoot,'SAGE_MCP_SDK_ROOT must point to the installed SDK');
const sdk=await loadMcpSdk({sdkRoot});
const require=createRequire(join(sdkRoot,'package.json'));
const ws=await import(pathToFileURL(require.resolve('ws')).href);
const WebSocket=ws.WebSocket||ws.default,WebSocketServer=ws.WebSocketServer||ws.default.Server;
const source=JSON.parse(await readFile(process.env.SAGE_CHROME_CONFIG,'utf8'));
let chrome,broker,client,chromeEndpoint,connects=0,disconnects=0,started,markStarted,browserLog,brokerLog;
const peers=new Set();
const http=createServer((req,res)=>{
 if(req.url==='/started'){markStarted?.();res.end('ok');return;}
 res.setHeader('content-type','text/html');res.end('<!doctype html><title>SAGE isolated broker test</title><main>Connection continuity fixture</main>');
});
const wss=new WebSocketServer({noServer:true});
http.on('upgrade',(req,socket,head)=>{if(req.url!=='/cdp'){socket.destroy();return;}wss.handleUpgrade(req,socket,head,s=>wss.emit('connection',s));});
wss.on('connection',down=>{
 const up=new WebSocket(chromeEndpoint);peers.add(down);peers.add(up);const pending=[];connects++;
 down.on('message',data=>up.readyState===WebSocket.OPEN?up.send(data,{binary:false}):pending.push(data));
 up.on('open',()=>{for(const data of pending)up.send(data,{binary:false});pending.length=0;});
 up.on('message',data=>{if(down.readyState===WebSocket.OPEN)down.send(data,{binary:false});});
 down.on('error',()=>{});up.on('error',()=>{down.close();});
 down.on('close',()=>{peers.delete(down);up.close();});
 up.on('close',()=>{disconnects++;peers.delete(up);down.close();});
});
await new Promise(resolve=>http.listen(0,'127.0.0.1',resolve));
const port=http.address().port,fixture='http://127.0.0.1:'+port+'/fixture',socket=join(work,'session','server.sock');
async function poll(fn){for(let i=0;i<100;i++){try{const v=await fn();if(v)return v;}catch{}await delay(100);}throw Error('Fixture startup did not become ready');}
async function attach(){
 const c=new sdk.Client({name:'sage-broker-continuity-check',version:'1.0'});
 const t=new sdk.StdioClientTransport({command:process.execPath,args:[join(root,'scripts/chrome-broker-shim.mjs'),'--socket',socket],stderr:'pipe',env:{...process.env,SAGE_MCP_SDK_ROOT:sdkRoot}});
 t.stderr?.on('data',()=>{});c.onerror=()=>{};await c.connect(t);return c;
}
async function readCount(c,pageId){
 const r=await c.callTool({name:'evaluate_script',arguments:{pageId,function:'() => ({count:window.__sageBrokerWrites || 0})',waitForStableDom:false}});assert(!r.isError);
 const text=r.content.filter(x=>x.type==='text').map(x=>x.text).join('\n'),match=text.match(/\x60{3}json\s*\n([\s\S]*?)\n\x60{3}/);
 assert(match,'fixed readback must be JSON');return JSON.parse(match[1]).count;
}
try{
 browserLog=await open(join(work,'chrome-private.log'),'w',0o600);
 chrome=spawn('/usr/bin/google-chrome',['--headless=new','--no-sandbox','--disable-gpu','--disable-background-networking','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+join(work,'chrome-profile'),fixture],{stdio:['ignore',browserLog.fd,browserLog.fd]});
 chromeEndpoint=await poll(async()=>{const [p,route]=(await readFile(join(work,'chrome-profile','DevToolsActivePort'),'utf8')).trim().split(/\r?\n/);return 'ws://127.0.0.1:'+p+route;});
 const config=join(work,'isolated-config.json');await writeFile(config,JSON.stringify({cli:source.cli,endpoint:'ws://127.0.0.1:'+port+'/cdp'}),{mode:0o600});
 brokerLog=await open(join(work,'broker-private.log'),'w',0o600);
 broker=spawn(process.execPath,[join(root,'scripts/chrome-broker.mjs'),'--socket',socket,'--config',config],{env:{...process.env,SAGE_MCP_SDK_ROOT:sdkRoot},stdio:['ignore',brokerLog.fd,brokerLog.fd]});
 await poll(async()=>{const s=await stat(socket);return s.isSocket();});
 client=await attach();const tools=await client.listTools();assert(tools.tools.some(x=>x.name==='list_pages'));
 const pages=await client.callTool({name:'list_pages',arguments:{}});assert(!pages.isError,JSON.stringify(pages).slice(0,500));
 const line=pages.content.filter(x=>x.type==='text').map(x=>x.text).join('\n').split('\n').find(x=>x.includes(fixture));assert(line);
 const pageId=Number(line.match(/^(\d+):/)[1]);
 assert(!(await client.callTool({name:'evaluate_script',arguments:{pageId,function:'() => { window.__sageBrokerWrites=0; return {ready:true}; }',waitForStableDom:false}})).isError);
 assert.equal(connects,1);assert.equal(disconnects,0);const brokerPid=broker.pid;
 await client.close();client=null;client=await poll(async()=>{try{return await attach();}catch{return null;}});
 assert.equal(broker.pid,brokerPid);assert.equal(await readCount(client,pageId),0);assert.equal(connects,1);assert.equal(disconnects,0);
 started=new Promise(resolve=>{markStarted=resolve;});const abort=new AbortController();
 const action=client.callTool({name:'evaluate_script',arguments:{pageId,function:'async () => { window.__sageBrokerWrites++; await fetch("/started"); await new Promise(r=>setTimeout(r,500)); return {done:true}; }',waitForStableDom:false}},undefined,{signal:abort.signal}).catch(()=>null);
 await Promise.race([started,delay(10000).then(()=>{throw Error('Synthetic operation never dispatched');})]);
 abort.abort();await client.close();client=null;await action;await delay(700);
 client=await poll(async()=>{try{return await attach();}catch{return null;}});
 assert.equal(await readCount(client,pageId),1);assert.equal(connects,1);assert.equal(disconnects,0);
 await client.close();client=null;
 const report={productionBrowserTouched:false,modelCalls:0,brokerProcessSurvivedClients:true,clientSessions:3,upstreamBrowserConnections:connects,upstreamDisconnectsBeforeCleanup:disconnects,abandonedSyntheticActionExecutions:1,submitted:0,socketMode:(await stat(socket)).mode&0o777};
 assert.equal(report.socketMode,0o600);await writeFile(join(work,'result.json'),JSON.stringify(report,null,2)+'\n');console.log(JSON.stringify(report));
}finally{
 await client?.close().catch(()=>{});
 if(broker&&broker.exitCode===null){broker.kill('SIGTERM');await Promise.race([new Promise(r=>broker.once('exit',r)),delay(3000)]);if(broker.exitCode===null)broker.kill('SIGKILL');}
 for(const p of peers)p.terminate();await new Promise(r=>wss.close(r));await new Promise(r=>http.close(r));
 if(chrome&&chrome.exitCode===null){chrome.kill('SIGTERM');await Promise.race([new Promise(r=>chrome.once('exit',r)),delay(3000)]);if(chrome.exitCode===null)chrome.kill('SIGKILL');}
 await browserLog?.close();await brokerLog?.close();
}
