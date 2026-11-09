import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {menuExplorationScript} from '../lib/menu-exploration.mjs';
import {pageEvidenceScript} from '../lib/chrome-observer.mjs';

const requests = [];
const body = '<!doctype html><title>Menu regression</title><main><h1>Services</h1>' +
  '<button aria-expanded="false" aria-controls="alpha">Workspace one</button><nav id="alpha" hidden></nav>' +
  '<details><summary>Workspace two</summary><nav id="beta"></nav></details>' +
  '<nav class="accordion"><div><div class="accordion-header">Workspace three</div><div class="panel-body" hidden><ul><li><a>Existing route</a></li></ul></div></div></nav>' +
  '<button aria-expanded="false" aria-controls="empty">Empty workspace</button><nav id="empty" hidden></nav>' +
  '<form><button aria-expanded="false" aria-controls="danger">Submit</button><nav id="danger" hidden></nav></form>' +
  '<a href="/must-not-navigate" aria-expanded="false" aria-controls="link">Navigate away</a><nav id="link" hidden></nav>' +
  '<button aria-expanded="false" aria-controls="disabled" disabled>Disabled</button><nav id="disabled" hidden></nav>' +
  '<button aria-expanded="false" aria-controls="edit">Fields</button><nav id="edit" hidden><input></nav>' +
  '<button aria-expanded="false" aria-controls="save">Save</button><nav id="save" hidden></nav>' +
  '<button aria-expanded="false" aria-controls="replace">Replace me</button><nav id="replace" hidden></nav>' +
  '</main><script>' +
  'window.events=[]; document.addEventListener("click", e=>{const n=e.target;events.push(n.textContent);' +
  'if(n.closest("form"))e.preventDefault();' +
  'if(n.getAttribute("aria-controls")==="replace"){n.replaceWith(n.cloneNode(true));return;}' +
  'const id=n.getAttribute("aria-controls");if(id&&["alpha","empty"].includes(id)){n.setAttribute("aria-expanded","true");const panel=document.getElementById(id);panel.hidden=false;if(id==="alpha")fetch("/alpha").then(r=>r.text()).then(t=>panel.innerHTML="<a>"+t+"</a>");}' +
  'if(n.classList.contains("accordion-header"))n.nextElementSibling.hidden=false;});' +
  'document.querySelector("details").addEventListener("toggle",async e=>{if(e.target.open){const text=await(await fetch("/beta")).text();document.getElementById("beta").innerHTML="<a>"+text+"</a>";}});' +
  '</script>';
const server = createServer((req,res) => {
  requests.push(req.url);
  if (req.url === '/') res.writeHead(200, {'Content-Type':'text/html'}).end(body);
  else if (['/alpha','/beta'].includes(req.url)) setTimeout(() => res.end(req.url === '/alpha' ? 'New membership' : 'Update delivery address'), 100);
  else res.writeHead(404).end();
});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const profile = await mkdtemp(join(tmpdir(),'sage-menu-browser-'));
const chrome = spawn('/usr/bin/google-chrome',['--headless','--no-first-run','--no-default-browser-check','--disable-dev-shm-usage','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'], {stdio:'ignore'});
let socket;
try {
  let marker;
  while (!marker) {
    if (chrome.exitCode !== null) throw Error('Chrome exited during startup');
    marker = await readFile(join(profile,'DevToolsActivePort'),'utf8').catch(() => '');
    if (!marker) await new Promise(resolve => setTimeout(resolve,50));
  }
  const [port,path] = marker.trim().split('\n');
  socket = new WebSocket('ws://127.0.0.1:'+port+path);
  await new Promise((resolve,reject) => {socket.onopen=resolve;socket.onerror=reject;});
  let sequence = 0;
  const pending = new Map();
  socket.onmessage = event => {
    const message = JSON.parse(event.data), item = pending.get(message.id);
    if (!item) return;
    pending.delete(message.id);
    if (message.error) item.reject(Error(message.error.message));
    else item.resolve(message.result);
  };
  const call = (method,params={},sessionId) => new Promise((resolve,reject) => {
    const id=++sequence;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params,sessionId}));
  });
  const {targetId}=await call('Target.createTarget',{url:origin});
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  const evaluate=async expression => {
    const result=await call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true},sessionId);
    if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description);
    return result.result.value;
  };
  while (!(await evaluate('document.readyState==="complete" && location.origin==='+JSON.stringify(origin)))) await new Promise(resolve=>setTimeout(resolve,50));
  const page=await evaluate('({url:location.href,epoch:performance.timeOrigin})');
  const unchanged=await evaluate('('+menuExplorationScript({...page,url:origin+'/wrong',visited:[]})+')()');
  assert.equal(unchanged.error,'stale_page');
  assert.deepEqual(await evaluate('events'),[]);
  const before=await evaluate('('+pageEvidenceScript(true)+')()');
  assert.ok(before.some(e=>e.label==='Workspace one'&&e.ui.expanded===false));
  assert.deepEqual(await evaluate('events'),[]);
  const visited=[], actions=[];
  for (;;) {
    const result=await evaluate('('+menuExplorationScript({...page,visited})+')()');
    assert.ok(!result.error);
    if(result.done)break;
    assert.ok(!visited.includes(result.key));
    visited.push(result.key);actions.push(result);
  }
  assert.deepEqual(actions.map(x=>x.label),['Workspace one','Workspace two','Workspace three','Empty workspace','Replace me']);
  assert.equal(actions[0].ready,true);assert.equal(actions[1].ready,true);
  assert.equal(actions[3].ready,false);
  assert.deepEqual(await evaluate('events'),['Workspace one','Workspace two','Workspace three','Empty workspace','Replace me']);
  assert.equal(requests.filter(r=>r==='/alpha').length,1);
  assert.equal(requests.filter(r=>r==='/beta').length,1);
  assert.ok(!requests.includes('/must-not-navigate'));
  const after=await evaluate('('+pageEvidenceScript(true)+')()');
  assert.ok(after.some(e=>e.label==='New membership'));
  assert.ok(after.some(e=>e.label==='Update delivery address'));
  assert.ok(after.some(e=>e.label==='Existing route'));
  await evaluate('document.querySelector("[aria-controls=alpha]").setAttribute("aria-expanded","false");document.getElementById("alpha").hidden=true');
  const collapsed=await evaluate('('+pageEvidenceScript(true)+')()');
  const target=collapsed.find(e=>e.label==='Workspace one');
  const count=await evaluate('events.length');
  await evaluate('document.querySelector("[aria-controls=alpha]").textContent="Changed header"');
  const changed=await evaluate('('+menuExplorationScript({...page,visited:[],target})+')()');
  assert.equal(changed.error,'stale_menu');
  assert.equal(await evaluate('events.length'),count);
  await evaluate('document.querySelector("[aria-controls=alpha]").textContent="Workspace one"');
  const directed=await evaluate('('+menuExplorationScript({...page,visited:[],target})+')()');
  assert.equal(directed.expanded,true);
  assert.equal(directed.label,'Workspace one');
  assert.equal(await evaluate('events.length'),count+1);
  console.log('Actual Chrome verified async reads, native details, accordion, repeated-node suppression, protected controls, targeted opening and page/control freshness.');

} finally {
  socket?.close();
  chrome.kill();
  await new Promise(resolve=>chrome.exitCode!==null?resolve():chrome.once('exit',resolve));
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
  await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});
}
