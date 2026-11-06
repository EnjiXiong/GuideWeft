import test from 'node:test';
import assert from 'node:assert/strict';
import {validateGuidance} from '../lib/guidance.mjs';

const target={id:'p0',label:'Payment records',kind:'control',text:'Payment records',
  ui:{enabled:true,ambiguous:false,naming:'visible',section:'Expenses',widget:'button',options:[]}};
const guide=[{id:'d0',label:'旧版指南',kind:'guide-excerpt',text:'在左下角点支付流水。项目名称为 Orbit。准备好发票。'}];
const raw={status:'ready',mode:'steps',summary:'点击左下角的支付流水。',sourceIds:['d0','p0'],clarification:null,missing:[],
  nextStep:{instruction:'点支付流水。',preconditions:[],expectedObservation:'看到记录',uiAction:'open',targetId:'p0',sourceIds:['d0','p0'],materials:[]}};
function check(value=raw,entry=target,extra={}){
  return validateGuidance(value,{selection:{page:{id:'page',evidence:[entry]},region:{id:'area',label:'当前页面'}},
    decision:{mode:'steps',revision:1},extraEvidence:guide,formContext:{knownText:[]},...extra});
}
test('the task card and spoken instruction name the observed label and section, regardless of guide wording',()=>{
  const g=check();
  assert.equal(g.summary,'在「Expenses」中，点击「Payment records」。');
  assert.equal(g.nextStep.instruction,g.summary);
  assert.deepEqual(g.nextStep.sourceIds,['d0','p0']);
  assert.ok(!g.summary.includes('支付流水')&&!g.summary.includes('左下'));
});
test('uncited, disabled, missing and indistinguishable controls cannot become page actions',()=>{
  const variants=[
    [{...raw,nextStep:{...raw.nextStep,sourceIds:['d0']}}],
    [{...raw,nextStep:{...raw.nextStep,targetId:null}}],
    [raw,{...target,ui:{...target.ui,enabled:false}}],
    [raw,{...target,ui:{...target.ui,ambiguous:true}}],
    [{...raw,nextStep:null}],
  ];
  for(const args of variants){const g=check(...args);assert.equal(g.status,'insufficient_evidence');assert.equal(g.nextStep,null);}
  const g=check({...raw,status:'insufficient_evidence',nextStep:null,uiGap:'unseen',guideTerm:'支付流水'});
  assert.match(g.summary,/指南中的「支付流水」/);assert.doesNotMatch(g.summary,/已删除|已移除|请寻找/);
});
test('icon-only controls are described by their highlight and accessibility name',()=>{
  const g=check(raw,{...target,ui:{...target.ui,naming:'accessible'}});
  assert.match(g.summary,/用「定位」/);assert.match(g.summary,/辅助名称为「Payment records」/);
});
test('form values and choices need supplied evidence, and choices must also exist in the current field',()=>{
  const entry={...target,kind:'form-field',label:'Project',ui:{...target.ui,widget:'select-one',options:['Orbit','Amber']}};
  const choose=valueText=>check({...raw,nextStep:{...raw.nextStep,uiAction:'select',valueText}},entry);
  assert.match(choose('Orbit').summary,/选择「Orbit」/);
  assert.match(choose('Amber').summary,/查看当前可选项/);
  assert.match(choose('支付流水').summary,/查看当前可选项/);
});
test('document requirements and explanatory turns survive independently of a page target',()=>{
  const prep=check({...raw,nextStep:{...raw.nextStep,targetId:null,uiAction:'prepare',materials:[{label:'发票',sourceIds:['d0']}]}});
  assert.equal(prep.nextStep.instruction,'先备好「发票」。');
  const answer={...raw,summary:'指南要求准备发票。',nextStep:null};
  assert.equal(check(answer,target,{taskTurn:'answer_only'}).summary,answer.summary);
  assert.equal(check(answer,target,{taskTurn:'follow_up'}).summary,answer.summary);
  assert.equal(check({...answer,status:'insufficient_evidence',summary:'现有材料没有说明审批资格。'}).summary,'现有材料没有说明审批资格。');
});

test('a supplemental rule explanation remains visible and a no-submit boundary survives targeting',()=>{
  const explain={...raw,status:'insufficient_evidence',summary:'这份指南没有说明该费用适用哪条规则。'};
  assert.equal(check(explain).summary,explain.summary);
  const submit={...target,label:'Submit'};
  const g=check(raw,submit,{formContext:{knownText:['所有提交按钮都不要点。']}});
  assert.equal(g.nextStep,null);assert.match(g.summary,/停下/);
});

test('a route can use an inspected child as evidence for the visible collapsed header',()=>{
  const header={...target,label:'Workspace B',ui:{...target.ui,expanded:false,menuItems:['Attendance receipt']}};
  const route={...raw,nextStep:{...raw.nextStep,uiAction:'locate',menuMatch:'Attendance receipt'}};
  const result=check(route,header);
  assert.equal(result.nextStep.targetId,'p0');
  assert.match(result.nextStep.instruction,/Workspace B.*Attendance receipt/);
  assert.equal(result.nextStep.pageControl.menuMatch,'Attendance receipt');
  assert.equal(check({...raw,nextStep:{...route.nextStep,menuMatch:'Unobserved child'}},header).nextStep,null);
});
test('unsupported or redundant navigation yields no actionable step',()=>{
  assert.equal(check({...raw,status:'insufficient_evidence'}).nextStep,null);
  assert.equal(check(raw,{...target,ui:{...target.ui,selected:true}}).nextStep,null);
  assert.equal(check(raw,{...target,ui:{...target.ui,expanded:true}}).nextStep,null);
});
