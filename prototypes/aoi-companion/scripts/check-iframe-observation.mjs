import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {TASK_PAGE_STATE} from '../lib/chrome-observer.mjs';

const server=createServer((req,res)=>{
  res.setHeader('Content-Type','text/html');
  res.setHeader('Cache-Control','no-store');
  if(req.url==='/')res.end('<!doctype html><title>Stable host</title><main><button>Start request</button><iframe id="work" src="/child"></iframe></main>');
  else if(req.url==='/slow')setTimeout(()=>res.end('<!doctype html><form><label>Identifier<input required></label></form>'),300);
  else res.end('<!doctype html><form><label>Name<input required></label><label>Receipt<input type="file"></label></form>');
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin='http://127.0.0.1:'+server.address().port;
const profile=await mkdtemp(join(tmpdir(),'sage-frame-browser-'));
const chrome=spawn('/usr/bin/google-chrome',['--headless','--no-first-run','--no-default-browser-check','--disable-dev-shm-usage','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
let socket;
try{
  let marker;
  while(!marker){
    if(chrome.exitCode!==null)throw Error('Chrome exited during startup');
    marker=await readFile(join(profile,'DevToolsActivePort'),'utf8').catch(()=>'');
    if(!marker)await new Promise(resolve=>setTimeout(resolve,50));
  }
  const [port,path]=marker.trim().split('\n');
  socket=new WebSocket('ws://127.0.0.1:'+port+path);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  let sequence=0;
  const pending=new Map();
  socket.onmessage=event=>{
    const message=JSON.parse(event.data),item=pending.get(message.id);
    if(!item)return;
    pending.delete(message.id);
    if(message.error)item.reject(Error(message.error.message));else item.resolve(message.result);
  };
  const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
    const id=++sequence;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params,sessionId}));
  });
  const {targetId}=await call('Target.createTarget',{url:origin});
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  const evaluate=async expression=>{
    const result=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},sessionId);
    if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description);
    return result.result.value;
  };
  while(!(await evaluate('document.readyState==="complete" && location.origin==='+JSON.stringify(origin))))await new Promise(resolve=>setTimeout(resolve,30));
  const snapshot=()=>evaluate('('+TASK_PAGE_STATE+')()');
  const key=state=>JSON.stringify([state.url,state.epoch,state.frameDocuments]);
  const first=await snapshot();
  assert.equal(first.ready,true);assert.equal(first.frameDocuments.length,1);
  await evaluate('document.querySelector("iframe").contentDocument.querySelector("input").value="Example";document.querySelector("iframe").contentDocument.querySelector("form").append("Last updated now")');
  assert.equal(key(await snapshot()),key(first));
  await evaluate('new Promise(resolve=>{const frame=document.getElementById("work");frame.addEventListener("load",resolve,{once:true});frame.src="/child"})');
  const reload=await snapshot();
  assert.equal(reload.url,first.url);assert.equal(reload.epoch,first.epoch);
  assert.equal(reload.frameDocuments[0][0],first.frameDocuments[0][0]);
  assert.notEqual(reload.frameDocuments[0][1],first.frameDocuments[0][1]);
  assert.notEqual(key(reload),key(first));
  await evaluate('new Promise(resolve=>{const old=document.getElementById("work"),frame=old.cloneNode();frame.addEventListener("load",resolve,{once:true});old.replaceWith(frame)})');
  const replaced=await snapshot();
  assert.notEqual(replaced.frameDocuments[0][0],reload.frameDocuments[0][0]);
  assert.notEqual(key(replaced),key(reload));
  await evaluate('new Promise(resolve=>{const frame=document.createElement("iframe");frame.hidden=true;frame.src="/hidden";frame.addEventListener("load",resolve,{once:true});document.body.append(frame)})');
  assert.equal(key(await snapshot()),key(replaced));
  await evaluate('new Promise(resolve=>{const frame=document.querySelector("iframe[hidden]");frame.addEventListener("load",resolve,{once:true});frame.src="/hidden?again=1"})');
  assert.equal(key(await snapshot()),key(replaced));
  await evaluate('const slow=document.createElement("iframe");slow.id="slow";slow.src="/slow";document.body.append(slow)');
  const loading=await snapshot();
  assert.equal(loading.ready,false);
  assert.notEqual(key(loading),key(replaced));
  await evaluate('new Promise(resolve=>{const frame=document.getElementById("slow");if(frame.contentDocument.readyState==="complete"&&frame.contentDocument.location.pathname==="/slow")resolve();else frame.addEventListener("load",resolve,{once:true})})');
  const ready=await snapshot();
  assert.equal(ready.ready,true);assert.equal(ready.frameDocuments.length,2);
  assert.equal(key(await snapshot()),key(ready));
  const serialized=JSON.stringify(ready);
  assert.ok(!serialized.includes('Example'));
  console.log('Real Chrome verified same-URL reload, iframe replacement, hidden iframe exclusion, pending navigation and field/content stability.');
}finally{
  socket?.close();
  chrome.kill();
  await new Promise(resolve=>chrome.exitCode!==null?resolve():chrome.once('exit',resolve));
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});
}
