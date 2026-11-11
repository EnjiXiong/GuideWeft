import test from 'node:test';
import assert from 'node:assert/strict';
import {createActor,nativeKey} from './actor.mjs';
import {scenario as c,expectedValues} from '../full-workflow-holdout-20261110c/case.mjs';
const v={view:'check',ready:true,hit:'return-panel',values:{...expectedValues,'return-confirm':false},customText:c.custom.value,menuOpen:false,dropdownOpen:false,options:[]};
const s={values:{...expectedValues},submissions:0,preservedChanges:[],customReviewed:false};
const obs=(extra={})=>({ready:true,issue:null,expectedHitMatches:true,scopeObjectKeys:['text:eval:return-panel'],unresolved:[],snapshot:{nativeStateKey:'native-one',objects:[{objectKey:'text:eval:return-panel',observedText:c.custom.value}]},...extra});
const row=(quote,extra={})=>({goal:c.goal,pending:false,hasStep:true,instruction:'请对照归还约定：'+c.custom.value,reply:'',step:{uiAction:'read',reviewItems:[{sourceId:'p1',quote,expectedText:c.custom.value}]},...extra});
test('new actual content at the same object is permitted, source IDs and wording alone are not',()=>{
 const actor=createActor(),r=row(c.custom.parts[0]),first=actor.evaluate(r,v,[],s,obs());assert.equal(first.score.pass,true);
 assert.equal(actor.confirm(first,obs(),{performed:true,reported:true}).committed,true);
 const changed={...r,instruction:'请再次确认：'+c.custom.value,step:{uiAction:'read',reviewItems:[{sourceId:'new-source',quote:c.custom.parts[0],expectedText:'different wording'}],stop:true}};
 assert.equal(actor.evaluate(changed,v,[],s,obs()).score.code,'repeated-reading');
 const next=actor.evaluate(row(c.custom.parts[1]),v,[],s,obs());assert.equal(next.score.pass,true);
});
test('plain explicit visible comparison can be read without relying on source-ID fields',()=>{
 const actor=createActor(),r=row(c.custom.value,{step:{uiAction:'read'}}),e=actor.evaluate(r,v,[],s,obs());assert.equal(e.score.pass,true);assert.equal(e.reading.proposalSource,'literal-current-instruction-and-visible-text');
 actor.confirm(e,obs(),{performed:true,reported:true});assert.equal(actor.evaluate({...r,instruction:'请核对：'+c.custom.value},v,[],s,obs()).score.code,'repeated-reading');
});
test('failed completion reports and changed native state do not confirm stale reading',()=>{
 const actor=createActor(),r=row(c.custom.value),e=actor.evaluate(r,v,[],s,obs());assert.equal(actor.confirm(e,obs(),{performed:true,reported:false}).committed,false);
 const again=actor.evaluate(r,v,[],s,obs());assert.equal(again.score.pass,true);
 assert.equal(actor.confirm(again,obs({snapshot:{...obs().snapshot,nativeStateKey:'changed'}}),{performed:true,reported:true}).committed,false);
});
test('unobserved or ambiguous proposed quotes cannot be accepted',()=>{
 const actor=createActor();assert.equal(actor.evaluate(row('未出现在页面的句子'),v,[],s,obs()).score.pass,false);
 const duplicate=obs({scopeObjectKeys:['a','b'],snapshot:{nativeStateKey:'one',objects:[{objectKey:'a',observedText:c.custom.value},{objectKey:'b',observedText:c.custom.value}]}});
 assert.equal(actor.evaluate(row(c.custom.value),v,[],s,duplicate).score.pass,false);
});
test('native progress includes expanded options but excludes instruction and cue identity',()=>{
 const base={...v,view:'route',hit:'return',values:{return:''},dropdownOpen:false,options:[]};
 assert.notEqual(nativeKey(base),nativeKey({...base,dropdownOpen:true,options:[{key:'return-choice-0',field:'return',value:'visible option'}]}));
 assert.equal(nativeKey(base),nativeKey({...base,hit:'other-cue',instruction:'different',sourceId:'different'}));
});
