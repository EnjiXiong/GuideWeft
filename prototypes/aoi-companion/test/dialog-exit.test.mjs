import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {describePageTarget} from '../lib/page-label.mjs';
import {pageObservationScript} from '../lib/chrome-observer.mjs';
import {taskTargetScript} from '../lib/task-cue.mjs';
import {validateAttention,buildInput} from '../lib/attention.mjs';

test('a structural dialog exit is observed and locatable without authorizing closure or hiding unfinished fields',async()=>{
 const script = (describeSource,readSource,cueSource)=>{
  try {
   const describe=(0,eval)('('+describeSource+')'),read=(0,eval)('('+readSource+')');
   const modal=document.getElementById('modal'),mask=document.getElementById('mask'),exit=document.getElementById('exit');
   const initial=read(),target=initial.evidence.find(e=>e.ui.widget==='dialog-close');
   let clicks=0;exit.addEventListener('click',()=>{clicks++;modal.hidden=true;mask.hidden=true;});
   const cue=extra=>(0,eval)('('+cueSource.replace('{"placeholder":true}',JSON.stringify({url:location.href,epoch:performance.timeOrigin,target,...extra}))+')')();
   const title=initial.evidence.find(e=>e.label==='Choose record');
   const located=cue({inspect:true}),deniedAutomaticClose=cue({activateNavigation:{proof:'not-navigation'}});
   const clicksBeforeUser=clicks;
   exit.classList.add('panel-tool-max');
   const conflictingIcon=describe(exit),staleCue=cue({inspect:true});
   exit.classList.remove('panel-tool-max');
   const extra=exit.cloneNode();extra.id='duplicate';exit.parentElement.append(extra);
   const duplicate=describe(exit);extra.remove();
   const fakeWindow=document.createElement('div');
   fakeWindow.className='panel window';fakeWindow.innerHTML='<div class="panel-header"><div class="panel-title">Not a dialog</div></div>';
   document.body.append(fakeWindow);const invalidTitle=describe(fakeWindow.querySelector('.panel-title'));fakeWindow.remove();
   const outside=describe(document.getElementById('outside'));
   const bodyImpostor=describe(document.getElementById('bodyImpostor'));
   exit.setAttribute('aria-label','Dismiss details');const named=describe(exit);exit.removeAttribute('aria-label');
   const renamed=cue({inspect:true});
   exit.click();
   const after=read();
   document.getElementById('result').textContent=JSON.stringify({initial,target,title,invalidTitle,located,deniedAutomaticClose,clicksBeforeUser,conflictingIcon,staleCue,duplicate,outside,bodyImpostor,named,renamed,after,clicks});
  }catch(e){document.getElementById('result').textContent=JSON.stringify({error:e.stack});}
 };
 const html='<!doctype html><style>[hidden]{display:none!important}.window-mask{position:fixed;inset:0;z-index:9000}.panel.window{position:absolute;left:20px;top:20px;width:600px;height:300px;z-index:9002;background:white}.panel-tool a{display:inline-block;width:18px;height:18px;background:#aaa}</style>'+
 '<main><label>Remaining project<input required></label><button>Next independent section</button></main><a id="outside" class="panel-tool-close"></a>'+
 '<div id="modal" class="panel window"><div class="panel-header"><div class="panel-title">Choose record</div><div class="panel-tool"><a id="exit" class="panel-tool-close"></a></div></div>'+
 '<div class="window-body"><label>Still needed<input required value=""></label><label>Existing item<input value="PRIVATE_DO_NOT_EXPORT"></label><div class="panel-tool"><a id="bodyImpostor" class="panel-tool-close"></a></div></div></div>'+
 '<div id="mask" class="window-mask"></div><pre id="result"></pre><script>('+script+')('+JSON.stringify(describePageTarget.toString())+','+JSON.stringify(pageObservationScript())+','+JSON.stringify(taskTargetScript({placeholder:true}))+');</script>';
 const server=createServer((req,res)=>res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html));
 const profile=await mkdtemp(join(tmpdir(),'sage-dialog-exit-'));
 try{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  const {stdout}=await promisify(execFile)('/usr/bin/google-chrome',['--headless=new','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--user-data-dir='+profile,'--virtual-time-budget=500','--dump-dom','http://127.0.0.1:'+server.address().port],{timeout:20000,maxBuffer:2*1024*1024});
  const raw=stdout.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1];
  assert.ok(raw);
  const r=JSON.parse(raw.replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&'));
  assert.equal(r.title?.kind,'heading');assert.equal(r.title?.ui.naming,'visible');assert.equal(r.invalidTitle,null);
  assert.equal(r.error,undefined,r.error);
  assert.equal(r.target.ui.naming,'structural');assert.equal(r.target.label,'关闭对话框图标');
  assert.equal(r.located.label,r.target.label);assert.equal(r.deniedAutomaticClose.error,'navigation_changed');assert.equal(r.clicksBeforeUser,0);
  for(const name of ['conflictingIcon','duplicate','outside','bodyImpostor'])assert.equal(r[name],null,name);
  assert.equal(r.staleCue.error,'ambiguous_or_missing');
  assert.equal(r.named.label,'Dismiss details');assert.equal(r.named.naming,'accessible');
  assert.equal(r.renamed.label,r.target.label);
  assert.equal(r.initial.coverage.activeModal,true);assert.equal(r.initial.coverage.observedRequiredEmpty,2);assert.equal(r.initial.coverage.complete,false);
  assert.equal(r.clicks,1);assert.ok(r.after.evidence.some(e=>e.label==='Remaining project'&&e.ui.fieldState.empty));
  assert.equal(r.after.coverage.activeModal,undefined);
  assert.doesNotMatch(JSON.stringify(r),/PRIVATE_DO_NOT_EXPORT/);
  const attention=validateAttention({version:1,source:'manual',timestamp:1000,confidence:1,dwellMs:0,page:{id:'p',evidence:[r.target]},region:{id:'r',label:'Dialog'}},1000);
  assert.equal(attention.page.evidence[0].ui.naming,'structural');
  const input=JSON.parse(buildInput({region:{label:'Dialog'},page:{evidence:r.initial.evidence,coverage:r.initial.coverage}},'Continue'));
  assert.equal(input.evidence.pageEvidenceScope,'active_dialog');
  assert.ok(input.availableEvidence.filter(e=>e.id!=='region').every(e=>e.observedSurface==='active_dialog'));
  assert.ok(input.availableEvidence.some(e=>e.label==='Still needed'));
  assert.ok(!input.availableEvidence.some(e=>e.label==='Remaining project'));
  const pageInput=JSON.parse(buildInput({region:{label:'Page'},page:{evidence:r.after.evidence,coverage:r.after.coverage}},'Continue'));
  assert.equal(pageInput.evidence.pageEvidenceScope,'current_page');
 }finally{await new Promise(resolve=>server.close(resolve));await rm(profile,{recursive:true,force:true});}
});
