import test,{before} from 'node:test';
import assert from 'node:assert/strict';
import {access,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join} from 'node:path';
import {createServer} from 'node:http';import {execFile} from 'node:child_process';import {promisify} from 'node:util';
import {menuExplorationScript} from '../lib/menu-exploration.mjs';
import {pageEvidenceScript} from '../lib/chrome-observer.mjs';
import {taskTargetScript} from '../lib/task-cue.mjs';
let chrome;try{await access('/usr/bin/google-chrome');chrome='/usr/bin/google-chrome';}catch{}
let results;
async function browserFixture(menuSource,evidenceSource,cueSource){
 try{
  const evaluate=(source,options)=>(0,eval)('('+source.replace('{"placeholder":true}',JSON.stringify(options))+')')();
  const read=()=>evaluate(evidenceSource),run=options=>evaluate(menuSource,{url:location.href,epoch:performance.timeOrigin,visited:[],...options});
  const button=document.getElementById('manual'),panel=document.getElementById('manual-panel');let manualClicks=0;
  button.onclick=()=>{manualClicks++;button.setAttribute('aria-expanded','true');panel.hidden=false;};
  const target=read().find(e=>e.label==='Manual group');
  const overview=await run({}),manual=await run({target});
  const cue=evaluate(cueSource,{url:location.href,epoch:performance.timeOrigin,target,inspect:true,requireUnique:true});
  const stale=[];let inertCue;
  for(const [mutate,restore]of [
   [()=>button.textContent='Changed name',()=>button.textContent='Manual group'],
   [()=>button.disabled=true,()=>button.disabled=false],
   [()=>document.body.inert=true,()=>document.body.inert=false],
   [()=>button.setAttribute('aria-expanded','true'),()=>button.setAttribute('aria-expanded','false')],
   [()=>button.remove(),()=>document.body.prepend(button)],
  ]){mutate();stale.push(await run({target}));if(document.body.inert)inertCue=evaluate(cueSource,{url:location.href,epoch:performance.timeOrigin,target,inspect:true,requireUnique:true});restore();}
  stale.push(await run({target,epoch:performance.timeOrigin-1}));
  const frame=document.createElement('iframe');document.body.append(frame);
  frame.contentDocument.body.innerHTML='<button aria-expanded="false" aria-controls="frame-panel">Frame group</button><div id="frame-panel" hidden><a href="/route">Frame route</a></div>';
  const frameTarget=read().find(e=>e.label==='Frame group');frame.inert=true;
  const inertFrame=await run({target:frameTarget}),inertFrameCue=evaluate(cueSource,{url:location.href,epoch:performance.timeOrigin,target:frameTarget,inspect:true,requireUnique:true});
  frame.remove();
  // Semantic navigation remains eligible for automatic disclosure, but only
  // on the active page surface, never through an overlaid modal.
  document.body.insertAdjacentHTML('beforeend','<button id="supported" aria-expanded="false" aria-controls="safe-panel">Supported group</button><nav id="safe-panel" hidden><a href="/route">Observed route</a></nav>');
  const safe=document.getElementById('supported'),safePanel=document.getElementById('safe-panel');let safeClicks=0;
  safe.onclick=()=>{safeClicks++;safe.setAttribute('aria-expanded','true');safePanel.hidden=false;};
  const safeTarget=read().find(e=>e.label==='Supported group');
  document.body.insertAdjacentHTML('beforeend','<div id="modal" role="dialog" aria-modal="true" style="position:fixed;inset:0;background:white;z-index:10"><button>Modal detail</button></div>');
  const coveredOverview=await run({}),coveredTarget=await run({target:safeTarget}),coveredClicks=safeClicks;
  document.getElementById('modal').remove();
  const expanded=await run({target:safeTarget});
  document.body.insertAdjacentHTML('beforeend','<button id="uncertain" aria-expanded="false" aria-controls="uncertain-panel">Unconfirmed group</button><nav id="uncertain-panel" hidden><a href="/other">Another route</a></nav>');
  let uncertainClicks=0;document.getElementById('uncertain').onclick=()=>{uncertainClicks++;document.getElementById('uncertain-panel').hidden=false;};
  const uncertain=await run({target:read().find(e=>e.label==='Unconfirmed group')});
  document.getElementById('result').textContent=JSON.stringify({overview,manual,cue,manualClicks,stale,inertCue,inertFrame,inertFrameCue,coveredOverview,coveredTarget,coveredClicks,expanded,safeClicks,uncertain,uncertainClicks});
 }catch(error){document.getElementById('result').textContent=JSON.stringify({error:error.stack});}
}
before(async()=>{
 if(!chrome)return;
 const script='addEventListener("load",()=>('+browserFixture+')('+JSON.stringify(menuExplorationScript({placeholder:true}))+','+JSON.stringify(pageEvidenceScript())+','+JSON.stringify(taskTargetScript({placeholder:true}))+'));';
 const html='<!doctype html><button id="manual" aria-expanded="false" aria-controls="manual-panel">Manual group</button><div id="manual-panel" hidden><a href="/route">Observed route</a></div><pre id="result"></pre><script>'+script+'</script>';
 const server=createServer((req,res)=>res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html));
 const profile=await mkdtemp(join(tmpdir(),'sage-disclosure-'));
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const {stdout}=await promisify(execFile)(chrome,['--headless=new','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--user-data-dir='+profile,'--virtual-time-budget=2500','--dump-dom','http://127.0.0.1:'+server.address().port],{timeout:20000,maxBuffer:2*1024*1024});
  const raw=stdout.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1];assert.ok(raw);
  results=JSON.parse(raw.replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&'));assert.equal(results.error,undefined,results.error);
 }finally{await new Promise(resolve=>server.close(resolve));await rm(profile,{recursive:true,force:true});}
});
const check=(name,fn)=>test(name,{skip:!chrome},fn);
check('a stable unsupported navigation container remains manual with a valid cue and zero clicks',()=>{
 assert.deepEqual(results.overview,{done:true});assert.deepEqual(results.manual,{unsupported:true,activated:false,expanded:false});
 assert.equal(results.manualClicks,0);assert.equal(results.cue.label,'Manual group');
});
check('actual stale targets and covered background disclosures never become manual fallback or dispatch',()=>{
 for(const value of results.stale)assert.match(value.error,/stale/);
 assert.equal(results.inertCue.error,'ambiguous_or_missing');assert.equal(results.inertFrame.error,'stale_menu');assert.equal(results.inertFrameCue.error,'ambiguous_or_missing');
 assert.equal(results.coveredTarget.error,'stale_menu');assert.deepEqual(results.coveredOverview,{done:true});assert.equal(results.coveredClicks,0);
});
check('supported navigation still expands once, and dispatched unconfirmed results are never unsupported',()=>{
 assert.equal(results.expanded.activated,true);assert.equal(results.expanded.expanded,true);assert.equal(results.safeClicks,1);
 assert.equal(results.uncertain.activated,true);assert.equal(results.uncertain.expanded,false);assert.equal(results.uncertain.unsupported,undefined);assert.equal(results.uncertainClicks,1);
});
