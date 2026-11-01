// Render only generated local fixture pages in a dedicated headless Chrome.
import {spawn} from 'node:child_process';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
const root=dirname(fileURLToPath(import.meta.url)),runtime=join(root,'.runtime/render');
await mkdir(runtime,{recursive:true});
const chrome=spawn(process.argv[2]||'/usr/bin/google-chrome',['--headless=new','--disable-gpu','--remote-debugging-port=0',
 '--user-data-dir='+runtime,'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-extensions','about:blank'],{stdio:'ignore'});
let ws;
try {
 let endpoint;
 for(let i=0;i<100;i++){
  await new Promise(r=>setTimeout(r,100));
  try{const [port,path]=(await readFile(join(runtime,'DevToolsActivePort'),'utf8')).trim().split('\n');endpoint='ws://127.0.0.1:'+port+path;break;}catch{}
 }
 if(!endpoint)throw Error('Headless Chrome unavailable');
 ws=new WebSocket(endpoint);await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
 let seq=0;const pending=new Map();
 ws.onmessage=e=>{const r=JSON.parse(e.data);if(r.id&&pending.has(r.id)){const {resolve,reject}=pending.get(r.id);pending.delete(r.id);r.error?reject(Error(r.error.message)):resolve(r.result);}};
 const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}));});
 const {targetId}=await call('Target.createTarget',{url:'about:blank'});
 const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
 await call('Page.enable',{},sessionId);
 await call('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false},sessionId);
 const pages=JSON.parse(await readFile(join(root,'fixtures/pages.json'),'utf8'));
 for(const p of [...pages,{id:'smoke',file:'smoke.html'}]){
  const url=pathToFileURL(join(root,'fixtures',p.file)).href;
  await call('Page.navigate',{url},sessionId);
  for(let i=0;i<100;i++){
   const r=await call('Runtime.evaluate',{expression:'document.URL==='+JSON.stringify(url)+'&&document.readyState==="complete"&&!!document.querySelector(".candidate")',returnByValue:true},sessionId);
   if(r.result.value)break;
   await new Promise(r=>setTimeout(r,50));
  }
  await call('Runtime.evaluate',{expression:'document.fonts.ready.then(()=>true)',awaitPromise:true,returnByValue:true},sessionId);
  const r=await call('Runtime.evaluate',{expression:`Array.from(document.querySelectorAll('.candidate')).map(e=>{const r=e.getBoundingClientRect();return {id:e.dataset.id,label:e.dataset.label||e.textContent.trim(),role:e.dataset.role||'button',box:[r.left,r.top,r.right,r.bottom]}})`,returnByValue:true},sessionId);
  const candidates=r.result.value;
  if(!candidates?.length||candidates.some(c=>c.box[0]<0||c.box[1]<0||c.box[2]>1280||c.box[3]>800))throw Error('Candidate outside fixed viewport: '+p.id);
  const screenshot=await call('Page.captureScreenshot',{format:'png',captureBeyondViewport:false},sessionId);
  await writeFile(join(root,'fixtures',p.id+'.png'),Buffer.from(screenshot.data,'base64'));
  await writeFile(join(root,'fixtures',p.id+'-candidates.json'),JSON.stringify(candidates,null,2)+'\n');
 }
 const version=await call('Browser.getVersion');await writeFile(join(root,'fixtures/render-environment.json'),JSON.stringify({version,viewport:[1280,800],deviceScaleFactor:1},null,2)+'\n');
 console.log(JSON.stringify({rendered:pages.length+1,syntheticOnly:true}));
}finally{ws?.close();chrome.kill('SIGTERM');}
