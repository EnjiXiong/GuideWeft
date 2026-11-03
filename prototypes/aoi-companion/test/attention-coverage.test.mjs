import test from 'node:test';
import assert from 'node:assert/strict';
import {createAttentionCoverage} from '../lib/attention-coverage.mjs';
import {createTaskReview} from '../lib/task-review.mjs';
function fixture(){
 let clock=10000;
 const region=(id,x)=>({id,label:id,contentKey:id,rect:{x,y:0,right:x+200,bottom:200},exposed:true,visibleFraction:1});
 const item=(id,x)=>({id,label:id,signature:id,empty:false,problem:null,candidate:null,group:id,attentionRegion:region(id,x)});
 const s={key:'page-a',scopeId:'form',scope:'form',items:[item('seen',0),item('skipped',300)],frameKey:'frame',layoutKey:'layout',geometry:'layout',focused:true,visible:true,observedAt:clock};
 const a=createAttentionCoverage({now:()=>clock});a.update(s);
 const sample=(point=[80,80],step=250)=>{clock+=step;s.observedAt=clock;a.update(s);return a.sample({point,capturedAt:clock,frameKey:s.frameKey,layoutKey:s.layoutKey});};
 return {a,s,sample,now:()=>clock,advance:ms=>clock+=ms};
}
test('viewed and deliberately skipped regions separate; no data is unknown, not skipped',()=>{
 const f=fixture();assert.ok(f.a.state().regions.every(r=>r.status==='unknown'));
 for(let i=0;i<9;i++)f.sample();
 assert.deepEqual(f.a.state().regions.map(r=>r.status),['covered','limited']);
 assert.equal(f.a.state().regions.reduce((n,r)=>n+r.dwellMs,0),2000);
 for(let i=0;i<5;i++)f.sample([380,80]);
 assert.ok(f.a.state().regions.every(r=>r.status==='covered'));
});
test('ambiguous borders and broad tolerance never credit both neighbors',()=>{
 const f=fixture();f.s.items[1].attentionRegion.rect={x:210,y:0,right:410,bottom:200};
 for(let i=0;i<10;i++)f.sample([205,80]);
 assert.equal(f.a.state().regions.reduce((n,r)=>n+r.dwellMs,0),0);
});
test('loss, stale frames, long gaps and replays add no invented dwell',()=>{
 const f=fixture();f.sample();f.sample();const before=f.a.state().regions[0].dwellMs;
 f.sample([80,80],5000);assert.equal(f.a.state().regions[0].dwellMs,before);
 f.a.lost();f.sample();assert.equal(f.a.state().regions[0].dwellMs,before);
 assert.equal(f.a.sample({point:[80,80],capturedAt:f.now()-2000,frameKey:'frame',layoutKey:'layout'}),false);
 f.sample();assert.equal(f.a.state().regions[0].dwellMs,before);
});
test('scroll retains content coverage but cannot reuse a sample across layout; edits retain, replacement resets',()=>{
 const f=fixture();for(let i=0;i<9;i++)f.sample();
 f.s.geometry=f.s.layoutKey='scrolled';f.s.items[0].attentionRegion.rect.y=40;f.a.update(f.s);
 assert.equal(f.a.sample({point:[80,80],capturedAt:f.now()+1,frameKey:'frame',layoutKey:'layout'}),false);
 assert.equal(f.a.state().regions[0].status,'covered');
 f.s.items[0].signature='filled-edit';f.a.update(f.s);assert.equal(f.a.state().regions[0].status,'covered');
 f.s.items[0].attentionRegion.contentKey='new instructions';f.a.update(f.s);assert.equal(f.a.state().regions[0].status,'unknown');
});
test('different pages do not mix, returning to same document retains its aggregate',()=>{
 const f=fixture();for(let i=0;i<9;i++)f.sample();
 const a={...f.s};f.a.update({...f.s,key:'page-b'});assert.ok(f.a.state().regions.every(r=>r.status==='unknown'));
 f.a.update(a);assert.equal(f.a.state().regions[0].status,'covered');f.a.reset();assert.equal(f.a.state().regions.length,0);
});
test('partial and unexposed content remains unknown; no all-covered claim',()=>{
 const f=fixture();f.s.items[0].attentionRegion.visibleFraction=.2;f.s.items[1].attentionRegion.exposed=false;
 for(let i=0;i<9;i++)f.sample();assert.ok(f.a.state().regions.every(r=>r.status==='unknown'));
});
test('joint review: explicit optional suggestion only; required omissions survive gaze; dismiss does not complete',()=>{
 const f=fixture(),r=createTaskReview({now:f.now});
 for(let i=0;i<9;i++){f.advance(250);f.s.observedAt=f.now();r.update(f.s);r.coverage({point:[80,80],capturedAt:f.now(),frameKey:'frame',layoutKey:'layout'});}
 assert.equal(r.select(),null);
 let n=r.select({explicit:true});assert.equal(n.items.length,1);assert.equal(n.items[0].level,'review');assert.match(n.items[0].text,/可复查/);
 r.dismiss(n.id);assert.equal(r.select({explicit:true}).items.length,0);
 f.s.items[0].empty=true;f.s.items[0].problem='required_empty';f.s.items[0].signature='now-empty';r.update(f.s);
 n=r.select({explicit:true});assert.equal(n.items[0].level,'problem');assert.match(n.items[0].text,/必填/);
});

test('all-outside measurements retain limited zero-dwell records without gaze-only advice; required problems remain',()=>{
 const f=fixture(),r=createTaskReview({now:f.now});
 for(let i=0;i<9;i++){
   f.advance(250);f.s.observedAt=f.now();r.update(f.s);
   assert.equal(r.coverage({point:[800,600],capturedAt:f.now(),frameKey:'frame',layoutKey:'layout'}),true);
 }
 const before=r.state().attention;
 assert.deepEqual(before.regions.map(i=>[i.status,i.exposedMs,i.dwellMs,i.intensity]),
   [['limited',2000,0,0],['limited',2000,0,0]]);
 assert.deepEqual(r.select({explicit:true}).items,[]);
 assert.deepEqual(r.state().attention,before,'suppressing advice must not relabel or erase measurements');
 f.s.items[0].empty=true;f.s.items[0].problem='required_empty';f.s.items[0].signature='missing';r.update(f.s);
 const notice=r.select({explicit:true});
 assert.deepEqual(notice.items.map(i=>[i.id,i.level]),[['seen','problem']]);
 assert.match(notice.items[0].text,/必填/);
});

test('subthreshold on-content heat remains visible in the ledger while unsupported gaze advice is suppressed',()=>{
 const f=fixture(),r=createTaskReview({now:f.now});
 for(let i=0;i<9;i++){
   f.advance(250);f.s.observedAt=f.now();r.update(f.s);
   r.coverage({point:i<3?[80,80]:[800,600],capturedAt:f.now(),frameKey:'frame',layoutKey:'layout'});
 }
 const measured=r.state().attention;
 assert.deepEqual(measured.regions.map(i=>i.status),['limited','limited']);
 assert.equal(measured.regions[0].dwellMs,500);assert.equal(measured.regions[0].intensity,1/3);
 assert.deepEqual(r.select({explicit:true}).items,[]);
 assert.deepEqual(r.state().attention,measured);
 const guide=r.select({explicit:true,requirements:[{label:'证明材料',sourceIds:['d0']}]});
 assert.deepEqual(guide.items.map(i=>i.sources),[['d0']],'the guard is specific to gaze-only advice');
});

test('covered left and right regions still support an optional review of the skipped middle',()=>{
 const f=fixture(),r=createTaskReview({now:f.now});
 f.s.items.push({...f.s.items[0],id:'right',label:'right',signature:'right',group:'right',
   attentionRegion:{...f.s.items[0].attentionRegion,id:'right',label:'right',contentKey:'right',rect:{x:600,y:0,right:800,bottom:200}}});
 for(const point of [[80,80],[680,80]])for(let i=0;i<9;i++){
   f.advance(250);f.s.observedAt=f.now();r.update(f.s);
   r.coverage({point,capturedAt:f.now(),frameKey:'frame',layoutKey:'layout'});
 }
 assert.deepEqual(r.state().attention.regions.map(i=>i.status),['covered','limited','covered']);
 assert.equal(r.select(),null,'passive gaze does not announce review suggestions');
 const notice=r.select({explicit:true});
 assert.deepEqual(notice.items.map(i=>[i.id,i.level,i.sources]),[['skipped','review',['page','gaze-aggregate']]]);
});
