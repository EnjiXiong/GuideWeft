import {spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {serve} from '../state-aware-continuation-20261110/fixture.mjs';
import {cases} from '../state-aware-continuation-20261110/cases.mjs';
import {connectObserver} from '../state-aware-continuation-20261110/observer.mjs';
const candidate=process.argv[2]||'/home/enjixiong/academics/AIAA3800-sage/runtime/continuation-0210-20261109/candidate-guidance-dev-03/prototypes/aoi-companion';
const {pageObservationScript,pageEvidenceScript}=await import(candidate+'/lib/chrome-observer.mjs');
const web=await serve(),id='coverage-probe';web.register(id,'archive');const url=web.origin+'/'+id;
const profile=await mkdtemp('/home/enjixiong/academics/AIAA3800-sage/runtime/continuation-0210-20261109/coverage-profile.');
const chrome=spawn('/usr/bin/google-chrome',['--headless','--window-size=1280,1000','--disable-dev-shm-usage','--no-first-run','--no-default-browser-check','--remote-debugging-port=0','--user-data-dir='+profile,url],{stdio:'ignore'});
let observer;const pause=ms=>new Promise(r=>setTimeout(r,ms));
try{
 while(true){try{await readFile(join(profile,'DevToolsActivePort'));break;}catch{if(chrome.exitCode!==null)throw Error('Disposable Chrome failed');await pause(100);}}
 observer=await connectObserver(join(profile,'DevToolsActivePort'),web.origin);await observer.attach(url);
 while(true){try{if(await observer.evaluate(()=>!!document.querySelector('iframe')?.contentDocument?.querySelector('main')))break;}catch(error){if(!error.message.includes('Observer left its synthetic origin'))throw error;}await pause(100);}
 const values=Object.fromEntries(cases.archive.fields.map(f=>[f.key,f.value]));
 await observer.evaluate(({id,values})=>{const f=document.querySelector('iframe');f.contentWindow.sessionStorage.setItem(id,JSON.stringify({...values,prior:true,custom:false,uploaded:true}));f.src='/'+id+'/review';},{id,values});
 while(!await observer.evaluate(()=>document.querySelector('iframe')?.contentDocument?.querySelector('main')?.dataset.view==='review'))await pause(100);
 const rows=[];
 for(const custom of [false,true]){
  await observer.evaluate(value=>{document.querySelector('iframe').contentDocument.querySelector('[data-eval="custom"]').checked=value;},custom);
  const observation=await observer.evaluate(new Function('return '+pageObservationScript())());
  // Diagnostic-only variant exposes the already-collected candidates instead of
  // changing selection or the product. No model is run with these extra rows.
  const script=pageEvidenceScript().replace('return selected.map(({node,identity,...entry})=>{','return result.map(({node,identity,...entry})=>{');
  if(script===pageEvidenceScript())throw Error('Diagnostic source marker changed');
  const all=await observer.evaluate(new Function('return '+script)());
  rows.push({custom,coverage:observation.coverage,returned:observation.evidence.map(({kind,label,ui})=>({kind,label,section:ui?.section})),all:all.map(({kind,label,ui})=>({kind,label,section:ui?.section}))});
 }
 await writeFile(process.argv[3]||new URL('./coverage-probe.json',import.meta.url),JSON.stringify({purpose:'mechanical coverage diagnosis, no model/task inference; synthetic prefilled review state',source: candidate,rows},null,2)+'\n');
 console.log(JSON.stringify(rows.map(x=>({custom:x.custom,coverage:x.coverage,returned:x.returned.length,all:x.all.length,counts:x.all.reduce((m,e)=>(m[e.kind]=(m[e.kind]||0)+1,m),{})}))));
}finally{observer?.close();chrome.kill();await new Promise(r=>chrome.once('exit',r));await web.close();await rm(profile,{recursive:true,force:true});}
