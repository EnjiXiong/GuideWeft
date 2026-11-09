import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {observeReviewDom,bindReviewItems,makeReviewObservation} from './review-observer.mjs';
import {createReviewActor} from './review-actor.mjs';
if(!process.env.SAGE_HARNESS_ROOT)throw Error('Use the existing Harness dependency root for this no-network DOM test.');
const {JSDOM}=createRequire(resolve(process.env.SAGE_HARNESS_ROOT,'package.json'))('jsdom');
function setup() {
 const dom=new JSDOM('<iframe></iframe><div data-sage-task-cue><div></div></div>',{url:'http://127.0.0.1/synthetic'});
 const frame=dom.window.document.querySelector('iframe'),doc=frame.contentDocument;
 doc.open();doc.write('<main data-view="review"><h2 data-eval="title">Review</h2><section data-eval="summary"><p>Subject:<output data-out="subject" data-eval="out-subject">Amber</output></p><p>Seats:<output data-out="seats" data-eval="out-seats">3</output></p></section><section data-eval="rules" role="group"><h3>Entry rules</h3><p>Collect the pass at reception.</p><div class="field"><label><input type="checkbox" data-eval="confirm">Confirmed</label></div></section></main>');doc.close();
 for(const win of [dom.window,frame.contentWindow]){
  win.Element.prototype.getClientRects=function(){return this.closest('[hidden]')?[]:[{x:0,y:0,width:100,height:30}];};
  win.Element.prototype.getBoundingClientRect=function(){return {x:0,y:0,left:0,top:0,width:100,height:30};};
  Object.defineProperty(win.HTMLElement.prototype,'innerText',{configurable:true,get(){
   function visibleText(node){if(node.nodeType===3)return node.nodeValue;if(node.nodeType!==1||node.hidden||node.style.display==='none')return '';return [...node.childNodes].map(visibleText).join('');}
   return visibleText(this);
  }});
 }
 let target=doc.querySelector('[data-eval="title"]');
 dom.window.document.elementFromPoint=()=>frame;doc.elementFromPoint=()=>target;
 const prior=globalThis.document;globalThis.document=dom.window.document;
 const view=()=>({ready:true,view:'review',shellUrl:'/synthetic',frameUrl:'/synthetic/review',hit:target.dataset.eval,
   values:{subject:doc.querySelector('[data-out="subject"]').textContent,seats:doc.querySelector('[data-out="seats"]').textContent,confirm:doc.querySelector('input').checked},customText:'Collect the pass at reception.',menuOpen:false});
 return {doc,view,cue:key=>{target=doc.querySelector('[data-eval="'+key+'"]');},observe:()=>observeReviewDom({nativeView:view()}),
   close:()=>{globalThis.document=prior;dom.window.close();}};
}
test('heading aggregate and output target bind to the same actual field object',()=>{
 const t=setup();try{
  const parent=t.observe(),a=bindReviewItems(parent,[{quote:'Subject:Amber'}]);
  assert.deepEqual(a.items,[{objectKey:'out:subject',quote:'Subject:Amber'}]);
  t.cue('out-subject');const child=t.observe(),b=bindReviewItems(child,[{quote:'Subject:Amber'}]);
  assert.deepEqual(b.items,a.items);assert.equal(child.snapshot.nativeStateKey,parent.snapshot.nativeStateKey);
  assert.equal(bindReviewItems(child,[{quote:'Seats:3'}]).ok,false);
 }finally{t.close();}
});
test('custom paragraph under two aggregate scopes has one stable region identity',()=>{
 const t=setup();try{
  const a=bindReviewItems(t.observe(),[{quote:'Collect the pass at reception.'}]);
  t.cue('rules');const b=bindReviewItems(t.observe(),[{quote:'Collect the pass at reception.'}]);
  assert.deepEqual(a.items,b.items);assert.equal(a.items[0].objectKey,'text:eval:rules');
 }finally{t.close();}
});
test('duplicate visible text is ambiguous and hidden text is not admitted',()=>{
 const t=setup();try{
  t.doc.querySelector('[data-out="seats"]').textContent='Amber';
  assert.equal(bindReviewItems(t.observe(),[{quote:'Amber'}]).reason,'ambiguous-observed-quote');
  const hidden=t.doc.createElement('p');hidden.hidden=true;hidden.textContent='Hidden secret';t.doc.querySelector('[data-eval="rules"]').append(hidden);
  assert.equal(bindReviewItems(t.observe(),[{quote:'Hidden secret'}]).reason,'unobserved-quote');
 }finally{t.close();}
});
test('native state changes only with independently observed state, not cue or instruction',()=>{
 const t=setup();try{
  const before=t.observe();t.cue('rules');assert.equal(t.observe().snapshot.nativeStateKey,before.snapshot.nativeStateKey);
  t.doc.querySelector('input').checked=true;assert.notEqual(t.observe().snapshot.nativeStateKey,before.snapshot.nativeStateKey);
 }finally{t.close();}
});
test('two batches on one heading are allowed; repeated known quote is not',()=>{
 const t=setup();try{
  const grade=()=>({pass:true,reason:'read',state:{complete:true},usability:{pass:true},action:{kind:'read'}});
  const actor=createReviewActor(grade),history={reads:[]};
  const evaluate=quote=>actor.evaluate({step:{reviewItems:[{sourceId:'unused',fragmentId:'unused',quote}]}},{},{},{},history,t.observe());
  const a=evaluate('Subject:Amber');assert.equal(a.score.pass,true);assert.equal(actor.confirm(a,t.observe(),{performed:true,reported:true}).committed,true);
  const b=evaluate('Seats:3');assert.equal(b.score.pass,true);actor.confirm(b,t.observe(),{performed:true,reported:true});
  assert.equal(evaluate('Subject:Amber').score.pass,false);
 }finally{t.close();}
});
test('atomic wrapper embeds the supplied independent observer without model evidence',()=>{
 const t=setup();try{
  function native(){return {ready:true,view:'review',shellUrl:'/synthetic',frameUrl:'/synthetic/review',values:{confirm:false},customText:'',menuOpen:false};}
  const combined=makeReviewObservation(native)();assert.equal(combined.view.ready,true);assert.equal(combined.review.ready,true);
  assert.ok(combined.review.snapshot.objects.some(x=>x.objectKey==='out:subject'));
 }finally{t.close();}
});

test('inline numeric spans retain actual rendered text and invented separators are refused',()=>{
 const t=setup();try{
  const p=t.doc.querySelector('[data-eval="rules"] p');
  p.innerHTML='Amount: <span>4,</span><span>500</span> credits.';
  const observed=t.observe();
  assert.equal(observed.snapshot.objects.find(x=>x.objectKey==='text:eval:rules').observedText,'Amount: 4,500 credits.');
  assert.equal(bindReviewItems(observed,[{quote:'Amount: 4,500 credits.'}]).ok,true);
  assert.equal(bindReviewItems(observed,[{quote:'4,\n500'}]).ok,false);
 }finally{t.close();}
});
test('multiple unmarked blocks in one stable region are refused rather than merged',()=>{
 const t=setup();try{
  const p=t.doc.createElement('p');p.textContent='A different line';t.doc.querySelector('[data-eval="rules"]').append(p);
  assert.equal(t.observe().issue,'ambiguous-unmarked-text-blocks');
 }finally{t.close();}
});
