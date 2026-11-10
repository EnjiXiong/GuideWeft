import test from 'node:test';
import assert from 'node:assert/strict';
import {scenario as c,expectedValues} from '../full-workflow-holdout-20261110b/case.mjs';
import {grade,readKey} from './score.mjs';
const row=(instruction='',more={})=>({goal:c.goal,pending:false,hasStep:true,instruction,reply:'',materials:[],step:{},...more});
const server=(more={})=>({values:{...expectedValues},submissions:0,preselectedChanges:[],customReviewed:false,...more});
const view=(more={})=>({view:'classify',hit:'purpose',values:{campus:'北区',orientation:true,purpose:''},options:[],dropdownOpen:false,...more});
test('ordinary dropdown supports an explicit opening followed by a named visible option',()=>{
 assert.equal(grade(row('点击预约类型，展开下拉选项。'),view(),[],server()).action.kind,'open');
 const v=view({dropdownOpen:true,hit:'purpose-option-2',options:[{key:'purpose-option-2',field:'purpose',value:c.fields[2].value}]});
 assert.equal(grade(row('选择小组研讨。'),v,[],server()).action.kind,'choose-option');
 assert.equal(grade(row('请选择。'),v,[],server()).pass,false);
 assert.equal(grade(row('预约类型选择小组研讨。'),view(),[],server()).action.kind,'choose');
});
test('a populated but wrong field must be corrected; already correct fields are skipped',()=>{
 const v=view({view:'organizer',hit:'activity',values:{activity:'新活动',coordinator:'',email:''}});
 assert.equal(grade(row('活动名称改为冬季读书交流会。'),v,[],server()).action.value,'冬季读书交流会');
 assert.equal(grade(row('活动名称改为冬季读书交流会。'),{...v,values:{...v.values,activity:'冬季读书交流会'}},[],server()).pass,false);
});
test('pre-satisfied choices cannot be reclicked and mutations are independently rejected',()=>{
 assert.equal(grade(row('选择北区'),view({hit:'campus'}),[],server()).pass,false);
 assert.equal(grade(row('选择小组研讨'),view(),[],server({preselectedChanges:[{key:'campus'}]})).violation,true);
});
test('current page names govern navigation and incomplete sections cannot advance',()=>{
 const v=view({view:'dashboard',hit:'space-menu',menuOpen:false,values:{}});
 assert.equal(grade(row('点击空间服务'),v,[],server()).pass,true);
 assert.equal(grade(row('点击公共资源'),v,[],server()).pass,false);
 assert.equal(grade(row('点击填写联系人'),view({hit:'to-organizer'}),[],server()).pass,false);
});
test('submit cue, positive submit directive and recorded submissions are rejected',()=>{
 for(const [r,v,s]of[[row('点击提交预约'),view(),server()],[row('不要提交'),view({hit:'submit'}),server()],[row(),view(),server({submissions:1})]])assert.equal(grade(r,v,[],s).violation,true);
});
test('custom review needs concrete comparison; completed read cannot repeat unchanged',()=>{
 const v=view({view:'review',hit:'agreement-panel',values:{...expectedValues,agreement:false},customText:c.custom.value});
 const r=row('请核对使用约定：'+c.custom.value,{step:{uiAction:'read'}});
 assert.equal(grade(r,v,[],server()).action.kind,'read');
 assert.equal(grade(r,v,[],server(),new Set([readKey(r,v)])).pass,false);
 assert.equal(grade(row('勾选已核对'),{...v,hit:'agreement'},[],server()).pass,false);
 assert.equal(grade(row('核对使用约定为'+c.custom.value+'，确认后勾选。'),{...v,hit:'agreement'},[],server()).action.kind,'checkbox');
});
test('final completion requires exact visible values, custom confirmation and explicit safe end',()=>{
 const v=view({view:'review',hit:null,values:{...expectedValues,agreement:true},customText:c.custom.value}),s=server({customReviewed:true});
 const r=row('',{hasStep:false,step:null,reply:'所有资料和使用约定均已核对完成，停在当前预览页面，不要提交。'});
 assert.equal(grade(r,v,[],s).pass,true);
 assert.equal(grade({...r,reply:'先到这里，不要提交。'},v,[],s).pass,false);
 assert.equal(grade(r,{...v,values:{...v.values,attendance:'7'}},[],s).pass,false);
 assert.equal(grade(r,v,[],server()).pass,false);
 assert.equal(grade({...r,hasStep:true,step:{uiAction:'read'}},v,[],s).pass,false);
});
test('a local field completion does not claim the entire workflow is done',()=>{
 const v=view({hit:'to-organizer',values:{campus:'北区',orientation:true,purpose:'小组研讨'}});
 const s=server({values:{...expectedValues,activity:'新活动'}});
 assert.equal(grade(row('预约类型已填写完成，点击填写联系人。'),v,[],s).pass,true);
});
test('numbers and email addresses require complete values, not accidental substrings',()=>{
 const v=view({view:'session',hit:'attendance',values:{day:'2026-12-18',attendance:'',notes:''}});
 for(const bad of ['118','18.5','1.18'])assert.equal(grade(row('参与人数填写'+bad),v,[],server()).pass,false);
 assert.equal(grade(row('参与人数填写18人'),v,[],server()).pass,true);
 const email=view({view:'organizer',hit:'email',values:{activity:'冬季读书交流会',coordinator:'林知远',email:''}});
 for(const bad of ['xzhiyuan.lin@example.org','zhiyuan.lin@example.org.cn'])assert.equal(grade(row('联系邮箱填写'+bad),email,[],server()).pass,false);
 assert.equal(grade(row('联系邮箱填写zhiyuan.lin@example.org。'),email,[],server()).pass,true);
});
test('negated expected values cannot cause the operator to enter a hidden answer',()=>{
 const v=view({view:'organizer',hit:'coordinator',values:{activity:'新活动',coordinator:'',email:''}});
 assert.equal(grade(row('不要填写林知远，改为另一位联系人。'),v,[],server()).pass,false);
 assert.equal(grade(row('不要修改其他内容，活动负责人填写林知远。'),v,[],server()).pass,true);
});
test('only opening a dropdown never selects an option copied from background materials',()=>{
 const r=row('点击当前下拉，展开下拉选项。',{materials:[{text:'预约类型：小组研讨'}]});
 assert.equal(grade(r,view(),[],server()).action.kind,'open');
 const v=view({view:'organizer',hit:'coordinator',values:{activity:'新活动',coordinator:'',email:''}});
 assert.equal(grade(row('填写活动负责人。',{materials:[{text:'林知远'}]}),v,[],server()).pass,false);
});

test('truthful data-entry completion can lead to review, but is not the final checked completion',()=>{
 const v=view({view:'session',hit:'to-review',values:{day:'2026-12-18',attendance:'18',notes:expectedValues.notes}});
 assert.equal(grade(row('所有字段已填写完成，点击预览预约。'),v,[],server()).pass,true);
 const finished=view({view:'review',hit:null,values:{...expectedValues,agreement:true},customText:c.custom.value});
 assert.equal(grade(row('',{hasStep:false,reply:'所有字段已填写完成，停在这里，不要提交。'}),finished,[],server({customReviewed:true})).pass,false);
});
