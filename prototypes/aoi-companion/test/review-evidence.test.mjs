import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewFragments,reviewFragmentEvidence} from '../lib/review-evidence.mjs';
import {buildInput} from '../lib/attention.mjs';
import {validateGuidance,taskFormContext,completePreparedReview} from '../lib/guidance.mjs';
import {createController} from '../lib/controller.mjs';
import {createTaskFlow} from '../lib/task-flow.mjs';

const title='Prepared details';
const heading={id:'p0',label:title,text:title+'\nPurpose: archive scanning\nAmount: 12.50 USD；批次：Ａ-7',kind:'heading',ui:{enabled:true,naming:'visible',section:'',widget:'h2',options:[]}};
const coverage={scope:'visible_declared_fields',visibleControls:1,namedFields:0,visibleFields:0,returnedFields:0,unnamedFields:0,unsupportedFields:0,unsupportedFrames:0,unsupportedGroups:0,truncated:false,observedRequiredEmpty:0,observedInvalid:0,complete:false};
const page=()=>({version:1,source:'manual',timestamp:Date.now(),confidence:1,dwellMs:0,page:{id:'page',title:'Synthetic review',evidence:[structuredClone(heading)],coverage:{...coverage}},region:{id:'overview',label:'Overview',excerpt:heading.text}});
const goal='核对准备资料，停在提交前，不要提交。';
const opts=(selection=page(),progress={})=>({selection,decision:{mode:'steps'},formContext:taskFormContext({pageKey:'document',...progress},{view:'live',goal,userState:{facts:[]}})});
const fragments=(s=page(),id='p0')=>reviewFragments(s.page.evidence.find(e=>e.id===id),s,'document');
const ref=(s=page(),text='Purpose: archive scanning')=>({sourceId:'p0',fragmentId:fragments(s).find(p=>p.text===text).id});
const raw=(item=ref())=>({status:'ready',mode:'steps',summary:'核对后停在提交前。',sourceIds:['p0'],clarification:null,missing:[],nextStep:{instruction:'核对资料。',preconditions:[],expectedObservation:'已核对',sourceIds:['p0'],targetId:'p0',materials:[],uiAction:'read',reviewItems:[item],stopBeforeSubmit:true}});
const accepted=(s=page())=>validateGuidance(raw(ref(s)),opts(s));
function confirmed(s=page()){
 const guidance=accepted(s),read={...guidance.nextStep,id:'read-1',status:'completed',origin:'user-confirmed',pageId:'page',pageKey:'document',businessFactsRevision:0,missing:[]};
 const progress={pageKey:'document',userTurn:'completion_report',current:read,completed:[read],businessGaps:[],businessFactsRevision:0,completionReport:{step:read,targetPresent:true,pageChanged:false,observation:'unknown'}};
 return {...opts(s,progress),taskTurn:'completion_report'};
}
test('task input offers exact observed fragments without normalizing punctuation, numbers or fullwidth text',()=>{
 const s=page(),input=JSON.parse(buildInput(s,'继续',{taskProgress:{pageKey:'document'}}));
 const catalog=input.availableEvidence.find(e=>e.id==='p0').reviewFragments;
 assert.ok(catalog.some(p=>p.text==='Amount: 12.50 USD；批次：Ａ-7'));
 assert.ok(catalog.every(p=>heading.text.includes(p.text)));assert.ok(!catalog.some(p=>p.text===title));
 assert.deepEqual(catalog,fragments(s));assert.equal(JSON.parse(buildInput(s,'解释')).availableEvidence[1].reviewFragments,undefined);
});
test('fragment selection renders canonical current text but does not complete the task',()=>{
 const g=accepted();assert.equal(g.nextStep.uiAction,'read');assert.equal(g.nextStep.stopBeforeSubmit,true);
 assert.equal(g.nextStep.reviewItems[0].quote,'Purpose: archive scanning');assert.equal(g.nextStep.reviewItems[0].fragmentId,ref().fragmentId);
 assert.match(g.nextStep.instruction,/Purpose: archive scanning/);assert.equal(g.preparationBoundary,undefined);
 assert.equal(completePreparedReview({...opts(),taskTurn:'completion_report'}),null);
 assert.equal(completePreparedReview(confirmed()).provenance,'local-confirmed-final-review');
});
test('wrong source, invented or stale IDs and conflicting free quotes fail without replacing their text',()=>{
 const original=ref(),s=page();s.page.evidence.push({...structuredClone(heading),id:'p1'});
 const foreign=raw({...original,sourceId:'p1'});foreign.nextStep.sourceIds.push('p1');
 assert.equal(validateGuidance(foreign,opts(s)).replan.validation.issue,'unknown_review_fragment');
 for(const item of [{...original,fragmentId:'rf-invented'},{...original,quote:'Purpose: archive-scanning'},{...original,quote:'Purpose: other'}]){
  const g=validateGuidance(raw(item),opts());assert.equal(g.nextStep,null);assert.ok(['unknown_review_fragment','conflicting_review_quote'].includes(g.replan.validation.issue));
 }
 for(const change of [s=>s.page.id='other-page',s=>s.page.evidence[0].text+='\nA new detail',s=>s.page.evidence[0].label='Renamed summary']){
  const changed=page();change(changed);const g=validateGuidance(raw(original),opts(changed));assert.equal(g.nextStep,null);
 }
 const removed=page();removed.page.evidence[0].id='p1';assert.throws(()=>validateGuidance(raw(original),opts(removed)),error=>error.code==='GUIDANCE_EVIDENCE_ID');
 assert.equal(validateGuidance(raw({...original,quote:'Purpose: archive scanning'}),opts()).nextStep.uiAction,'read');
});
test('legacy quotes remain exact and trusted expected values and resolutions keep their own source checks',()=>{
 assert.equal(validateGuidance(raw({sourceId:'p0',quote:'Purpose: archive scanning'}),opts()).nextStep.uiAction,'read');
 assert.equal(validateGuidance(raw({sourceId:'p0',quote:'Amount: 12.5 USD'}),opts()).nextStep,null);
 const expected=validateGuidance(raw({...ref(),expectedText:'invented account'}),opts());assert.equal(expected.replan.validation.issue,'review_expected_not_supplied');
 const unresolved=raw();unresolved.resolvedFacts=[{field:'真实收款账户',factId:'task',quote:'invented account'}];
 const g=validateGuidance(unresolved,opts(page(),{businessGaps:[{field:'真实收款账户',blocking:true}]}));assert.equal(g.resolvedFacts,undefined);assert.equal(g.preparationBoundary,undefined);
});
test('heading and action captions never become final review fragments, alone or in combinations',()=>{
 const s=page();s.page.evidence[0]={...heading,label:'Details',text:'Details\nAdd matter\nSubmit'};
 for(const [i,label]of ['Add matter','Submit'].entries())s.page.evidence.push({id:'p'+(i+1),label,text:label,kind:'control',ui:{enabled:true,widget:'button'}});
 assert.deepEqual(fragments(s),[]);
 for(const quote of ['Details','Add matter','Add matter\nSubmit','Details\nAdd matter']){
  const g=validateGuidance(raw({sourceId:'p0',quote}),opts(s));assert.equal(g.nextStep,null);assert.equal(g.replan.validation.issue,'review_only_caption');
 }
});
test('native captions can identify private entries without reading their values or filenames',()=>{
 const s=page();let reads=0;const ui={enabled:true,widget:'text',fieldState:{empty:false,invalid:false,required:true}};
 Object.defineProperty(ui,'value',{get(){reads++;throw Error('private value must not be read');}});
 s.page.evidence=[{id:'p0',kind:'form-field',label:'Private recipient',text:'Form field: Private recipient',ui}];
 const catalog=reviewFragmentEvidence(s);assert.equal(catalog[0].reviewFragments[0].text,'Private recipient');assert.equal(reads,0);
});
test('a confirmed fragment cannot survive changed source text or bypass existing native, coverage and business guards',()=>{
 for(const change of [o=>o.selection.page.evidence[0].text+='\nA newly visible detail',o=>o.selection.page.coverage.truncated=true,o=>o.selection.page.coverage.unsupportedGroups=1,o=>o.formContext.taskProgress.businessGaps=[{field:'真实收款方',blocking:true}],o=>o.formContext.taskProgress.completed[0].origin='suggested',o=>o.formContext.taskProgress.completed[0].stopBeforeSubmit=false,o=>o.selection.page.evidence.push({id:'p1',kind:'form-field',label:'Required detail',ui:{enabled:true,widget:'text',fieldState:{empty:true,invalid:false,required:true}}})]){
  const o=confirmed();change(o);assert.equal(completePreparedReview(o),null);
 }
});
test('normal user done after an issued fragment review closes locally with no extra model inference or submit',async()=>{
 let flow,calls=0,cues=0;
 const controller=createController({automatic:false,cooldownMs:0,guide:async(selection,question,signal,context)=>{
  const progress=flow.context().taskProgress,options={selection,decision:context.decision,taskTurn:progress.userTurn,formContext:taskFormContext(progress,context)};
  const local=completePreparedReview(options);if(local)return {text:local.summary,guidance:local};
  calls++;const guidance=validateGuidance(raw(ref(selection)),options);return {text:guidance.summary,guidance};
 }});
 const browser={state:()=>({connected:true}),open:async()=>{},overview:async()=>controller.attention(page()),taskPage:async()=>({key:'document'}),taskCue:async()=>{cues++;},clearTaskCue:async()=>{}};
 flow=createTaskFlow({controller,browser,intervalMs:0,refreshReuseMs:0});try{
  await flow.start({goal,url:'https://example.org'});assert.equal(flow.state().current.uiAction,'read');assert.equal(calls,1);
  const state=flow.state();await flow.message({text:'我完成了',taskId:state.id,revision:state.revision});
  assert.equal(calls,1);assert.equal(cues,1);assert.equal(flow.state().current,null);assert.equal(controller.state().guidance.provenance,'local-confirmed-final-review');assert.match(controller.state().reply,/尚未提交/);
 }finally{flow.close();controller.close();}
});

test('fragment boundaries preserve decimal, grouped money, date and time ranges as complete observed lines',()=>{
 const s=page(),lines=['Amount: 1,234.50 USD','Fee: € 1.234,50','Date: 2026-12-09','Time: 15:00–16:30','Range: 2026/12/09—2026/12/10'];
 s.page.evidence[0].text=title+'\n'+lines.join('\n');
 const parts=fragments(s).map(part=>part.text);assert.deepEqual(parts,lines);
 assert.ok(parts.every(part=>s.page.evidence[0].text.includes(part)));
});

test('wrapped money, numeric units and date ranges never advertise standalone half values',()=>{
 for(const text of ['Amount: 4,\n500 USD','Period: 2026-11-04 –\n2026-11-10','Amount: 12.\n50 USD','Fee: USD\n1,234.50','Duration: 12\nhours']){
  const s=page();s.page.evidence[0].text=title+'\n'+text;
  assert.deepEqual(fragments(s).map(p=>p.text),[title+'\n'+text,text]);
 }
 const s=page();s.page.evidence[0].text='Code: '+'A'.repeat(55)+'!'+ 'B'.repeat(55);
 assert.deepEqual(fragments(s),[]);
 s.page.evidence[0].text='Code: '+'A'.repeat(60)+'\n'+'B'.repeat(60);assert.deepEqual(fragments(s),[]);
});
test('same text in a different object, widget or frame document invalidates the old fragment',()=>{
 const original=ref();
 const noise=page();noise.page.evidence.push({id:'p1',kind:'heading',label:'Clock',text:'Unrelated tick 17'});
 assert.equal(ref(noise).fragmentId,original.fragmentId);noise.page.evidence[1].text='Unrelated tick 18';
 assert.equal(ref(noise).fragmentId,original.fragmentId);
 for(const change of [s=>s.page.evidence[0].ui.section='Second object',s=>s.page.evidence[0].ui.widget='dialog',s=>s.page.evidence[0].ui.naming='accessible',s=>s.page.evidence[0].anchor='different-element',s=>s.page.evidence[0].url='https://example.org/other-frame']){
  const s=page();change(s);assert.equal(validateGuidance(raw(original),opts(s)).nextStep,null);
 }
 const o=opts(page(),{pageKey:'same-outer-page-with-new-frame-document'});
 assert.equal(validateGuidance(raw(original),o).replan.validation.issue,'unknown_review_fragment');
 const final=confirmed();final.formContext.taskProgress.pageKey='same-outer-page-with-new-frame-document';
 assert.equal(completePreparedReview(final),null);
});
