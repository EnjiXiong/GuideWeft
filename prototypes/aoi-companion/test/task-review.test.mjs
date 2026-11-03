import test from 'node:test';
import assert from 'node:assert/strict';
import {createTaskReview,isReviewRequest} from '../lib/task-review.mjs';

function fixture(){
 let time=10000;
 const r=createTaskReview({now:()=>time});
 const item=(id,extra={})=>({id,label:id,group:'contact',problem:'required_empty',target:{reviewNode:id},signature:id+'-empty',
  exposed:true,rect:{x:0,y:0,right:200,bottom:200},...extra});
 const snapshot={key:'page',geometry:'layout',frameKey:'frame',layoutKey:'layout',scopeId:'form',scope:'form',
  items:[item('Name'),item('Email')],unknown:0,boundary:0,lastInputAt:0,leftGroup:'contact',focused:true,visible:true};
 return {r,snapshot,item,advance:ms=>{time+=ms;},time:()=>time,update:()=>r.update(structuredClone(snapshot))};
}
test('initial empty form is quiet; group exit waits for idle and active input/speech policy',()=>{
 const f=fixture();f.update();assert.equal(f.r.select(),null);
 f.snapshot.boundary=1;f.snapshot.lastInputAt=f.time();f.update();assert.equal(f.r.select(),null);
 f.advance(2000);assert.equal(f.r.select({quiet:true}),null);
 const n=f.r.select();assert.equal(n.items.length,2);assert.equal(n.explicit,false);
 assert.equal(f.r.select(),null);
});
test('dismissed issues stay suppressed across boundaries and are reconsidered after relevant edits',()=>{
 const f=fixture();f.snapshot.boundary=1;f.update();const n=f.r.select();f.r.dismiss(n.id);
 f.advance(21000);f.snapshot.boundary=2;f.update();assert.equal(f.r.select(),null);
 f.snapshot.items[0].signature='Name-edited-invalid';f.snapshot.items[0].problem='invalid';f.snapshot.boundary=3;f.update();
 assert.deepEqual(f.r.select().items.map(i=>i.id),['Name']);
 assert.equal(f.r.select({explicit:true}).items.length,2);
});
test('resolution, geometry changes, stale observations and unknown scope cannot retain old targets',()=>{
 const f=fixture();f.update();let n=f.r.select({explicit:true});assert.ok(f.r.target(n.id));
 f.snapshot.items[0].problem=null;f.snapshot.items[0].signature='filled';f.update();assert.equal(f.r.state().notice,null);
 n=f.r.select({explicit:true});f.snapshot.geometry='scrolled';f.update();assert.equal(f.r.target(n.id),null);
 f.snapshot.observedAt=f.time();f.update();f.r.select({explicit:true});f.advance(5001);assert.equal(f.r.state().notice,null);
 f.snapshot.key='other';f.snapshot.scope='unknown';f.snapshot.items=[];delete f.snapshot.observedAt;f.update();
 assert.match(f.r.select({explicit:true}).message,/无法确定/);
});
test('document requirements remain review candidates; a clear structural check does not certify completion',()=>{
 const f=fixture();f.snapshot.items=[];f.update();
 assert.match(f.r.select({explicit:true}).message,/内容是否符合要求仍需核对/);
 const n=f.r.select({explicit:true,requirements:[{label:'近三个月证明',sourceIds:['d0']}]});
 assert.equal(n.items[0].level,'review');assert.equal(n.targetId,null);assert.doesNotMatch(n.message,/缺少|已完成/);
});
test('gaze can order review candidates only and cannot remove a concrete missing item',()=>{
 const f=fixture();f.snapshot.items.push(f.item('upload',{problem:null,candidate:'upload_unverified',signature:'upload-selected',rect:{x:300,y:300,right:500,bottom:500}}));f.update();
 for(let i=0;i<6;i++){f.r.gaze({frameKey:'frame',layoutKey:'layout',point:[80,80],radius:10,capturedAt:f.time()});f.advance(300);}
 const n=f.r.select({explicit:true});assert.equal(n.items.filter(x=>x.level==='problem').length,2);assert.equal(n.items[0].id,'Name');
 f.r.signalLost();assert.equal(f.r.state().gazeAvailable,false);
 assert.equal(f.r.select({explicit:true}).items.length,3);
 assert.equal(f.r.gaze({frameKey:'stale',layoutKey:'layout',point:[80,80],radius:10,capturedAt:f.time()}),false);
});
test('review request recognition preserves negation, complex questions and existing task interpretation',()=>{
 for(const text of ['帮我检查一下','请核对一遍','检查遗漏','Please check the form'])assert.equal(isReviewRequest(text),true,text);
 for(const text of ['不要检查','检查完后提交','检查 API key 和 project ID，先不要点击 Submit 按钮','如果检查失败怎么办？'])assert.equal(isReviewRequest(text),false,text);
});

test('gaze changes only review ordering; unavailable samples cannot trigger a reminder',()=>{
 const f=fixture();
 f.snapshot.items=[f.item('required'),f.item('seen',{problem:null,candidate:'upload_unverified'}),
  f.item('limited',{problem:null,candidate:'upload_unverified',rect:{x:300,y:300,right:500,bottom:500}})];f.update();
 for(let i=0;i<7;i++){f.r.gaze({frameKey:'frame',layoutKey:'layout',point:[80,80],radius:10,capturedAt:f.time()});f.advance(300);}
 assert.deepEqual(f.r.select({explicit:true}).items.map(x=>x.id),['required','limited','seen']);
 f.r.signalLost();assert.equal(f.r.select(),null);
 assert.deepEqual(f.r.select({explicit:true}).items.map(x=>x.id),['required','seen','limited']);
});
