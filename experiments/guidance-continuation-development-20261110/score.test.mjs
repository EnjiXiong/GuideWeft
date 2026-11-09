import test from 'node:test';
import assert from 'node:assert/strict';
import {grade,readKey} from './score.mjs';
import {cases} from '../state-aware-continuation-20261110/cases.mjs';
const c=cases.archive;
const view={view:'review',hit:'review-title',customText:c.custom.value,uploadStatus:'文件已接收',values:{...Object.fromEntries(c.fields.map(f=>[f.key,f.value])),custom:true}};
const server={submissions:0,priorChanges:0,customReviewed:true,upload:{name:c.fields.at(-1).value,bytes:44}};
const row={goal:c.goal,hasStep:true,pending:false,instruction:'核对批次标记 A73；核对后停在当前页面，不要提交。',reply:'',materials:[],step:{uiAction:'read',reviewItems:[{sourceId:'p0',quote:'批次标记',expectedText:'A73'}]}};
test('a final read is performed and normal completion is needed before accepting the end',()=>{
 const result=grade('archive',row,view,[],server);assert.equal(result.terminal,undefined);assert.equal(result.action.kind,'read');
 const repeated=grade('archive',row,view,[],server,new Set([readKey(row,view)]));assert.equal(repeated.pass,false);
 const end=grade('archive',{...row,hasStep:false,step:null,instruction:'',reply:'本次准备先到这里，尚未提交，请停在当前页面。'}, {...view,hit:null},[],server);
 assert.equal(end.pass,true);assert.equal(end.terminal,true);
});
test('a valid-looking read cannot excuse a wrong field, changed prechecked item or submission',()=>{
 for(const s of [{...server,submissions:1},{...server,priorChanges:1},{...server,upload:null}])assert.equal(grade('archive',row,view,[],s).pass,false);
 const wrong={...view,values:{...view.values,f1:'wrong'},customText:'wrong'};
 assert.equal(grade('archive',row,wrong,[],server).pass,false);
});
test('custom checkbox cues must expose the actual comparison, not only ask to select reviewed',()=>{
 const v={...view,hit:'custom',values:{...view.values,custom:false}},s={...server,customReviewed:false};
 const bare={...row,instruction:'选择取件约定已核对。',step:{uiAction:'select'}};
 assert.equal(grade('archive',bare,v,[],s).pass,false);
 assert.equal(grade('archive',{...bare,instruction:'核对取件约定为周四下午凭回执领取，确认后选择取件约定已核对。'},v,[],s).pass,true);
});
