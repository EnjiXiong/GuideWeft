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
  assert.equal(prep.nextStep.instruction,'按本次实际情况准备适用的材料：「发票」。');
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
  assert.equal(result.nextStep,null);
  assert.equal(result.replan.reason,'insufficient_step_detail');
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

test('a checked checkbox or radio is retained while explicit inspection and changes stay possible',()=>{
  const entry={...target,label:'Receipt is attached',kind:'form-field',ui:{...target.ui,widget:'checkbox',
    fieldState:{empty:false,invalid:false,checked:true,required:true}}};
  const select={...raw,nextStep:{...raw.nextStep,uiAction:'select'}};
  const result=check(select,entry);
  assert.equal(result.nextStep,null);
  assert.deepEqual(result.replan,{reason:'already_satisfied',targetIds:['p0']});
  assert.match(result.summary,/已经勾选/);
  assert.equal(check(select,{...entry,ui:{...entry.ui,widget:'radio'}}).replan.reason,'already_satisfied');
  for(const action of ['read','locate']){
    const result=check({...raw,nextStep:{...raw.nextStep,uiAction:action}},entry);
    assert.equal(result.nextStep.targetId,'p0');assert.equal(result.replan,undefined);
  }
  const change=check({...select,nextStep:{...select.nextStep,instruction:'取消勾选该项',valueText:'否'}},entry,
    {formContext:{knownText:['请取消勾选这项。']}});
  assert.equal(change.replan,undefined);
  assert.match(change.nextStep.instruction,/取消勾选/);
});

test('unchecked or invalid choices still need the requested step',()=>{
  const select={...raw,nextStep:{...raw.nextStep,uiAction:'select'}};
  for(const fieldState of [{empty:true,invalid:false,checked:false},{empty:false,invalid:true,checked:true}]){
    const entry={...target,kind:'form-field',ui:{...target.ui,widget:'checkbox',fieldState}};
    const result=check(select,entry);assert.equal(result.replan,undefined);assert.equal(result.nextStep.targetId,'p0');
  }
});

test('prefilled native text and options are compared without requiring re-entry',()=>{
  const filled={...target,label:'Project',kind:'form-field',ui:{...target.ui,widget:'text',
    fieldState:{empty:false,invalid:false}}};
  const fill={...raw,nextStep:{...raw.nextStep,uiAction:'fill',valueText:'Orbit'}};
  const result=check(fill,filled);
  assert.match(result.nextStep.instruction,/已有内容.*核对是否为「Orbit」.*相符时保留/);
  const select=check({...fill,nextStep:{...fill.nextStep,uiAction:'select'}},
    {...filled,ui:{...filled.ui,widget:'select-one',options:['Orbit','Amber']}});
  assert.match(select.nextStep.instruction,/相符时保留/);
  const file=check({...raw,nextStep:{...raw.nextStep,uiAction:'upload',materials:[{label:'发票',sourceIds:['d0']}]}},
    {...filled,label:'Supporting proof',ui:{...filled.ui,widget:'file',fieldState:{empty:false,invalid:false,fileSelected:true}}});
  assert.match(file.nextStep.instruction,/已有文件选择记录.*上传状态/);
  assert.doesNotMatch(file.nextStep.instruction,/上传成功|已上传/);
});

test('a completion claim redirects to concrete required or invalid fields',()=>{
  const empty={...target,label:'Project name',kind:'form-field',ui:{...target.ui,widget:'text',
    fieldState:{empty:true,invalid:false,required:true}}};
  const claim={...raw,summary:'所有信息已经填写完成，可以提交。',nextStep:null};
  const result=check(claim,empty);
  assert.equal(result.status,'insufficient_evidence');
  assert.deepEqual(result.replan,{reason:'unfinished_fields',targetIds:['p0']});
  assert.match(result.summary,/Project name.*仍需填写或修正/);
  assert.doesNotMatch(result.summary,/填写完成|可以提交/);
  const invalid=check(claim,{...empty,ui:{...empty.ui,fieldState:{empty:false,invalid:true,required:false}}});
  assert.equal(invalid.replan.reason,'unfinished_fields');
});

test('unknown, truncated and unobserved-required coverage cannot certify completion',()=>{
  const claim={...raw,summary:'表单已经完成。',nextStep:null};
  const filled={...target,label:'Project',kind:'form-field',ui:{...target.ui,widget:'text',
    fieldState:{empty:false,invalid:false}}};
  for(const coverage of [undefined,{complete:false,unnamedFields:2},{complete:false,truncated:true},{complete:false,unsupportedFrames:1},{complete:true,observedRequiredEmpty:1}]){
    const selection={page:{id:'page',evidence:[filled],...(coverage?{coverage}:{})},region:{id:'area',label:'当前页面'}};
    const result=check(claim,filled,{selection});
    assert.equal(result.replan.reason,'incomplete_observation');
    assert.doesNotMatch(result.summary,/已经完成/);
  }
});

test('complete visible-field coverage leads to review, while ordinary scoped explanations survive',()=>{
  const filled={...target,label:'Project',kind:'form-field',ui:{...target.ui,widget:'text',
    fieldState:{empty:false,invalid:false}}};
  const selection={page:{id:'page',evidence:[filled],coverage:{complete:true,observedRequiredEmpty:0,observedInvalid:0,unsupportedGroups:0}},region:{id:'area',label:'当前页面'}};
  const final=check({...raw,summary:'全部信息填写完毕。',nextStep:null},filled,{selection});
  assert.equal(final.nextStep,null);assert.match(final.summary,/请核对/);assert.equal(final.replan,undefined);
  for(const summary of ['当前还无法确认所有信息已填写完成。','请核对所有信息是否填写完成。','指南要求准备发票。']){
    const result=check({...raw,summary,nextStep:null},filled,{selection,taskTurn:'answer_only'});
    assert.equal(result.summary,summary);
  }
});

test('a grounded remaining-field instruction survives an inaccurate completion summary',()=>{
  const empty={...target,label:'Project',kind:'form-field',ui:{...target.ui,widget:'text',
    fieldState:{empty:true,invalid:false,required:true}}};
  const response={...raw,summary:'所有信息已完成。',nextStep:{...raw.nextStep,uiAction:'fill',valueText:'Orbit'}};
  const result=check(response,empty,{taskTurn:'follow_up'});
  assert.equal(result.nextStep.targetId,'p0');
  assert.match(result.summary,/填写「Orbit」/);
  assert.equal(result.replan,undefined);
  assert.doesNotMatch(result.summary,/已完成/);
});

test('bare completion and material-completeness statements also retain unknown coverage',()=>{
  for(const summary of ['完成了。','填完了。','Done.','材料已齐全。','信息填写完成。']){
    const result=check({...raw,summary,nextStep:null});
    assert.equal(result.replan?.reason,'incomplete_observation',summary);
    assert.doesNotMatch(result.summary,/已齐全|填写完成/);
  }
});

test('explicit checkbox state distinguishes selecting from clearing and skips only the requested state',()=>{
  const entry={...target,label:'Send copy',kind:'form-field',ui:{...target.ui,widget:'checkbox',
    fieldState:{empty:false,invalid:false,checked:true,required:false}}};
  const clear={...raw,nextStep:{...raw.nextStep,uiAction:'select',checked:false}};
  const result=check(clear,entry,{formContext:{knownText:['请取消勾选发送副本。']}});
  assert.match(result.nextStep.instruction,/取消勾选/);
  assert.equal(result.nextStep.checked,false);
  assert.equal(result.nextStep.pageControl.desiredChecked,false);
  assert.equal(result.replan,undefined);
  const unchecked={...entry,ui:{...entry.ui,fieldState:{empty:true,invalid:false,checked:false,required:false}}};
  assert.equal(check(clear,unchecked).replan.reason,'already_satisfied');
  const select={...raw,nextStep:{...raw.nextStep,uiAction:'select',checked:true}};
  assert.equal(check(select,entry).replan.reason,'already_satisfied');
  assert.equal(check(select,unchecked).nextStep.checked,true);
});

test('a necessary fact question survives removal of an unsupported completion statement',()=>{
  const question={question:'项目应使用哪个名称？',neededFor:'填写项目名称',slot:'project_name',kind:'user_fact',options:[]};
  const result=check({...raw,status:'clarification_needed',summary:'表单已经完成。',nextStep:null,clarification:question});
  assert.equal(result.status,'clarification_needed');
  assert.deepEqual(result.clarification,question);
  assert.equal(result.summary,question.question);
  assert.equal(result.replan,undefined);
});


test('custom data groups cannot be certified by native-field coverage',()=>{
  const filled={...target,label:'Project',kind:'form-field',ui:{...target.ui,widget:'text',
    fieldState:{empty:false,invalid:false}}};
  const selection={page:{id:'page',evidence:[filled],coverage:{complete:false,observedRequiredEmpty:0,observedInvalid:0,unsupportedGroups:1}},region:{id:'area',label:'当前页面'}};
  const result=check({...raw,summary:'所有信息已填完。',nextStep:null},filled,{selection});
  assert.equal(result.replan.reason,'incomplete_observation');
  assert.match(result.summary,/1个资料区.*尚未核对/);
  assert.doesNotMatch(result.summary,/已填完/);
});


test('a negative clause cannot conceal a later positive completion or submission claim',()=>{
  const empty={...target,label:'Project name',kind:'form-field',ui:{...target.ui,widget:'text',
    fieldState:{empty:true,invalid:false,required:true}}};
  for(const summary of [
    '项目名称尚未完成，但表单可以提交。',
    '项目名称尚未完成，但是表单已填写完成。',
    '资料尚未齐全；可以直接提交。',
    'The form is not complete, but you can now submit.',
    'Not everything is complete but the form is ready.',
    'The form is not complete; however, you can submit.',
  ]){
    const result=check({...raw,summary,nextStep:null},empty);
    assert.equal(result.replan?.reason,'unfinished_fields',summary);
    assert.match(result.summary,/Project name.*仍需填写或修正/);
  }
  for(const summary of [
    '项目名称尚未填完。', '表单尚未完成，也不能提交。',
    'Not everything is complete.', 'The form is not complete.',
    'The form is not ready for submission.',
  ]){
    const result=check({...raw,summary,nextStep:null},empty);
    assert.equal(result.summary,summary);
    assert.equal(result.replan,undefined);
  }
});

test('locate-only intent overrides an already selected checkbox or radio action',()=>{
  for(const widget of ['checkbox','radio']){
    const entry={...target,label:'Send copy',kind:'form-field',ui:{...target.ui,widget,
      fieldState:{empty:false,invalid:false,checked:true,required:false}}};
    const select={...raw,nextStep:{...raw.nextStep,uiAction:'select',checked:true}};
    for(const text of ['只定位这个勾选框，不要点击。','Only locate this choice; do not click.']){
      const result=check(select,entry,{formContext:{knownText:[text]}});
      assert.equal(result.replan,undefined);
      assert.match(result.nextStep.instruction,/找到「Send copy」/);
      assert.equal(result.nextStep.checked,undefined);
      assert.equal(result.nextStep.pageControl.desiredChecked,undefined);
    }
  }
});

test('answer-only responses cannot certify empty required fields or restore a page action',()=>{
  for(const label of ['总描述','收款方']){
    const empty={...target,label,kind:'form-field',ui:{...target.ui,widget:'text',
      fieldState:{empty:true,invalid:false,required:true}}};
    for(const nextStep of [null,raw.nextStep]){
      const result=check({...raw,summary:'所有信息已填写完成，可以提交。',nextStep},empty,{taskTurn:'answer_only'});
      assert.equal(result.nextStep,null,label);
      assert.equal(result.status,'insufficient_evidence',label);
      assert.ok(result.summary.includes(label),label);
      assert.match(result.summary,/仍需填写或修正/);
      assert.doesNotMatch(result.summary,/已填写完成|可以提交/);
    }
  }
});

test('answer-only responses retain the gap for an unchecked custom data group',()=>{
  const filled={...target,label:'总描述',kind:'form-field',ui:{...target.ui,widget:'text',
    fieldState:{empty:false,invalid:false,required:true}}};
  const selection={page:{id:'page',evidence:[filled],coverage:{
    complete:false,observedRequiredEmpty:0,observedInvalid:0,unsupportedGroups:1,
  }},region:{id:'area',label:'当前页面'}};
  const result=check({...raw,summary:'所有信息已填写完成，可以提交。',nextStep:null},filled,
    {selection,taskTurn:'answer_only'});
  assert.equal(result.nextStep,null);
  assert.equal(result.status,'insufficient_evidence');
  assert.match(result.summary,/1个资料区.*尚未核对/);
  assert.doesNotMatch(result.summary,/已填写完成|可以提交/);
});

test('answer-only explanations, quotations and hypothetical user ideas remain answers',()=>{
  const empty={...target,label:'总描述',kind:'form-field',ui:{...target.ui,widget:'text',
    fieldState:{empty:true,invalid:false,required:true}}};
  for(const summary of [
    '总描述用于概括本次申请的用途。',
    '总描述尚未填写，表单还不能提交。',
    '指南中的“所有信息已填写完成，可以提交”只是示例，当前总描述仍需填写。',
    '你提出的想法是先修改总描述，再核对收款方。',
    '如果所有信息已填写完成，也仍需检查收款方。',
  ]){
    const result=check({...raw,summary},empty,{taskTurn:'answer_only'});
    assert.equal(result.summary,summary);
    assert.equal(result.nextStep,null,summary);
    assert.equal(result.replan,undefined,summary);
  }
});

test('a quotation cannot hide a later actual completion claim in an answer-only response',()=>{
  const empty={...target,label:'总描述',kind:'form-field',ui:{...target.ui,widget:'text',
    fieldState:{empty:true,invalid:false,required:true}}};
  const result=check({...raw,summary:'指南示例写着“所有信息已填写完成”。现在这张表单已经填写完成，可以提交。',nextStep:null},
    empty,{taskTurn:'answer_only'});
  assert.equal(result.nextStep,null);
  assert.equal(result.status,'insufficient_evidence');
  assert.match(result.summary,/总描述.*仍需填写或修正/);
  assert.doesNotMatch(result.summary,/已经填写完成|可以提交/);
});

test('an unrelated edit request does not permit reselecting an already checked control',()=>{
  const entry={...target,label:'接收通知',kind:'form-field',ui:{...target.ui,widget:'checkbox',
    fieldState:{empty:false,invalid:false,checked:true,required:false}}};
  const select={...raw,nextStep:{...raw.nextStep,uiAction:'select'}};
  assert.equal(select.nextStep.checked,undefined);
  for(const text of [
    '修改总描述，保留已勾选项。',
    '请修改总描述，接收通知保留已勾选。',
    '接收通知保持已勾选。修改收款方。',
    'Change the total description; keep existing selections.',
    '不要修改接收通知，保持已勾选。',
  ]){
    const result=check(select,entry,{formContext:{knownText:[text]}});
    assert.equal(result.nextStep,null,text);
    assert.deepEqual(result.replan,{reason:'already_satisfied',targetIds:['p0']},text);
  }
});

test('model wording alone cannot authorize changing an already checked control',()=>{
  const entry={...target,label:'接收通知',kind:'form-field',ui:{...target.ui,widget:'checkbox',
    fieldState:{empty:false,invalid:false,checked:true,required:false}}};
  const select={...raw,nextStep:{...raw.nextStep,uiAction:'select',instruction:'修改接收通知的选择。'}};
  const result=check(select,entry,{formContext:{knownText:['保留已勾选项。']}});
  assert.equal(result.nextStep,null);
  assert.deepEqual(result.replan,{reason:'already_satisfied',targetIds:['p0']});
});

test('a change associated with the suggested checkbox and an explicit clearing remain available',()=>{
  const entry={...target,label:'接收通知',kind:'form-field',ui:{...target.ui,widget:'checkbox',
    fieldState:{empty:false,invalid:false,checked:true,required:false}}};
  const select={...raw,nextStep:{...raw.nextStep,uiAction:'select'}};
  const change=check(select,entry,{formContext:{knownText:['请修改接收通知的选择。']}});
  assert.equal(change.replan,undefined);
  assert.equal(change.nextStep.targetId,'p0');
  const clear=check({...select,nextStep:{...select.nextStep,instruction:'取消勾选接收通知。',valueText:'否'}},
    entry,{formContext:{knownText:['请取消勾选接收通知。']}});
  assert.equal(clear.replan,undefined);
  assert.equal(clear.nextStep.checked,false);
  assert.equal(clear.nextStep.pageControl.desiredChecked,false);
  assert.match(clear.nextStep.instruction,/取消勾选/);
});


test('answer-only attribution does not excuse endorsing an actual completion claim',()=>{
  const empty={...target,label:'总描述',kind:'form-field',ui:{...target.ui,widget:'text',
    fieldState:{empty:true,invalid:false,required:true}}};
  for(const summary of [
    '你认为所有内容已填完是正确的。',
    '你说“所有信息已经填写完成”是正确的。',
  ]){
    const result=check({...raw,summary,nextStep:null},empty,{taskTurn:'answer_only'});
    assert.equal(result.nextStep,null);
    assert.equal(result.status,'insufficient_evidence',summary);
    assert.match(result.summary,/总描述.*仍需填写或修正/);
  }
});


const completeCoverage={complete:true,observedRequiredEmpty:0,observedInvalid:0,unsupportedGroups:0};
function currentPage(entries,coverage=completeCoverage){return {page:{id:'page',evidence:entries,coverage},region:{id:'area',label:'当前页面'}};}
const description={...target,label:'总描述',kind:'form-field',ui:{...target.ui,section:'',widget:'textarea',fieldState:{empty:true,required:true,invalid:false}}};
const reviewHeading={...target,label:'资料核对',text:'资料核对\n批次标记\n取件约定',kind:'heading',ui:{...target.ui,section:'',widget:'h2'}};
function finalReviewContext(){return {pageKey:'review-document',current:null,completed:[{id:'final-read',pageId:'page',pageKey:'review-document',status:'completed',origin:'user-confirmed',uiAction:'read',stopBeforeSubmit:true,reviewItems:[{sourceId:'p0',quote:'批次标记'}],missing:[]}]};}
test('description suggestions quote user facts and synchronize the visible observation',()=>{
 const response={...raw,nextStep:{...raw.nextStep,uiAction:'fill',valueText:'unsourced paraphrase',valueParts:['扫描馆藏','保留页码'],expectedObservation:'出现上述文字'}};
 const g=check(response,description,{formContext:{knownText:['用途是扫描馆藏','请保留页码']}});
 assert.match(g.nextStep.instruction,/填写「扫描馆藏；保留页码」/);
 assert.match(g.nextStep.instruction,/建议.*确认/);
 assert.match(g.nextStep.expectedObservation,/扫描馆藏；保留页码/);
 assert.doesNotMatch(g.nextStep.expectedObservation,/上述|unsourced/);
 assert.deepEqual(g.nextStep.valueSuggestion.quotes,['扫描馆藏','保留页码']);
});
test('unknown text stays unknown and composition cannot synthesize protected financial facts',()=>{
 const response={...raw,nextStep:{...raw.nextStep,uiAction:'fill',valueParts:['账户','17'],expectedObservation:'出现上述文字'}};
 for(const label of ['收款账户说明','申请人姓名','日期备注','金额','项目说明','总描述']){
  const g=check(response,{...description,label},{formContext:{knownText:label==='总描述'?['账户']:['账户','17']}});
  assert.equal(g.nextStep,null,label);assert.equal(g.replan.reason,'insufficient_step_detail',label);
  assert.doesNotMatch(g.summary,/上述文字|账户；17/);
 }
 const guideOnly=check({...response,nextStep:{...response.nextStep,valueParts:['Orbit']}},description);
 assert.equal(guideOnly.nextStep,null); // Guide facts are not supplied user facts for a composed description.
 const exact=check({...response,nextStep:{...response.nextStep,valueText:'A-17'}},{...description,label:'收款账户'},
  {formContext:{knownText:['指定收款账户 A-17']}});
 assert.match(exact.nextStep.instruction,/填写「A-17」/);
});
test('an exact supplied value replaces dangling model observations for visible and accessible fields',()=>{
 for(const naming of ['visible','accessible']){
  const g=check({...raw,nextStep:{...raw.nextStep,uiAction:'fill',valueText:'Orbit',expectedObservation:'上述文字已填入'}},
   {...description,ui:{...description.ui,naming}});
  assert.match(g.nextStep.instruction,/Orbit/);
  assert.match(g.nextStep.expectedObservation,/Orbit/);
  assert.doesNotMatch(g.nextStep.expectedObservation,/上述/);
 }
});
test('final review keeps concrete comparisons and the requested stop boundary',()=>{
 const response={...raw,summary:'核对后停止，不要提交。',nextStep:{...raw.nextStep,uiAction:'read',
  reviewItems:[{sourceId:'p0',quote:'批次标记',expectedText:'A73'},{sourceId:'p0',quote:'取件约定',expectedText:'周四下午领取'}],stopBeforeSubmit:true}};
 const g=check(response,reviewHeading,{selection:currentPage([reviewHeading]),taskTurn:'completion_report',
  formContext:{knownText:['批次 A73；周四下午领取；核对后不要提交']}});
 assert.match(g.nextStep.instruction,/批次标记.*A73.*取件约定.*周四下午领取/);
 assert.match(g.summary,/停在当前页面，不要提交/);
 assert.match(g.nextStep.expectedObservation,/批次标记.*A73/);
 assert.equal(g.nextStep.stopBeforeSubmit,true);
 assert.equal(g.nextStep.uiAction,'read');
});
test('a review quote must exist in cited current evidence and its expected fact needs a source',()=>{
 for(const item of [
  {sourceId:'p0',quote:'不存在的字段'},
  {sourceId:'d0',quote:'Orbit'},
  {sourceId:'p0',quote:'批次标记',expectedText:'fabricated'},
 ]){
  const g=check({...raw,nextStep:{...raw.nextStep,uiAction:'read',reviewItems:[item]}},reviewHeading);
  assert.equal(g.nextStep,null);assert.equal(g.replan.reason,'insufficient_step_detail');
 }
 const g=check({...raw,nextStep:{...raw.nextStep,uiAction:'read',reviewItems:[{sourceId:'p0',quote:'取件约定'}]}},reviewHeading);
 assert.match(g.nextStep.instruction,/取件约定.*原始材料/);
});
test('a custom reviewed checkbox requires concrete comparison before suggesting confirmation',()=>{
 const entry={...description,label:'取件约定已核对',text:'取件约定已核对',ui:{...description.ui,widget:'checkbox',fieldState:{checked:false,empty:true,required:true,invalid:false}}};
 const response={...raw,nextStep:{...raw.nextStep,uiAction:'select',checked:true}};
 assert.equal(check(response,entry).replan.reason,'insufficient_step_detail');
 const g=check({...response,nextStep:{...response.nextStep,reviewItems:[{sourceId:'p0',quote:'取件约定',expectedText:'周四下午领取'}]}},entry,
  {formContext:{knownText:['周四下午领取']}});
 assert.match(g.nextStep.instruction,/先核对.*周四下午领取.*确认相符后.*选择/);
});
test('limited preparation end needs the requested boundary and leaves accuracy with the user',()=>{
 const response={...raw,sourceIds:['p0'],summary:'本次准备先到这里，尚未提交。',nextStep:null,preparationBoundary:true};
 const g=check(response,reviewHeading,{selection:currentPage([reviewHeading]),formContext:{knownText:['核对后不要提交'],taskProgress:finalReviewContext()}});
 assert.equal(g.nextStep,null);assert.equal(g.status,'ready');assert.equal(g.preparationBoundary,true);
 assert.match(g.summary,/本次准备先到这里.*尚未提交/);
 assert.match(g.summary,/仍需你本人/);
 assert.doesNotMatch(g.summary,/全表.*完成|可以提交/);
 const without=check({...response,summary:'请打开资料核对。'},reviewHeading,{selection:currentPage([reviewHeading])});
 assert.equal(without.preparationBoundary,undefined);assert.equal(without.status,'insufficient_evidence');
});
test('a limited end never hides required empty fields or unknown custom coverage',()=>{
 const response={...raw,summary:'本次准备到此，尚未提交。',nextStep:null,preparationBoundary:true};
 for(const [entries,coverage,reason] of [
  [[reviewHeading,description],completeCoverage,'unfinished_fields'],
  [[reviewHeading],{...completeCoverage,unsupportedGroups:1},'incomplete_observation'],
  [[reviewHeading],undefined,'incomplete_observation']
 ]){
  const selection=currentPage(entries,coverage);if(coverage===undefined)delete selection.page.coverage;
  const g=check(response,reviewHeading,{selection,formContext:{knownText:['不要提交']}});
  assert.equal(g.preparationBoundary,undefined);assert.equal(g.replan.reason,reason);
 }
});
test('negative submit instructions survive without disguising a separate ungrounded action',()=>{
 const response={...raw,nextStep:null,summary:'请停在当前核对页，不要点击提交。'};
 assert.equal(check(response).summary,response.summary);
 for(const summary of ['不要点击提交，但请打开未定位的页面。','请打开未定位的页面并不要点击提交。']){
  const hidden=check({...response,summary});
  assert.equal(hidden.status,'insufficient_evidence');assert.equal(hidden.uiGap,'unseen');
 }
});


test('ordinary Chinese no-submit goals preserve the same bounded final review as English guides',()=>{
 const response={...raw,sourceIds:['p0'],summary:'本次准备先到这里，尚未提交。',nextStep:null,preparationBoundary:true};
 for(const goal of ['到核对页停下，不提交。','停在 Submit 前。','核对后暂不提交。','Stop at review without submitting.']){
  const g=check(response,reviewHeading,{selection:currentPage([reviewHeading]),extraEvidence:[],formContext:{knownText:[goal],taskProgress:finalReviewContext()}});
  assert.equal(g.preparationBoundary,true,goal);assert.match(g.summary,/尚未提交/);
 }
});


test('description parts preserve an already supplied contiguous phrase including punctuation',()=>{
 for(const value of ['保留页码，空白页略过','保留页码, 空白页略过','保留页码；空白页略过']){
  const response={...raw,nextStep:{...raw.nextStep,uiAction:'fill',valueParts:['保留页码','空白页略过']}};
  const g=check(response,description,{formContext:{knownText:['备注'+value+'；文件已备好。']}});
  assert.equal(g.nextStep.valueSuggestion.value,value);
  assert.equal(g.nextStep.valueSuggestion.verbatim,true);
  assert.ok(g.nextStep.instruction.includes('填写「'+value+'」'));
  assert.ok(g.nextStep.expectedObservation.includes(value));
 }
 const response={...raw,nextStep:{...raw.nextStep,uiAction:'fill',valueParts:['识别(A+B)','保留页码']}};
 const g=check(response,description,{formContext:{knownText:['识别(A+B)，保留页码']}});
 assert.equal(g.nextStep.valueSuggestion.value,'识别(A+B)，保留页码');
});


test('a zero-field summary with a reachable business action cannot end without an actual final read',()=>{
 const response={...raw,sourceIds:['p0'],summary:'本次准备先到这里，尚未提交。',nextStep:null,preparationBoundary:true};
 const add={...target,label:'Add matter',text:'Add matter'};
 const coverage={scope:'visible_declared_fields',complete:false,visibleFields:0,returnedFields:0,unnamedFields:0,unsupportedFields:0,unsupportedFrames:0,unsupportedGroups:0,truncated:false,observedRequiredEmpty:0,observedInvalid:0};
 const g=check(response,add,{selection:currentPage([add],coverage),formContext:{knownText:['继续完成所有费用明细；不要提交']}});
 assert.equal(g.preparationBoundary,undefined);assert.equal(g.nextStep,null);
 assert.equal(g.replan.reason,'unconfirmed_review');
 assert.doesNotMatch(g.summary,/本次准备先到这里/);
});
test('final read evidence must be user-confirmed, concrete, latest and on the same document',()=>{
 const response={...raw,summary:'本次准备先到这里，尚未提交。',nextStep:null,preparationBoundary:true};
 const invalid=[
  p=>p.completed=[],p=>p.completed[0].origin='suggested',p=>p.completed[0].status='needs_review',
  p=>p.completed[0].uiAction='select',p=>p.completed[0].stopBeforeSubmit=false,p=>p.completed[0].reviewItems=[],
  p=>p.completed[0].pageId='other',p=>p.completed[0].pageKey='previous-iframe-document',
  p=>p.completed.push({...p.completed[0],uiAction:'fill'}),p=>p.current={id:'new-unfinished-step'},
  p=>p.completed[0].reviewItems=[{quote:'absent current section'}],p=>p.completionReport={pageChanged:true,observation:'unknown'},
 ];
 for(const mutate of invalid){
  const taskProgress=finalReviewContext();mutate(taskProgress);
  const g=check(response,reviewHeading,{selection:currentPage([reviewHeading]),formContext:{knownText:['不要提交'],taskProgress}});
  assert.equal(g.preparationBoundary,undefined);assert.equal(g.replan.reason,'unconfirmed_review');
 }
});
test('a confirmed final read cannot hide fresh required gaps or a known unresolved business fact',()=>{
 const response={...raw,summary:'本次准备先到这里，尚未提交。',nextStep:null,preparationBoundary:true};
 const context={knownText:['不要提交'],taskProgress:finalReviewContext()};
 const empty=check(response,reviewHeading,{selection:currentPage([reviewHeading,description]),formContext:context});
 assert.equal(empty.replan.reason,'unfinished_fields');
 for(const from of ['response','review']){
  const pending={field:'收款方依据',blocking:true,handling:'leave_unchanged'},taskProgress=finalReviewContext();
  if(from==='review')taskProgress.completed[0].missing=[pending];
  const g=check({...response,missing:from==='response'?[pending]:[]},reviewHeading,
   {selection:currentPage([reviewHeading]),formContext:{knownText:['不要提交'],taskProgress}});
  assert.equal(g.preparationBoundary,undefined);assert.equal(g.replan.reason,'unresolved_facts');
  assert.match(g.summary,/收款方依据/);
 }
});


test('a declared unresolved page requirement cannot be hidden behind final-read history',()=>{
 const response={...raw,summary:'本次准备先到这里，尚未提交。',nextStep:null,preparationBoundary:true,uiGap:'unseen'};
 const g=check(response,reviewHeading,{selection:currentPage([reviewHeading]),formContext:{knownText:['不要提交'],taskProgress:finalReviewContext()}});
 assert.equal(g.preparationBoundary,undefined);assert.equal(g.uiGap,'unseen');assert.equal(g.status,'insufficient_evidence');
});


test('a prohibition scopes to its own action and cannot excuse another ungrounded instruction',()=>{
 for(const summary of ['不要点击提交而是打开未定位的收款页面。','请打开未定位的收款页面不要点击提交。','Do not click Submit; instead open the unlocated account page.']){
  const g=check({...raw,summary,nextStep:null});
  assert.equal(g.status,'insufficient_evidence',summary);assert.equal(g.uiGap,'unseen');
 }
 const summary='不要点击提交，也不要打开其它页面。';
 assert.equal(check({...raw,summary,nextStep:null}).summary,summary);
});


test('every proposed final read needs concrete review items, including a populated native field',()=>{
 const entry={...description,ui:{...description.ui,fieldState:{empty:false,required:true,invalid:false}}};
 const response={...raw,nextStep:{...raw.nextStep,uiAction:'read',stopBeforeSubmit:true}};
 const g=check(response,entry,{selection:currentPage([entry]),formContext:{knownText:['核对后不要提交']}});
 assert.equal(g.nextStep,null);assert.equal(g.replan.validation.issue,'missing_review_items');
});
test('review validation distinguishes omitted metadata, uncited text and unsupported expected facts',()=>{
 for(const [items,issue] of [
  [undefined,'missing_review_items'],
  [[{sourceId:'d0',quote:'Orbit'}],'uncited_review_source'],
  [[{sourceId:'p0',quote:'invented label'}],'review_quote_not_observed'],
  [[{sourceId:'p0',quote:'批次标记',expectedText:'invented value'}],'review_expected_not_supplied']
 ]){
  const g=check({...raw,nextStep:{...raw.nextStep,uiAction:'read',reviewItems:items}},reviewHeading);
  assert.equal(g.replan.validation.issue,issue);assert.equal(g.nextStep,null);
 }
});


test('position words, repeated-action adverbs and quoted control captions keep a real prohibition',()=>{
 for(const summary of ['请勿在此页面点击提交。','无需再次填写费用说明。','不要点击“打开详情”按钮。']){
  const g=check({...raw,summary,nextStep:null});assert.equal(g.summary,summary);assert.equal(g.uiGap,undefined);
 }
 const g=check({...raw,summary:'不要在这里提交而是打开收款页面。',nextStep:null});
 assert.equal(g.uiGap,'unseen');
});

test('an earlier blocking business fact survives an unrelated final read that omits missing metadata',()=>{
 const taskProgress=finalReviewContext();taskProgress.completed.unshift({id:'earlier',origin:'user-confirmed',status:'completed',missing:[{field:'真实收款账户',blocking:true,handling:'leave_unchanged'}]});
 const response={...raw,summary:'本次准备先到这里，尚未提交。',nextStep:null,preparationBoundary:true};
 const g=check(response,reviewHeading,{selection:currentPage([reviewHeading]),formContext:{knownText:['不要提交'],taskProgress}});
 assert.equal(g.preparationBoundary,undefined);assert.equal(g.replan.reason,'unresolved_facts');assert.match(g.summary,/真实收款账户/);
});
test('a source-backed existing user fact can resolve a gap but cannot reuse an older final read',()=>{
 const taskProgress={...finalReviewContext(),businessGaps:[{field:'收款信息',blocking:true}],businessFactsRevision:2};
 taskProgress.completed[0].businessFactsRevision=2;
 const response={...raw,summary:'本次准备先到这里，尚未提交。',nextStep:null,preparationBoundary:true,
  resolvedFacts:[{field:'收款信息',factId:'f1',quote:'收款信息已由本人核对'}]};
 const formContext={knownText:['不要提交'],taskProgress,userFacts:[{id:'f1',text:'收款信息已由本人核对，请继续。'}]};
 const g=check(response,reviewHeading,{selection:currentPage([reviewHeading]),formContext});
 assert.equal(g.resolvedFacts[0].basis,'user-stated');assert.equal(g.preparationBoundary,undefined);assert.equal(g.replan.reason,'unconfirmed_review');
 const fabricated=check({...response,resolvedFacts:[{field:'收款信息',factId:'f1',quote:'未提供的账户值'}]},reviewHeading,{selection:currentPage([reviewHeading]),formContext});
 assert.equal(fabricated.resolvedFacts,undefined);assert.equal(fabricated.replan.reason,'unresolved_facts');
 const stale={...taskProgress,businessGaps:[],businessFactsRevision:3};
 assert.equal(check({...response,resolvedFacts:[]},reviewHeading,{selection:currentPage([reviewHeading]),formContext:{...formContext,taskProgress:stale}}).replan.reason,'unconfirmed_review');
});
test('a private account can be specifically reviewed without disclosing its typed value',()=>{
 const entry={...reviewHeading,label:'收款账户',text:'收款账户'};
 const response={...raw,missing:[],nextStep:{...raw.nextStep,uiAction:'read',stopBeforeSubmit:true,
  reviewItems:[{sourceId:'p0',quote:'收款账户',resolvesField:'真实收款账户'}]}};
 const g=check(response,entry,{selection:currentPage([entry]),formContext:{knownText:['不要提交'],taskProgress:{businessGaps:[{field:'真实收款账户',blocking:true}]}}});
 assert.match(g.nextStep.instruction,/真实收款账户.*原始材料/);assert.equal(g.nextStep.stopBeforeSubmit,undefined);
 assert.equal(g.nextStep.reviewItems[0].resolvesField,'真实收款账户');
 assert.doesNotMatch(g.nextStep.instruction,/请输入.*账号|发送.*账号/);
});
test('a generic or unsourced review cannot clear a policy or eligibility gap',()=>{
 const entry={...reviewHeading,label:'适用资格',text:'适用资格'};
 const response={...raw,nextStep:{...raw.nextStep,uiAction:'read',reviewItems:[{sourceId:'p0',quote:'适用资格',resolvesField:'适用资格'}]}};
 const g=check(response,entry,{formContext:{knownText:['不要提交'],taskProgress:{businessGaps:[{field:'适用资格',blocking:true}]}}});
 assert.equal(g.nextStep,null);assert.equal(g.replan.validation.issue,'rule_review_without_source');
});


test('a quoted positive instruction remains an instruction while a quoted control caption stays a caption',()=>{
 for(const summary of ['下一步是“打开未定位的收款页面”。','下一步是“打开未定位的收款页面”按钮。']){
  const g=check({...raw,summary,nextStep:null});
  assert.equal(g.status,'insufficient_evidence');assert.equal(g.uiGap,'unseen');
 }
 for(const summary of ['不要点击“打开详情”按钮。','“打开详情”按钮不要点击。'])assert.equal(check({...raw,summary,nextStep:null}).summary,summary);
});

test('structural dialog exits describe the actual icon and keep unsaved work separate from completion',()=>{
  const entry={...target,label:'关闭对话框图标',ui:{...target.ui,naming:'structural',widget:'dialog-close',section:''}};
  const opened=check(raw,entry);
  assert.match(opened.nextStep.instruction,/未保存的输入可以舍弃/);
  assert.match(opened.nextStep.instruction,/关闭后仍需核对未办事项/);
  assert.doesNotMatch(opened.nextStep.instruction,/辅助名称|点击「关闭对话框图标」/);
  assert.match(opened.nextStep.expectedObservation,/重新检查/);
  const located=check({...raw,nextStep:{...raw.nextStep,uiAction:'locate'}},entry);
  assert.match(located.nextStep.instruction,/找到框出的/);
  assert.match(located.nextStep.expectedObservation,/尚未关闭/);
});

test('opening an entry does not promise fields predicted from the previous dialog',()=>{
  const g=check({...raw,nextStep:{...raw.nextStep,expectedObservation:'An invented signing form will appear'}});
  assert.doesNotMatch(g.nextStep.expectedObservation,/invented|signing/);
  assert.match(g.nextStep.expectedObservation,/重新读取当前页面/);
  assert.match(g.nextStep.expectedObservation,/Payment records/);
});

test('a readonly display remains unfillable while its observed picker stays an actionable entry',()=>{
  const display={...target,label:'Charge category',kind:'form-field',ui:{...target.ui,readOnly:true,widget:'text'}};
  const blocked=check({...raw,nextStep:{...raw.nextStep,uiAction:'fill'}},display);
  assert.equal(blocked.nextStep,null);assert.equal(blocked.groundingIssue,'unsupported_action');
  const picker={...target,label:'Choose',ui:{...target.ui,section:'Charge category'}};
  const allowed=check(raw,picker);
  assert.match(allowed.nextStep.instruction,/Charge category/);
  assert.equal(allowed.nextStep.pageControl.label,'Choose');
  const gap=check({...raw,uiGap:'unseen',nextStep:null});
  assert.equal(gap.groundingIssue,'model_reported_gap');
});


test('direct picker choices use the exact observed click without inventing a value or completing a field',()=>{
  const choose={...raw,nextStep:{...raw.nextStep,uiAction:'select'}};
  for(const widget of ['treeitem','choice-card','picker-row']){
    const entry={...target,label:'Hosted tools',ui:{...target.ui,widget,selected:false}};
    const g=check(choose,entry);
    assert.equal(g.nextStep.uiAction,'open');
    assert.equal(g.nextStep.targetId,'p0');
    assert.equal(g.nextStep.instruction,'在「Expenses」中，点击「Hosted tools」。');
    assert.match(g.nextStep.expectedObservation,/重新读取当前页面/);
    assert.equal(g.nextStep.checked,undefined);
    assert.equal(g.nextStep.choiceMapping,undefined);
    assert.equal(check({...choose,nextStep:{...choose.nextStep,valueText:'Hosted tools'}},entry).nextStep.uiAction,'open');
    assert.equal(check({...choose,nextStep:{...choose.nextStep,valueText:'Unobserved option'}},entry).nextStep,null);
    for(const ui of [{selected:true},{readOnly:true},{enabled:false},{ambiguous:true}])
      assert.equal(check(choose,{...entry,ui:{...entry.ui,...ui}}).nextStep,null);
    const locate=check(choose,entry,{formContext:{knownText:['只定位']}});
    assert.match(locate.nextStep.instruction,/找到/);
    assert.doesNotMatch(locate.nextStep.instruction,/点击/);
  }
  // Do not broaden assignment to ordinary controls, prose or unsupported widgets.
  for(const entry of [target,{...target,kind:'heading'}, {...target,ui:{...target.ui,widget:'span'}}])
    assert.equal(check(choose,entry).nextStep,null);
});


test('a fill aimed at a search button requests grounded replanning instead of substituting a field',()=>{
 const g=check({...raw,nextStep:{...raw.nextStep,uiAction:'fill',valueText:'Orbit'}},target);
 assert.equal(g.nextStep,null);
 assert.equal(g.groundingIssue,'unsupported_action');
 assert.deepEqual(g.replan,{reason:'unsupported_action',targetIds:['p0'],validation:{field:'uiAction',issue:'action_widget_mismatch'}});
 assert.deepEqual(g.actionIssue,{action:'fill',targetKind:'control',readOnly:false});
});


test('off-page material preparation cannot smuggle guide-only upload destinations into file labels',()=>{
 const make=label=>({...raw,nextStep:{...raw.nextStep,targetId:null,uiAction:'prepare',materials:[{label,sourceIds:['d0']}]}});
 for(const label of ['电子发票，上传到 Old Invoice Tab','Receipt upload to Legacy Attachments']){
  const g=check(make(label));assert.equal(g.nextStep,null);
  assert.equal(g.replan.validation.issue,'material_names_only');
 }
 const g=check(make('发票或收据（按实际票据类型选用）'));
 assert.match(g.nextStep.instruction,/实际情况.*适用.*按实际票据类型/);
 assert.equal(g.nextStep.targetId,null);
});
