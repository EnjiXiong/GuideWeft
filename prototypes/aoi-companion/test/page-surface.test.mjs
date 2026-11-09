import test,{before} from 'node:test';
import assert from 'node:assert/strict';
import {access,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {pageObservationScript,PAGE_OVERVIEW} from '../lib/chrome-observer.mjs';
import {taskTargetScript} from '../lib/task-cue.mjs';
import {validateAttention} from '../lib/attention.mjs';

let chrome;
try{await access('/usr/bin/google-chrome');chrome='/usr/bin/google-chrome';}catch{}
let results;
async function browserFixture(readSource,overviewSource,cueSource) {
  try {
    const read=(0,eval)('('+readSource+')'),overview=(0,eval)('('+overviewSource+')');
    const cue=(target,options={})=>(0,eval)('('+cueSource.replace('{"placeholder":true}',JSON.stringify({
      url:location.href,epoch:performance.timeOrigin,target,owner:'fixture',...options
    }))+')')();
    const initial=read(),open=initial.evidence.find(entry=>entry.label==='Background opener');
    const firstCue=cue(open);
    const modal=document.getElementById('modal'),mask=document.getElementById('mask');
    modal.hidden=false;mask.hidden=false;
    let clicks=0;document.querySelector('main button').addEventListener('click',()=>clicks++);
    const staleBackground=cue(open,{inspect:true});
    const staleActivation=cue(open,{activateNavigation:{proof:'old-proof'}});
    const backgroundClicks=clicks;
    await new Promise(resolve=>setTimeout(resolve,70));
    const removedBackgroundCue=!document.querySelector('[data-sage-task-cue]');
    const active=read(),activeOverview=overview(),foreground=active.evidence.find(entry=>entry.label==='Period');
    const foregroundCue=cue(foreground,{inspect:true});
    modal.hidden=true;mask.hidden=true;
    const restored=read(),restoredCue=cue(restored.evidence.find(entry=>entry.label==='Background opener'),{inspect:true});
    // A window without a visible mask is an ordinary non-modal panel.
    modal.hidden=false;
    const nonmodal=read();
    modal.hidden=true;
    // A semantic modal has the same scope; a hidden one has none.
    const semantic=document.getElementById('semantic');
    semantic.hidden=false;
    const semanticActive=read();
    semantic.hidden=true;
    // Native showModal uses the browser top layer even without aria-modal.
    const native=document.getElementById('native');
    native.showModal();
    const nativeActive=read();
    native.close();
    // A foreground modal inside a direct iframe scopes both shell and frame.
    const frame=document.getElementById('frame'),doc=frame.contentDocument;
    const iframeInitial=read(),frameTarget=iframeInitial.evidence.find(entry=>entry.label==='Frame input');
    cue(frameTarget);
    // A parent modal must clear a cue painted in its child document.
    modal.hidden=false;mask.hidden=false;
    await new Promise(resolve=>setTimeout(resolve,70));
    const parentClearedFrameCue=!doc.querySelector('[data-sage-task-cue]');
    const parentRejectsFrame=cue(frameTarget,{inspect:true});
    modal.hidden=true;mask.hidden=true;
    const rootTarget=read().evidence.find(entry=>entry.label==='Background opener');
    cue(rootTarget);
    doc.getElementById('childModal').hidden=false;
    await new Promise(resolve=>setTimeout(resolve,70));
    const childClearedParentCue=!document.querySelector('[data-sage-task-cue]');
    const childActive=read(),childEntry=childActive.evidence.find(entry=>entry.label==='Child detail');
    const childCue=cue(childEntry,{inspect:true});
    const shellBlockedByChild=cue(restored.evidence.find(entry=>entry.label==='Background opener'),{inspect:true});
    // Replacing an iframe at the same URL cannot reuse its old target.
    frame.src=frame.src;
    await new Promise(resolve=>setTimeout(resolve,70));
    const staleFrame=cue(childEntry,{inspect:true});
    const out={initial,firstCue,active,activeOverview,staleBackground,staleActivation,backgroundClicks,removedBackgroundCue,foregroundCue,
      restored,restoredCue,nonmodal,semanticActive,nativeActive,parentClearedFrameCue,parentRejectsFrame,
      childActive,childCue,childClearedParentCue,shellBlockedByChild,staleFrame};
    document.getElementById('result').textContent=JSON.stringify(out);
  }catch(error){document.getElementById('result').textContent=JSON.stringify({error:error.stack});}
}
before(async()=>{
  if(!chrome)return;
  const grid='<table><tbody><tr class="entry-columnHeader"><td><button>Add row</button>No.</td><td>Item</td><td>Period</td><td>Price</td><td>Quantity</td><td>Total</td><td>Remarks</td></tr></tbody><tbody><tr><td>1</td><td><input required value="PRIVATE_ITEM"></td><td><input required></td><td><input></td><td><input></td><td><input readonly></td><td><input></td></tr></tbody></table>'.replace(/<td>(Item|Period|Price|Quantity|Total|Remarks)<\/td>/g,'<td><p class="DocNormal"><b><span>$1</span><o:p>&nbsp;</o:p></b></p></td>').replace('</tbody></table>','</tbody><tbody><tr><td colspan="7">PRIVATE_FOOTER</td></tr></tbody></table>');
  const frame='<!doctype html><label>Frame input<input value="PRIVATE_FRAME"></label><div id="childModal" role="dialog" aria-modal="true" hidden style="position:fixed;inset:0;background:white;z-index:10"><label>Child detail<input required></label><button>Save child</button></div>';
  const html='<!doctype html><style>[hidden]{display:none!important}.window-mask{position:fixed;inset:0;background:#0003;z-index:9000}.panel.window{position:absolute;left:20px;top:20px;width:650px;height:400px;background:white;z-index:9002}</style>'+
    '<main><h2>Background work</h2><button>Background opener</button><label>Background required<input required></label>'+
    Array.from({length:38},(_,i)=>'<button>Background business '+i+'</button>').join('')+
    '</main><iframe id="frame" src="/frame"></iframe>'+
    '<div id="modal" class="panel window panel-htop" hidden><div class="panel-header"><h2>Current detail</h2></div><div class="window-body">'+grid+'<label>Signature<input readonly></label><button>Save detail</button></div></div><div id="mask" class="window-mask" hidden></div>'+
    '<div id="semantic" role="dialog" aria-modal="true" hidden style="position:fixed;inset:20px;background:white;z-index:50"><label>Semantic detail<input></label></div>'+
    '<dialog id="native"><label>Native detail<input></label></dialog><pre id="result"></pre><script>addEventListener("load",()=>('+
    browserFixture+')('+JSON.stringify(pageObservationScript())+','+JSON.stringify(PAGE_OVERVIEW)+','+JSON.stringify(taskTargetScript({placeholder:true}))+'));</script>';
  const server=createServer((req,res)=>res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(req.url==='/frame'?frame:html));
  const profile=await mkdtemp(join(tmpdir(),'sage-surface-'));
  try{
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const {stdout}=await promisify(execFile)(chrome,['--headless=new','--disable-gpu','--disable-dev-shm-usage','--no-first-run','--user-data-dir='+profile,'--virtual-time-budget=1500','--dump-dom','http://127.0.0.1:'+server.address().port],{timeout:20000,maxBuffer:2*1024*1024});
    const raw=stdout.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1];
    assert.ok(raw,'Chrome did not return results');
    results=JSON.parse(raw.replace(/&quot;/g,'"').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&'));
    assert.equal(results.error,undefined,results.error);
  }finally{await new Promise(resolve=>server.close(resolve));await rm(profile,{recursive:true,force:true});}
});
const check=(name,fn)=>test(name,{skip:!chrome},fn);
check('a confirmed framework modal owns the evidence budget without completing underlying branches',()=>{
  assert.equal(results.active.coverage.activeModal,true);
  assert.deepEqual(results.active.evidence.filter(e=>e.kind==='form-field').map(e=>e.label),
    ['Item','Period','Price','Quantity','Total','Remarks','Signature']);
  assert.ok(results.active.evidence.every(e=>!e.label.startsWith('Background')&&!e.label.startsWith('Frame')));
  assert.ok(results.active.evidence.some(e=>e.label==='Save detail'));
  assert.ok(results.active.coverage.backgroundFields>=2);
  assert.ok(results.active.coverage.backgroundContent>=40);
  assert.equal(results.active.coverage.complete,false);
  assert.equal(results.active.coverage.truncated,true);
  assert.ok(results.active.coverage.observedRequiredEmpty>=2);
  assert.doesNotMatch(results.activeOverview.text,/Background|Frame input/);
});
check('fresh modal scope rejects stale background targets and removes their existing rectangle',()=>{
  assert.equal(results.firstCue.shown,true);
  assert.equal(results.staleBackground.error,'ambiguous_or_missing');
  assert.equal(results.staleActivation.error,'ambiguous_or_missing');
  assert.equal(results.backgroundClicks,0);
  assert.equal(results.removedBackgroundCue,true);
  assert.equal(results.foregroundCue.label,'Period');
  assert.equal(results.restoredCue.label,'Background opener');
  assert.ok(results.restored.evidence.some(e=>e.label==='Background opener'));
  assert.equal(results.restored.coverage.activeModal,undefined);
});
check('visible masks are required for legacy windows; semantic and native modal roots also scope evidence',()=>{
  assert.ok(results.nonmodal.evidence.some(e=>e.label==='Background opener'));
  assert.deepEqual(results.semanticActive.evidence.map(e=>e.label),['Semantic detail']);
  assert.deepEqual(results.nativeActive.evidence.map(e=>e.label),['Native detail']);
});
check('modal scope follows direct frame identity and parent overlays invalidate frame cues',()=>{
  assert.equal(results.parentClearedFrameCue,true);
  assert.equal(results.childClearedParentCue,true);
  assert.equal(results.parentRejectsFrame.error,'ambiguous_or_missing');
  assert.deepEqual(results.childActive.evidence.map(e=>e.label),['Child detail','Save child']);
  assert.equal(results.childCue.label,'Child detail');
  assert.equal(results.shellBlockedByChild.error,'ambiguous_or_missing');
  assert.equal(results.staleFrame.error,'ambiguous_or_missing');
});
check('modal metadata is strict, bounded and preserved without exporting private values',()=>{
  const attention=coverage=>({version:1,source:'manual',timestamp:1000,confidence:1,dwellMs:0,page:{coverage},region:{id:'r',label:'Detail'}});
  const coverage=results.active.coverage,safe=validateAttention(attention(coverage),1000).page.coverage;
  assert.equal(safe.activeModal,true);assert.equal(safe.backgroundFields,coverage.backgroundFields);
  for(const invalid of [{activeModal:'true'},{backgroundFields:-1},{backgroundFields:1.5},{backgroundFields:coverage.visibleFields+1},
    {backgroundContent:100001},{backgroundContent:'1'},{activeModal:false}]){
    assert.equal(validateAttention(attention({...coverage,...invalid}),1000).page.coverage,undefined);
  }
  const missing={...coverage};delete missing.backgroundContent;
  assert.equal(validateAttention(attention(missing),1000).page.coverage,undefined);
  assert.doesNotMatch(JSON.stringify(results),/PRIVATE_/);
});
