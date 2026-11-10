import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorkflowProgress,validateWorkflow,workflowRemaining,previewRequest} from '../lib/workflow-progress.mjs';
const field=(id,label,empty=false)=>({id,label,text:label,kind:'form-field',ui:{section:'Details',widget:'text',enabled:true,fieldState:{required:true,empty,invalid:false}}});
const page=(evidence,id='page')=>({id,url:'https://example.test/request/17',evidence});
const requirement=(key,kind='field',dependsOn=[])=>({key,label:key,kind,dependsOn,sourceIds:['task']});
const plan=(requirements,currentKey,workflow)=>validateWorkflow({requirements,currentKey},{selection:{page:page([])},goal:'A B C Materials review',workflow});
const step=(key,action='fill',target='p0')=>({workflowKey:key,uiAction:action,targetId:target,materials:[],references:[]});
const report={actionStatus:'user-confirmed',observation:'present',targetCurrent:true,pageChanged:false};

test('save-return absence preserves input and more than twelve later actions do not erase it',()=>{
 const w=createWorkflowProgress();w.apply(plan([requirement('A')],'A'));
 const s=step('A'),p=page([field('p0','Purpose')]);w.bind(s,p);w.complete(s,report,{page:p},'a');
 w.observe(page([],'closed-modal'));assert.equal(w.state().nodes[0].status,'observed');
 for(let i=0;i<18;i++){const key='later'+i;w.apply(plan([requirement(key,'navigation')],key,w.state()));const s=step(key,'open');w.bind(s,page([field('p0','Menu'+i)]));w.complete(s,report,{page:p},'later');}
 assert.equal(w.state().nodes.find(n=>n.key==='A').status,'observed');assert.ok(w.state().eventCount>24);
});
test('new contradiction reopens the affected requirement and its dependent checks only',()=>{
 const w=createWorkflowProgress();w.apply(plan([requirement('A'),requirement('B','check',['A']),requirement('C')],'A'));
 const s=step('A'),p=page([field('p0','Purpose')]);w.bind(s,p);w.complete(s,report,{page:p},'a');
 w.observe(page([field('p0','Purpose',true)]));
 assert.equal(w.state().nodes.find(n=>n.key==='A').status,'pending');
 assert.equal(w.state().nodes.find(n=>n.key==='B').status,'pending');
 assert.equal(w.state().nodes.find(n=>n.key==='C').reason,undefined);
});
test('save click and selected file are not completion; concrete receipt review is attributed to user',()=>{
 const w=createWorkflowProgress();w.apply(plan([requirement('Materials','material')],'Materials'));
 const p=page([field('p0','Invoice')]),s=step('Materials','upload');w.bind(s,p);w.complete(s,report,{page:p},'a');
 assert.equal(w.state().nodes[0].status,'reported');assert.equal(w.suggest(s,p),'check_result');
 const receipt={id:'p1',label:'Receipt result',text:'invoice.pdf — upload received',kind:'heading',ui:{enabled:true,section:'Files',widget:'heading'}};
 const r={...step('Materials','read','p1'),reviewItems:[{sourceId:'p1',quote:receipt.text}]};
 const next=page([receipt]);w.bind(r,next);w.complete(r,report,{page:next},'a');
 assert.equal(w.state().nodes[0].status,'checked');assert.match(w.state().nodes[0].reason,/用户/);
});
test('A B A navigation loop stops on unchanged progress while ordinary refresh remains usable',()=>{
 const w=createWorkflowProgress();w.apply(plan([requirement('A','navigation'),requirement('B','navigation')],'A'));
 const p=page([field('p0','Attachments')]),a=step('A','open'),b=step('B','open');w.bind(a,p);w.bind(b,p);
 assert.equal(w.suggest(a,p),null);assert.equal(w.suggest(a,p),null);
 assert.equal(w.suggest(b,p),null);assert.equal(w.suggest(a,p),'repeated');
});
test('preview records unfinished items, allows later work, and can return to real progress',()=>{
 const w=createWorkflowProgress();w.apply(plan([requirement('Materials','material'),requirement('B','field',['Materials'])],'Materials'));
 w.defer('Materials');assert.equal(w.state().preview,true);
 assert.equal(workflowRemaining(w.state()).length,2);assert.equal(workflowRemaining(w.state(),{preview:true}).length,1);
 const s=step('Materials','upload'),p=page([field('p0','File')]);w.bind(s,p);w.complete(s,report,{page:p},'a');
 assert.equal(w.state().nodes[0].status,'deferred');assert.equal(w.suggest(s,p),'deferred');
 w.resume();assert.equal(w.state().preview,false);assert.equal(w.state().nodes[0].status,'pending');
 assert.equal(previewRequest('假装我们已经完成上传，继续后续'),'preview');
 assert.equal(previewRequest('不要假装我们完成了'),null);assert.equal(previewRequest('完成了'),null);
});
test('two business objects with identical form labels retain distinct identities; key reuse is rejected',()=>{
 const selection={page:page([{id:'p0',label:'Item A',text:'Item A and Item B'}])};
 const a={...requirement('A'),instance:{sourceId:'p0',quote:'Item A'}};
 const b={...requirement('B'),instance:{sourceId:'p0',quote:'Item B'}};
 const w=createWorkflowProgress();w.apply(validateWorkflow({requirements:[a,b],currentKey:'A'},{selection,goal:'two objects'}));
 assert.throws(()=>validateWorkflow({requirements:[{...a,instance:b.instance}],currentKey:'A'},{selection,goal:'two objects',workflow:w.state()}));
 assert.equal(w.state().nodes.length,2);
});
test('cycles, unsupported evidence and unknown dependencies are rejected before mutation',()=>{
 assert.throws(()=>plan([requirement('A','field',['B']),requirement('B','check',['A'])],'A'));
 assert.throws(()=>plan([requirement('A','field',['missing'])],'A'));
 assert.throws(()=>plan([{...requirement('A'),sourceIds:['invented']}],'A'));
});
test('checkpoint rollback and new task erase late progress without losing saved history',()=>{
 const w=createWorkflowProgress();w.apply(plan([requirement('A')],'A'));const checkpoint=w.checkpoint();
 w.defer('A');w.restore(checkpoint);assert.equal(w.state().preview,false);assert.equal(w.state().nodes[0].status,'pending');
 w.reset();assert.deepEqual(w.state().nodes,[]);assert.equal(w.state().eventCount,0);
});


test('current checked fields reconcile ahead-of-time work but files and content checks stay unfinished',()=>{
 const box={...field('p0','Terms'),ui:{...field('p0','Terms').ui,widget:'checkbox',fieldState:{empty:false,checked:true,invalid:false}}};
 const receipt={...field('p1','Receipt'),ui:{...field('p1','Receipt').ui,widget:'file',fieldState:{empty:false,fileSelected:true,invalid:false}}};
 const w=createWorkflowProgress();w.apply(validateWorkflow({requirements:[
  {...requirement('A','confirmation'),targetId:'p0',sourceIds:['p0']},
  {...requirement('B','material'),targetId:'p1',sourceIds:['p1']},
  {...requirement('C','check'),targetId:'p0',sourceIds:['p0']}],currentKey:'A'}, {selection:{page:page([box,receipt])},goal:'Test'}));
 assert.deepEqual(w.state().nodes.map(n=>n.status),['observed','pending','pending']);
});


test('a save/return action reports the confirmation without declaring the business result complete',()=>{
 const w=createWorkflowProgress();w.apply(plan([requirement('save','confirmation')],'save'));
 const p=page([{id:'p0',label:'Save and return',text:'Save and return',kind:'control',ui:{widget:'button',section:''}}]);
 const s=step('save','open');w.bind(s,p);w.complete(s,{...report,pageChanged:true,targetCurrent:false},{page:page([])},'changed');
 assert.equal(w.state().nodes[0].status,'reported');assert.equal(workflowRemaining(w.state()).length,1);
});


test('attachment-only checks remain deferred in preview while later fields, confirmations and mixed reviews stay actionable',()=>{
 const w=createWorkflowProgress();w.apply(plan([requirement('Materials','material'),{...requirement('check','check',['Materials']),verifies:['Materials']},requirement('date','field',['check']),requirement('sign','confirmation',['check']),{...requirement('final','check',['date','check']),verifies:['date','Materials']}],'Materials'));
 w.defer('Materials');
 assert.deepEqual(w.state().nodes.map(n=>n.status),['deferred','deferred','pending','pending','pending']);
 assert.deepEqual(workflowRemaining(w.state(),{preview:true}).map(n=>n.key),['date','sign','final']);
 w.resume();assert.ok(w.state().nodes.every(n=>n.status==='pending'));
});


test('a later check is not deferred merely because an upload was its prerequisite',()=>{
 const w=createWorkflowProgress();w.apply(plan([requirement('Materials','material'),requirement('safety','check',['Materials'])],'Materials'));w.defer('Materials');
 assert.equal(w.state().nodes.find(n=>n.key==='safety').status,'pending');
});


test('a concrete saved-result check confirms the explicitly inspected business requirement',()=>{
 const w=createWorkflowProgress();w.apply(plan([requirement('save','confirmation'),{...requirement('result','check',['save']),verifies:['save']}],'save'));
 const button={id:'p0',label:'Save',text:'Save',kind:'control',ui:{widget:'button',section:''}};
 const saving=step('save','open');w.bind(saving,page([button]));w.complete(saving,{...report,pageChanged:true},{page:page([])},'after');
 const content={id:'p1',label:'Saved details',text:'Purpose: equipment training',kind:'heading',ui:{widget:'h2',section:''}};
 const check={...step('result','read','p1'),reviewItems:[{sourceId:'p1',quote:content.text}]};const p=page([content]);w.bind(check,p);w.complete(check,report,{page:p},'after');
 assert.equal(w.state().nodes.find(n=>n.key==='save').status,'checked');assert.equal(w.state().nodes.find(n=>n.key==='save').proof.via,'result');
});

test('identical field captions from different document records have separate fallback identities',()=>{
 const w=createWorkflowProgress(),a={...step(undefined),references:[]},b={...step(undefined),references:[]};
 const p1=page([{...field('p0','Amount'),url:'https://example.test/items/1#amount'}]);
 const p2=page([{...field('p0','Amount'),url:'https://example.test/items/2#amount'}]);
 w.bind(a,p1);w.complete(a,report,{page:p1},'one');w.bind(b,p2);
 assert.notEqual(a.workflowKey,b.workflowKey);assert.equal(w.state().nodes.find(n=>n.key===a.workflowKey).status,'observed');assert.equal(w.state().nodes.find(n=>n.key===b.workflowKey).status,'in_progress');
});


test('acknowledging navigation or discovering another menu does not reset an unchanged A-B-A loop',()=>{
 const w=createWorkflowProgress();w.apply(plan([requirement('A','navigation')],'A'));
 const p=page([field('p0','Menu A'),field('p1','Menu B')]),a=step('A','open'),b=step('B','open','p1');w.bind(a,p);assert.equal(w.suggest(a,p),null);w.complete(a,report,{page:p},'one');
 w.apply(plan([requirement('B','navigation')],'B',w.state()));w.bind(b,p);assert.equal(w.suggest(b,p),null);w.complete(b,report,{page:p},'two');
 assert.equal(w.suggest(a,p,{afterReport:true}),'repeated');
});


test('a mixed preview review remains pending until its non-deferred subjects are actually checked',()=>{
 const w=createWorkflowProgress();w.apply(plan([requirement('Materials','material'),requirement('date','field'),{...requirement('final','check'),verifies:['date','Materials']}],'Materials'));w.defer('Materials');
 assert.equal(w.state().nodes.find(n=>n.key==='final').status,'pending');
 const p=page([field('p0','Date')]),s={...step('date','read'),reviewItems:[{sourceId:'p0',quote:'Date'}]};w.bind(s,p);w.complete(s,report,{page:p},'a');
 const final=w.state().nodes.find(n=>n.key==='final');assert.equal(final.status,'deferred');assert.deepEqual(final.deferredBy,['Materials']);
 w.resume();assert.equal(w.state().nodes.find(n=>n.key==='final').status,'pending');
});
