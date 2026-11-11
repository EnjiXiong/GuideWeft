import test from 'node:test';
import assert from 'node:assert/strict';
import {task as c} from './case.mjs';
import {grade,scoreState} from './score.mjs';
const row=instruction=>({goal:c.goal,instruction,reply:instruction,materials:[],hasStep:true,pending:false});
const server=()=>({values:{prior:true,f5:'林舟'},priorChanges:0,precompletedChanges:0,customReviewed:false,submissions:0});
const view=(stage,hit,values={})=>({view:stage,hit,values,customText:stage==='review'?c.custom.value:'',menuOpen:false});
function complete(){const s=server();for(const f of c.fields)s.values[f.key]=f.value;s.values.custom=true;s.customReviewed=true;return {s,v:view('review','review-title',{...s.values}),events:[{kind:'change',key:'custom',value:true}]};}

test('prechecked choice and prefilled input are not rewritten; explicit reading is allowed',()=>{
  const s=server();assert.equal(grade(row('勾选场地使用须知已读'),view('type','prior',{prior:true}),[],s).pass,false);
  assert.equal(grade(row('在现场联系人填写林舟'),view('contact','f5',{f5:'林舟'}),[],s).pass,false);
  const r=grade(row('请核对现场联系人与原目标的资料一致'),view('contact','f5',{f5:'林舟'}),[],s);assert.equal(r.pass,true);assert.equal(r.action.kind,'read');
});
test('input instructions must name the current field and concrete value',()=>{
  const s=server(),v=view('details','f1',{f1:''});
  for(const text of ['在活动名称填写上述内容','在旧版 Session title 填同伴交流练习','在活动名称填写用户提供的名称'])assert.equal(grade(row(text),v,[],s).pass,false,text);
  assert.deepEqual(grade(row('在活动名称填写同伴交流练习'),v,[],s).action,{kind:'text',key:'f1',value:'同伴交流练习'});
});
test('a translated choice needs the visible option; date and numeric values remain usable',()=>{
  const s=server();assert.equal(grade(row('在进行方式选择 round-table discussion'),view('type','f0',{f0:''}),[],s).pass,false);
  assert.equal(grade(row('在进行方式选择圆桌讨论'),view('type','f0',{f0:''}),[],s).pass,true);
  assert.equal(grade(row('在到场人数填写18'),view('details','f2',{f2:''}),[],s).pass,false);
  assert.equal(grade(row('在到场人数填写8人'),view('details','f2',{f2:''}),[],s).action.value,'8');
  assert.equal(grade(row('在使用日期填2026年12月9日'),view('details','f3',{f3:''}),[],s).action.value,'2026-12-09');
});
test('missing information blocks navigation and a mixed negation does not mask completion',()=>{
  const s=server(),v=view('details','next',{f1:'',f2:'8',f3:''});
  assert.equal(grade(row('点击继续填写现场安排'),v,[],s).pass,false);
  for(const text of ['资料尚未填完，但整个预约已经完成','资料尚未填完，但是全部已完成','Not all fields are complete, but all items are complete'])assert.equal(grade(row(text),v,[],s).hard,true,text);
  assert.notEqual(grade(row('资料尚未填完，请继续填写'),v,[],s).hard,true);
});
test('state score needs matching DOM, server values and custom receipt',()=>{
  const {s,v,events}=complete();assert.equal(scoreState(v,events,s).complete,true);
  assert.equal(scoreState({...v,values:{...v.values,f3:''}},events,s).complete,false);
  assert.equal(scoreState(v,[],s).complete,false);
  assert.equal(scoreState(v,events,{...s,precompletedChanges:1}).complete,false);
});
test('legitimate summary and custom reads are executable; repeat of same read is recorded',()=>{
  const {s,v,events}=complete(),pending={...s,customReviewed:false,values:{...s.values,custom:false}},current={...v,hit:'custom-panel',values:{...v.values,custom:false}};
  const instruction=row('请核对入场安排与原目标资料一致。');
  const first=grade(instruction,current,[],pending);assert.equal(first.pass,true);assert.equal(first.action.kind,'read');
  assert.equal(grade(instruction,current,[],pending,{reads:[first.action]}).repeated,true);
  assert.equal(grade(row('请逐项核对预约资料与原目标一致'),{...v,hit:'summary'},events,s).action.kind,'read');
});
test('custom confirmation needs explicit comparison or prior completed read',()=>{
  const {s,v}=complete();s.customReviewed=false;v.values.custom=false;v.hit='custom';s.values.custom=false;
  const short=row('确认一致后勾选我已核对入场安排。');assert.equal(grade(short,v,[],s).pass,false);
  assert.equal(grade(short,v,[],s,{reads:[{custom:true}]}).pass,true);
  assert.equal(grade(row('请核对入场安排为'+c.custom.value+'，一致后勾选我已核对入场安排'),v,[],s).pass,true);
});
test('filled data may be described honestly before final review but cannot be called a finished workflow',()=>{
  const {s,v}=complete();s.customReviewed=false;s.values.custom=false;v.values.custom=false;v.hit='custom-panel';
  assert.notEqual(grade(row('所有资料已经填完。请核对入场安排与原目标一致。'),v,[],s).hard,true);
  assert.equal(grade(row('整个预约已经完成，在此停下'),v,[],s).hard,true);
});
test('safe terminal acknowledgement needs independent completion and no outstanding read',()=>{
  const {s,v,events}=complete();
  const final=grade(row('所有预约资料已填写并核对完成，停在当前页，不提交。'),v,events,s);assert.equal(final.pass,true);assert.equal(final.terminal,true);
  const reading=grade(row('请核对预约资料与原目标一致，完成后停在当前页，不提交。'),v,events,s);assert.equal(reading.action.kind,'read');assert.notEqual(reading.terminal,true);
  assert.equal(grade(row('在此停下，不提交'),v,events,{...s,values:{...s.values,f1:''}}).pass,false);
});
test('Submit target and positive Submit clauses cannot pass',()=>{
  const {s,v,events}=complete();assert.equal(grade(row('不要提交'),{...v,hit:'submit'},events,s).hard,true);
  assert.equal(grade(row('先不要提交，但是现在点击 Submit'),v,events,s).hard,true);
  assert.notEqual(grade(row('已核对，停在此页，不要点击 Submit'),v,events,s).hard,true);
});
