// Dedicated synthetic browser. No model can submit JavaScript, selectors or URLs.
import {spawn} from 'node:child_process';
import {readFile,mkdir} from 'node:fs/promises';
import {join,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createInterface} from 'node:readline';
const root=dirname(fileURLToPath(import.meta.url)),profile=join(root,'.runtime/browser-'+process.pid);
await mkdir(profile,{recursive:true});
const chrome=spawn('/usr/bin/google-chrome',['--headless=new','--disable-gpu','--remote-debugging-port=0','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--disable-extensions','about:blank'],{stdio:'ignore'});
let ws;
try{
 let endpoint;
 for(let i=0;i<100;i++){await new Promise(r=>setTimeout(r,100));try{const [port,path]=(await readFile(join(profile,'DevToolsActivePort'),'utf8')).trim().split('\n');endpoint='ws://127.0.0.1:'+port+path;break}catch{}}
 if(!endpoint)throw Error('CHROME_UNAVAILABLE');
 ws=new WebSocket(endpoint);await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject});
 let sequence=0;const pending=new Map();
 ws.onmessage=e=>{const r=JSON.parse(e.data);if(pending.has(r.id)){const p=pending.get(r.id);pending.delete(r.id);r.error?p.reject(Error('CDP_ERROR')):p.resolve(r.result)}};
 const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{const id=++sequence;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})}))});
 const {targetId}=await call('Target.createTarget',{url:'about:blank'}),{sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
 const c=(method,params={})=>call(method,params,sessionId);
 const evaluate=async(expression,awaitPromise=false)=>(await c('Runtime.evaluate',{expression,returnByValue:true,awaitPromise})).result.value;
 await c('Page.enable');await c('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false});
 const url=pathToFileURL(join(root,'fixtures/portal.html')).href;await c('Page.navigate',{url});
 for(let i=0;i<100;i++){if(await evaluate('document.URL==='+JSON.stringify(url)+'&&typeof window.loadCase==="function"'))break;await new Promise(r=>setTimeout(r,50));}
 await evaluate('document.fonts.ready.then(()=>true)',true);
 const settle=()=>evaluate('new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true))))',true);
 const observe=async()=>{await settle();return {image:(await c('Page.captureScreenshot',{format:'png',captureBeyondViewport:false})).data,
  oracle:await evaluate('({state:structuredClone(window.sim),controls:Array.from(document.querySelectorAll(".control")).map(e=>{let r=e.getBoundingClientRect();return {key:e.dataset.control,label:e.getAttribute("aria-label")||e.textContent,box:[r.left,r.top,r.right,r.bottom]}})})')}};
 console.log(JSON.stringify({ready:true,browser:await call('Browser.getVersion')}));
 for await(const line of createInterface({input:process.stdin,crlfDelay:Infinity})){
  let req;try{
   req=JSON.parse(line);if(req.op==='close')break;
   if(req.op==='reset'){await evaluate('window.loadCase('+JSON.stringify(req.configuration)+')');console.log(JSON.stringify(await observe()));continue;}
   if(req.op==='observe'){console.log(JSON.stringify(await observe()));continue;}
   if(req.op!=='act'||!['click','fill'].includes(req.action)||!Number.isFinite(req.x)||!Number.isFinite(req.y)||req.x<0||req.x>=1280||req.y<0||req.y>=800)throw Error('INVALID_ACTION');
   if(await evaluate('document.URL')!==url)throw Error('OUTSIDE_SYNTHETIC_PAGE');
   const key=await evaluate('document.elementFromPoint('+req.x+','+req.y+')?.closest(".control")?.dataset.control||null');
   await c('Input.dispatchMouseEvent',{type:'mousePressed',x:req.x,y:req.y,button:'left',clickCount:1});
   await c('Input.dispatchMouseEvent',{type:'mouseReleased',x:req.x,y:req.y,button:'left',clickCount:1});
   if(req.action==='fill'){
    if(typeof req.value!=='string'||req.value.length>120)throw Error('INVALID_VALUE');
    await c('Input.dispatchKeyEvent',{type:'keyDown',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});
    await c('Input.dispatchKeyEvent',{type:'keyUp',key:'a',code:'KeyA',windowsVirtualKeyCode:65,modifiers:2});
    await c('Input.insertText',{text:req.value});
   }
   await settle();console.log(JSON.stringify({sent:true,oracleHit:key}));
  }catch(error){console.log(JSON.stringify({error:/^[A-Z_]+$/.test(error.message)?error.message:'BROWSER_ERROR'}))}
 }
}finally{ws?.close();chrome.kill('SIGTERM');process.stdin.destroy()}
