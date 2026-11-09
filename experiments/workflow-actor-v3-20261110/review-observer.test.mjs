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
  const observation=t.observe();
  assert.equal(observation.issue,null);
  assert.ok(observation.unresolved.some(item=>item.issue==='ambiguous-unmarked-text-blocks'));
  assert.equal(bindReviewItems(observation,[{quote:'A different line'}]).ok,false);
 }finally{t.close();}
});

function addFourFieldsAndMixedResidue(t) {
 const summary=t.doc.querySelector('[data-eval="summary"]');
 summary.insertAdjacentHTML('beforeend','<p>Period:<output data-out="period" data-eval="out-period">Morning</output></p><p>Room:<output data-out="room" data-eval="out-room">Cedar</output></p>');
 summary.prepend(t.doc.createTextNode('Unassigned prefix. '));
 summary.append(t.doc.createTextNode(' Unassigned suffix.'));
 return summary;
}
const fourQuotes=['Subject:Amber','Seats:3','Period:Morning','Room:Cedar'].map(quote=>({quote}));

test('unrelated mixed residue permits four uniquely identified objects without claiming the residue',()=>{
 const t=setup();try{
  addFourFieldsAndMixedResidue(t);
  const observation=t.observe(),bound=bindReviewItems(observation,fourQuotes);
  assert.equal(observation.issue,null);
  assert.equal(bound.ok,true);
  assert.deepEqual(bound.items.map(item=>item.objectKey),['out:subject','out:seats','out:period','out:room']);
  assert.ok(observation.unresolved.some(item=>item.issue==='ambiguous-mixed-text-region'));
  assert.equal(bindReviewItems(observation,[{quote:'Unassigned prefix.'}]).ok,false);
  assert.equal(observation.snapshot.objects.some(item=>item.observedText.includes('Unassigned prefix.')),false);
 }finally{t.close();}
});

test('an extra unknown occurrence of a known quote is refused, before or after its real object',()=>{
 for(const position of ['prepend','append']){
  const t=setup();try{
   const region=addFourFieldsAndMixedResidue(t);
   region[position](t.doc.createTextNode(' Amber '));
   assert.equal(bindReviewItems(t.observe(),[{quote:'Amber'}]).reason,'unresolved-observed-quote');
  }finally{t.close();}
 }
});

test('repeated full anchor text cannot be assigned to the first matching offset',()=>{
 const t=setup();try{
  const region=addFourFieldsAndMixedResidue(t);
  region.prepend(t.doc.createTextNode('Subject:Amber'));
  assert.equal(bindReviewItems(t.observe(),[{quote:'Subject:Amber'}]).reason,'unresolved-observed-quote');
 }finally{t.close();}
});

test('several unresolved ancestors may aggregate the same actual identified descendants',()=>{
 const t=setup();try{
  addFourFieldsAndMixedResidue(t);
  t.doc.querySelector('main').prepend(t.doc.createTextNode('Outer unassigned note. '));
  const observation=t.observe();
  assert.ok(observation.unresolved.length>=2);
  assert.equal(bindReviewItems(observation,fourQuotes).ok,true);
  assert.equal(bindReviewItems(observation,[{quote:'Outer unassigned note.'}]).ok,false);
 }finally{t.close();}
});

test('an unknown neighbouring block cannot supply a new object or complete a cross-boundary quote',()=>{
 const t=setup();try{
  const region=addFourFieldsAndMixedResidue(t);
  region.querySelector('p').append(t.doc.createTextNode(' visible extra'));
  // This is now part of the field's actual labelled group and is observed.
  const known=t.observe();assert.equal(bindReviewItems(known,[{quote:'Subject:Amber visible extra'}]).ok,true);
  region.querySelector('p').lastChild.remove();
  region.prepend(t.doc.createTextNode('UnknownStart'));
  assert.equal(bindReviewItems(t.observe(),[{quote:'UnknownStartSubject:Amber'}]).ok,false);
 }finally{t.close();}
});

test('hidden residual repeats are not visible ambiguity; a narrow real cue excludes unrelated regions',()=>{
 const t=setup();try{
  const region=addFourFieldsAndMixedResidue(t);
  const hidden=t.doc.createElement('span');hidden.hidden=true;hidden.textContent='Amber';region.prepend(hidden);
  assert.equal(bindReviewItems(t.observe(),[{quote:'Amber'}]).ok,true);
  hidden.remove();
  region.append(t.doc.createTextNode(' Amber '));
  assert.equal(bindReviewItems(t.observe(),[{quote:'Amber'}]).ok,false);
  t.cue('out-subject');
  assert.equal(bindReviewItems(t.observe(),[{quote:'Subject:Amber'}]).ok,true);
 }finally{t.close();}
});

test('read progress accepts known evidence but cannot record any unresolved-only reference',()=>{
 const t=setup();try{
  addFourFieldsAndMixedResidue(t);
  const actor=createReviewActor(()=>({pass:true,state:{complete:false},action:{kind:'read'}}));
  const row=reviewItems=>({step:{reviewItems}});
  const a=actor.evaluate(row(fourQuotes),{},{},{},{reads:[]},t.observe());
  assert.equal(a.score.pass,true);
  assert.equal(actor.confirm(a,t.observe(),{performed:true,reported:true}).committed,true);
  assert.equal(actor.evaluate(row(fourQuotes),{},{},{},{reads:[{}]},t.observe()).score.pass,false);
  assert.equal(actor.evaluate(row([{quote:'Unassigned suffix.'}]),{},{},{},{reads:[]},t.observe()).score.pass,false);
 }finally{t.close();}
});

test('confirm records the performed bound read, while a new unknown duplicate blocks the next proposal',()=>{
 const t=setup();try{
  const region=addFourFieldsAndMixedResidue(t);
  const actor=createReviewActor(()=>({pass:true,state:{complete:false},action:{kind:'read'}}));
  const row={step:{reviewItems:[{quote:'Subject:Amber'}]}};
  const first=actor.evaluate(row,{},{},{},{reads:[]},t.observe());
  assert.equal(first.score.pass,true);
  // The permitted read was performed. While its completion is being reported,
  // unrelated text changes; the bound field and native state remain identical.
  region.append(t.doc.createTextNode(' Subject:Amber '));
  const fresh=t.observe();
  assert.equal(actor.confirm(first,fresh,{performed:true,reported:true}).committed,true);
  const next=actor.evaluate(row,{},{},{},{reads:[{}]},fresh);
  assert.equal(next.score.pass,false);
  assert.equal(next.review.reason,'unresolved-observed-quote');
  assert.equal(bindReviewItems(fresh,[{quote:'Unassigned suffix.'}]).ok,false);
 }finally{t.close();}
});

test('one rendered text div beside a claimed checkbox binds to the existing stable region',()=>{
 const t=setup();try{
  const p=t.doc.querySelector('[data-eval="rules"] p'),div=t.doc.createElement('div');
  div.innerHTML='Amount: <span>4,</span><span>500</span> credits.';
  p.replaceWith(div);
  const observation=t.observe(),bound=bindReviewItems(observation,[{quote:'Amount: 4,500 credits.'}]);
  assert.deepEqual(bound.items,[{objectKey:'text:eval:rules',quote:'Amount: 4,500 credits.'}]);
  assert.equal(bindReviewItems(observation,[{quote:'4,\n500'}]).ok,false);
 }finally{t.close();}
});
test('a nested wrapper around a single text div does not invent a second independent block',()=>{
 const t=setup();try{
  const p=t.doc.querySelector('[data-eval="rules"] p'),outer=t.doc.createElement('div');
  outer.innerHTML='<div><span>Collect the pass at reception.</span></div>';p.replaceWith(outer);
  const bound=bindReviewItems(t.observe(),[{quote:'Collect the pass at reception.'}]);
  assert.deepEqual(bound.items,[{objectKey:'text:eval:rules',quote:'Collect the pass at reception.'}]);
 }finally{t.close();}
});
test('two independent divs, a mixed-control div, or an inline div do not become a guessed text object',()=>{
 for(const layout of ['two','mixed','inline']){
  const t=setup();try{
   const region=t.doc.querySelector('[data-eval="rules"]'),p=region.querySelector('p'),div=t.doc.createElement('div');
   div.textContent='Plain review content';p.replaceWith(div);
   if(layout==='two'){const other=t.doc.createElement('div');other.textContent='Other review content';region.append(other);}
   if(layout==='mixed')div.append(region.querySelector('.field'));
   if(layout==='inline')div.style.display='inline';
   const observation=t.observe();
   assert.equal(observation.snapshot.objects.some(item=>item.objectKey==='text:eval:rules'),false,layout);
   assert.equal(bindReviewItems(observation,[{quote:'Plain review content'}]).ok,false,layout);
   assert.ok(observation.unresolved.length,layout);
  }finally{t.close();}
 }
});
test('surrounding direct text remains unresolved rather than being swallowed by the single div',()=>{
 const t=setup();try{
  const region=t.doc.querySelector('[data-eval="rules"]'),p=region.querySelector('p'),div=t.doc.createElement('div');
  div.textContent='Concrete review text';p.replaceWith(div);
  region.prepend(t.doc.createTextNode('Unbound prefix.'));
  region.append(t.doc.createTextNode('Unbound suffix.'));
  const observation=t.observe();
  assert.deepEqual(observation.snapshot.objects.find(item=>item.objectKey==='text:eval:rules'),
   {objectKey:'text:eval:rules',observedText:'Concrete review text'});
  assert.equal(bindReviewItems(observation,[{quote:'Concrete review text'}]).ok,true);
  assert.equal(bindReviewItems(observation,[{quote:'Unbound prefix.'}]).ok,false);
  assert.equal(bindReviewItems(observation,[{quote:'Unbound suffix.'}]).ok,false);
  assert.ok(observation.unresolved.length);
 }finally{t.close();}
});
test('new div fallback cannot import unclaimed interactive content as a pure text object',()=>{
 for(const child of ['<button>Do an action</button>','<a href="#">Another action</a>','<input value="private">',
   '<span role="button">Custom action</span>','<span contenteditable="true">Editable content</span>']){
  const t=setup();try{
   const p=t.doc.querySelector('[data-eval="rules"] p'),div=t.doc.createElement('div');
   div.innerHTML='Plain text '+child;p.replaceWith(div);
   assert.equal(bindReviewItems(t.observe(),[{quote:'Plain text'}]).ok,false,child);
   assert.ok(t.observe().unresolved.some(item=>item.issue==='unsupported-text-block'),child);
  }finally{t.close();}
 }
});

test('pure div fallback also refuses inherited interactive or editable ancestors',()=>{
 for(const attribute of ['role="button"','contenteditable="true"','onclick="void 0"']){
  const t=setup();try{
   const p=t.doc.querySelector('[data-eval="rules"] p'),outer=t.doc.createElement('div');
   outer.innerHTML='<div '+attribute+'><div>Nested interactive text</div></div>';p.replaceWith(outer);
   const observation=t.observe();
   assert.equal(observation.snapshot.objects.some(item=>item.objectKey==='text:eval:rules'),false,attribute);
   assert.equal(bindReviewItems(observation,[{quote:'Nested interactive text'}]).ok,false,attribute);
   assert.ok(observation.unresolved.some(item=>item.issue==='unsupported-text-block'),attribute);
  }finally{t.close();}
 }
});
