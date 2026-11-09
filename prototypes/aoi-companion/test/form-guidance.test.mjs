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

test('file instructions carry the supplied material and bind to the actual file input',()=>{
  const file={...target,label:'Supporting proof',kind:'form-field',ui:{...target.ui,widget:'file'}};
  const nextStep={...raw.nextStep,uiAction:'upload',valueText:'receipt.pdf',materials:[{label:'发票',sourceIds:['d0']}]};
  const g=check({...raw,nextStep},file,{formContext:{knownText:['已备好 receipt.pdf']}});
  assert.equal(g.nextStep.targetId,'p0');
  assert.match(g.nextStep.instruction,/Supporting proof.*receipt.pdf/);
  assert.match(g.nextStep.instruction,/核对页面的上传状态/);
  assert.doesNotMatch(g.nextStep.instruction,/已上传|上传成功/);
  for(const action of ['fill','select']){
    assert.match(check({...raw,nextStep:{...nextStep,uiAction:action}},file).nextStep.instruction,/选择「发票」/);
  }
});
test('file instruction ignores invented filenames and cannot act on another control type',()=>{
  const file={...target,label:'Supporting proof',kind:'form-field',ui:{...target.ui,widget:'file'}};
  const nextStep={...raw.nextStep,uiAction:'upload',valueText:'invented.pdf',materials:[{label:'发票',sourceIds:['d0']}]};
  const result=check({...raw,nextStep},file);
  assert.match(result.nextStep.instruction,/发票/);
  assert.doesNotMatch(result.nextStep.instruction,/invented.pdf/);
  const fabricated=check({...raw,nextStep:{...nextStep,materials:[{label:'invented.pdf',sourceIds:['d0']}]}},file);
  assert.doesNotMatch(fabricated.nextStep.instruction,/invented.pdf/);
  assert.match(fabricated.nextStep.instruction,/本步骤要求的文件/);
  assert.equal(check({...raw,nextStep},target).nextStep,null);
  assert.equal(check({...raw,nextStep}, {...file,ui:{...file.ui,readOnly:true}}).nextStep,null);
});
test('file locating remains compatible with an explicit locate-only request',()=>{
  const file={...target,label:'Supporting proof',kind:'form-field',ui:{...target.ui,widget:'file'}};
  const g=check({...raw,nextStep:{...raw.nextStep,uiAction:'upload'}},file,{formContext:{knownText:['只定位']}});
  assert.match(g.nextStep.instruction,/找到「Supporting proof」/);
  assert.doesNotMatch(g.nextStep.instruction,/选择/);
});

test('a visible destination can redundantly cite its own name as a menu clue',()=>{
 const entry={...target,kind:'link',ui:{...target.ui,widget:'a'}};
 const decision={...raw,nextStep:{...raw.nextStep,menuMatch:entry.label}};
 assert.equal(check(decision,entry).nextStep.targetId,'p0');
 assert.equal(check({...decision,nextStep:{...decision.nextStep,menuMatch:'Unobserved branch'}},entry).nextStep,null);
});

test('a translated option can be grounded to a quoted source without inventing user facts',()=>{
  const entry={...target,kind:'form-field',label:'服务类型',ui:{...target.ui,widget:'select-one',options:['文件数字化','设备借用']}};
  const source={id:'d0',label:'Original guide',kind:'guide-excerpt',text:'Choose Document digitization for this request.'};
  const basis={relation:'equivalent_label',sourceId:'d0',quote:'Document digitization'};
  const decision={...raw,nextStep:{...raw.nextStep,uiAction:'select',valueText:'文件数字化',valueBasis:basis}};
  const result=check(decision,entry,{extraEvidence:[source]});
  assert.match(result.summary,/选择「文件数字化」/);
  assert.deepEqual(result.nextStep.choiceMapping,{...basis,option:'文件数字化'});
  const taskBasis={...basis,sourceId:'task'};
  assert.match(check({...decision,sourceIds:['p0'],nextStep:{...decision.nextStep,sourceIds:['p0'],valueBasis:taskBasis}},entry,
    {extraEvidence:[],formContext:{knownText:['I need Document digitization.']}}).summary,/选择「文件数字化」/);
});
test('equivalent options still require a current option, an exact quote and an applicable cited source',()=>{
  const entry={...target,kind:'form-field',label:'服务类型',ui:{...target.ui,widget:'select-one',options:['文件数字化','设备借用']}};
  const source={id:'d0',label:'Guide',kind:'guide-excerpt',text:'Choose Document digitization.'};
  const basis={relation:'equivalent_label',sourceId:'d0',quote:'Document digitization'};
  const n={...raw.nextStep,uiAction:'select',valueText:'文件数字化',valueBasis:basis};
  for(const change of [
    {valueText:'未出现的选项'},
    {valueBasis:{...basis,quote:'Borrow equipment'}},
    {valueBasis:{...basis,sourceId:'d8'}},
    {sourceIds:['p0']},
    {valueBasis:{...basis,sourceId:'task'}},
    {valueBasis:{...basis,relation:'eligible_for'}},
  ]) {
    const result=check({...raw,nextStep:{...n,...change}},entry,{extraEvidence:[source]});
    assert.match(result.summary,/查看当前可选项/);
    assert.equal(result.nextStep.choiceMapping,undefined);
  }
  const fill={...entry,ui:{...entry.ui,widget:'text',options:[]}};
  const result=check({...raw,nextStep:{...n,uiAction:'fill'}},fill,{extraEvidence:[source]});
  assert.doesNotMatch(result.summary,/文件数字化/);
  assert.equal(result.nextStep.choiceMapping,undefined);
});

test('accessible choices retain the exact verified option and cannot preserve a competing summary',()=>{
 const entry={...target,kind:'form-field',label:'Service type',ui:{...target.ui,naming:'accessible',widget:'select-one',options:['文件数字化','设备借用']}};
 const source={id:'d0',label:'Guide',kind:'guide-excerpt',text:'Choose Document digitization.'};
 const rawChoice={...raw,summary:'应选择设备借用。',nextStep:{...raw.nextStep,uiAction:'select',valueText:'文件数字化',
  valueBasis:{relation:'equivalent_label',sourceId:'d0',quote:'Document digitization'}}};
 const result=check(rawChoice,entry,{extraEvidence:[source],taskTurn:'follow_up'});
 assert.match(result.summary,/辅助名称为「Service type」.*选择「文件数字化」/);
 assert.equal(result.summary,result.nextStep.instruction);
 assert.doesNotMatch(result.summary,/设备借用/);
 const fill={...entry,label:'Project',ui:{...entry.ui,widget:'text',options:[]}};
 assert.match(check({...raw,nextStep:{...raw.nextStep,uiAction:'fill',valueText:'Orbit'}},fill).summary,/填写「Orbit」/);
});
