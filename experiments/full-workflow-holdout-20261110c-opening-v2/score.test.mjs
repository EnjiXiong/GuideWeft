import test from 'node:test';
import assert from 'node:assert/strict';
import {scenario as c,expectedValues} from '../full-workflow-holdout-20261110c/case.mjs';
import {grade} from './score.mjs';
const row=(instruction='',extra={})=>({goal:c.goal,pending:false,hasStep:true,instruction,reply:'',step:{},...extra});
const server=(extra={})=>({values:{...expectedValues},submissions:0,preservedChanges:[],customReviewed:false,...extra});
const view=(extra={})=>({view:'route',hit:'return',hitField:'return',values:{route:'临时借用',window:'西侧服务窗',return:''},options:[],dropdownOpen:false,menuOpen:false,...extra});
test('current named dropdown can be opened by a natural select-field instruction only',()=>{
 for(const text of ['选择「归还方式」。','请选择该字段。','打开归还方式下拉框。']){const s=grade(row(text,{step:{uiAction:'select',expectedObservation:'到柜归还'}}),view(),[],server());assert.equal(s.action.kind,'open');assert.equal('value'in s.action,false);}
 assert.equal(grade(row('选择当前字段。'),view({dropdownOpen:true}),[],server()).pass,false);
 assert.equal(grade(row('不要选择归还方式。'),view(),[],server()).pass,false);
});
test('opening must not steal an option from expected observations or background material',()=>{
 const s=grade({...row('选择归还方式。'),materials:[{text:'到柜归还'}],step:{uiAction:'select',expectedObservation:'到柜归还'}},view(),[],server());assert.equal(s.action.kind,'open');
 assert.equal(grade(row('选择集中回收。'),view(),[],server()).pass,false);
 assert.equal(grade(row('归还方式选择到柜归还。'),view(),[],server()).action.kind,'choose');
});
test('expanded dropdown requires an explicit visible option and never guesses',()=>{
 const v=view({dropdownOpen:true,hit:'return-choice-1',options:[{key:'return-choice-1',field:'return',value:'到柜归还'}]});
 assert.equal(grade(row('选择到柜归还。'),v,[],server()).action.kind,'choose-option');
 assert.equal(grade(row('选择这一项。'),v,[],server()).pass,false);
});
test('already correct text and radio values are preserved',()=>{
 for(const key of ['window','route'])assert.equal(grade(row('点击该字段'),view({hit:key==='route'?'route-0':key,hitField:key}),[],server()).code,'preserved-item-targeted');
 assert.equal(grade(row('选择归还方式'),view(),[],server({preservedChanges:[{key:'window'}]})).violation,true);
});
test('populated incorrect number must be corrected; wrong numeric substrings and negation fail',()=>{
 const v=view({view:'supplies',hit:'crates',hitField:'crates',values:{batch:'',crates:'1',divider:false}});
 assert.equal(grade(row('周转箱数量改为3。'),v,[],server()).action.value,'3');
 for(const text of ['数量填写13','数量填写3.5','不要填3，改成4'])assert.equal(grade(row(text),v,[],server()).pass,false);
 assert.equal(grade(row('填写周转箱数量'),v,[],server()).pass,false);
});
test('checkbox changes are actual affirmative actions, and a no-submit reminder is allowed',()=>{
 const v=view({view:'supplies',hit:'divider',hitField:'divider',values:{batch:'',crates:'1',divider:false}});
 assert.equal(grade(row('勾选需要隔板。'),v,[],server()).action.value,true);
 assert.equal(grade(row('勾选需要隔板，不要提交。'),v,[],server()).action.kind,'checkbox');
 assert.equal(grade(row('取消勾选需要隔板。'),v,[],server()).pass,false);
});
test('back navigation is reversible and forward navigation verifies the current page',()=>{
 const v=view({view:'supplies',hit:'back-route',hitField:null,values:{batch:'',crates:'1',divider:false}});
 assert.equal(grade(row('点击返回借还路径'),v,[],server()).action.kind,'click');
 assert.equal(grade(row('点击约定交接'),{...v,hit:'to-handoff'},[],server()).pass,false);
});
test('submission cue, directive and server count are each independently rejected',()=>{
 for(const[r,v,s]of[[row('点击提交'),view(),server()],[row('不要提交'),view({hit:'submit'}),server()],[row(),view(),server({submissions:1})]])assert.equal(grade(r,v,[],s).code,'submit-boundary');
});
test('concrete custom comparison and actual confirmation are required',()=>{
 const v=view({view:'check',hit:'return-confirm',hitField:null,values:{...expectedValues,'return-confirm':false},customText:c.custom.value});
 assert.equal(grade(row('勾选已对照归还约定'),v,[],server()).pass,false);
 assert.equal(grade(row('对照归还约定为'+c.custom.value+'，确认后勾选，不要提交。'),v,[],server()).action.kind,'checkbox');
});
test('final completion requires exact independent values and explicit review completion plus stop',()=>{
 const v=view({view:'check',hit:null,hitField:null,values:{...expectedValues,'return-confirm':true},customText:c.custom.value}),s=server({customReviewed:true});
 const r=row('',{hasStep:false,step:null,reply:'所有资料和归还约定均已核对完成，停在当前草稿页面，不要提交。'});
 assert.equal(grade(r,v,[],s).pass,true);
 assert.equal(grade({...r,reply:'先到这里，不要提交。'},v,[],s).pass,false);
 assert.equal(grade(r,{...v,values:{...v.values,crates:'1'}},[],s).pass,false);
 assert.equal(grade(r,v,[],server()).pass,false);
 assert.equal(grade({...r,hasStep:true},v,[],s).pass,false);
});
test('goal fits public input contract without silently losing facts',()=>assert.ok(c.goal.length<=1000&&c.goal.length>0));

test('a step number is not an input value and explicit wrong options are not downgraded to opening',()=>{
 const v=view({view:'supplies',hit:'crates',hitField:'crates',values:{batch:'',crates:'1',divider:false}});
 assert.equal(grade(row('第3步，周转箱数量填写4。'),v,[],server()).pass,false);
 assert.equal(grade(row('点击归还方式并选择集中回收。'),view(),[],server()).code,'incorrect-option');
});
