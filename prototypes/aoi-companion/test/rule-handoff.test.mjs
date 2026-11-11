import test from 'node:test';
import assert from 'node:assert/strict';
import {validateGuidance} from '../lib/guidance.mjs';
import {validateTaskIntent} from '../lib/task-intent.mjs';

const guide=[{id:'d0',label:'Visitor guide v1',kind:'guide-excerpt',text:'Use External guest for a temporary visitor.'}];
const choice={id:'p0',label:'Sponsored visitor',text:'Sponsored visitor',kind:'form-field',
 ui:{enabled:true,ambiguous:false,naming:'visible',section:'Visitor',widget:'radio',options:[],fieldState:{empty:false,required:false,invalid:false,checked:true}}};
const page={id:'visitor-page',evidence:[choice]};
const discrepancy={field:'Visitor category',guideSourceId:'d0',guideQuote:'External guest',pageSourceIds:['p0']};
const raw={status:'insufficient_evidence',summary:'The visitor rule needs confirmation.',mode:'steps',sourceIds:['p0','d0'],
 nextStep:null,clarification:null,missing:[],ruleDiscrepancy:discrepancy};
const check=(value=raw,{progress={},facts=[],selection={page,region:{id:'overview',label:'Visitor form'}},taskTurn=null}={})=>
 validateGuidance(value,{selection,decision:{mode:'steps',revision:0},extraEvidence:guide,taskTurn,
 formContext:{knownText:['不要提交',...facts.map(f=>f.text)],userFacts:facts,taskProgress:progress}});

test('a disputed rule keeps current alternatives and exact guide provenance with a staff handoff',()=>{
 const g=check();
 assert.equal(g.nextStep,null);assert.equal(g.status,'insufficient_evidence');
 assert.match(g.summary,/存在出入.*负责.*确认/);
 assert.equal(g.missing[0].kind,'rule_discrepancy');assert.equal(g.missing[0].blocking,true);
 assert.deepEqual(g.missing[0].discrepancy,{guideSourceId:'d0',guideQuote:'External guest',pageLabels:['Sponsored visitor'],pageId:'visitor-page'});
 for(const change of [{guideQuote:'Invented policy'},{pageSourceIds:['p999']},{guideSourceId:'p0'}])
  assert.throws(()=>check({...raw,ruleDiscrepancy:{...discrepancy,...change}}),e=>e.code==='GUIDANCE_RULE_DISCREPANCY');
 const explained=check({...raw,status:'ready',summary:'This is only a hypothetical question.'},{taskTurn:'answer_only'});
 assert.deepEqual(explained.missing,[]);assert.equal(explained.ruleDiscrepancy,undefined);
});

test('selected state and a generic done cannot clear a rule; a retained consultation remains attributed',()=>{
 const gap=check().missing[0],progress={businessGaps:[gap]};
 const base={...raw,ruleDiscrepancy:undefined,summary:'The confirmed decision is retained.'};
 const resolution={field:gap.field,factId:'fact-1',quote:'Use Sponsored visitor',
  confirmation:{authorityQuote:'Visitor office confirmed',decisionQuote:'Use Sponsored visitor'}};
 const fact={id:'fact-1',text:'Visitor office confirmed: Use Sponsored visitor. I have applied it.'};
 const g=check({...base,resolvedFacts:[resolution]},{progress,facts:[fact]});
 assert.equal(g.resolvedFacts[0].basis,'user-stated');
 assert.deepEqual(g.resolvedFacts[0].confirmation,resolution.confirmation);
 assert.equal(g.preparationBoundary,undefined);
 for(const [source,res] of [
  [{id:'fact-1',text:'Done'}, {...resolution,quote:'Done'}],
  [fact,{...resolution,confirmation:undefined}],
  [fact,{...resolution,confirmation:{...resolution.confirmation,authorityQuote:'Invented approver'}}],
  [{...fact,id:'message'},{...resolution,factId:'message'}],
  [{...fact,id:'task'},{...resolution,factId:'task'}]
 ])assert.equal(check({...base,resolvedFacts:[res]},{progress,facts:[source]}).resolvedFacts,undefined);
 const review={...base,status:'ready',nextStep:{instruction:'Review visitor category',preconditions:[],expectedObservation:'Category checked',
 sourceIds:['p0','d0'],targetId:'p0',uiAction:'read',materials:[],
 reviewItems:[{sourceId:'p0',quote:'Sponsored visitor',expectedText:'External guest',resolvesField:gap.field}]}};
 const denied=check(review,{progress,selection:{page:{...page,evidence:[{...choice,kind:'heading',text:'Visitor category: Sponsored visitor',ui:{...choice.ui,widget:'h3'}}]},region:{id:'overview',label:'Visitor form'}}});
 assert.equal(denied.nextStep,null);assert.equal(denied.replan.validation.issue,'rule_consultation_required');
});

test('additional information is a literal scoped fact, never an implicit new goal or permission',()=>{
 const text='Visitor office confirmed: Use Sponsored visitor. I have applied it.';
 const raw={action:'add_fact',goalQuote:null,question:null,factQuote:text};
 assert.deepEqual(validateTaskIntent(raw,text),{action:'add_fact',goal:null,question:null,factQuote:text});
 for(const changed of [{factQuote:'Permission to submit'},{goalQuote:'Submit'},{factId:'invented'},{authorized:true}])
  assert.throws(()=>validateTaskIntent({...raw,...changed},text));
});
