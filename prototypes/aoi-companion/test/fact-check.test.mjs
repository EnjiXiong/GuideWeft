import {createJourney} from '../lib/journey.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {checkClarification,factCheckInput,validateFactCheck,currentFactMatches} from '../lib/fact-check.mjs';
import {factCheckModel} from '../lib/fact-check-model.mjs';
import {createModelMetrics} from '../lib/model-metrics.mjs';
import {createController} from '../lib/controller.mjs';
import {createTaskFlow} from '../lib/task-flow.mjs';
import {validateGuidance,taskFormContext} from '../lib/guidance.mjs';
// These tests verify the protocol, source and state guards. Stub verdicts do
// not claim to measure the model's semantic classification accuracy.
const goal='请准备一次社区分享预约：翠鸟讨论，4人，安排为围桌交流。';
const field={id:'p0',kind:'form-field',label:'记录标题',text:'PRIVATE_EXISTING_TEXT',ui:{enabled:true,ambiguous:false,naming:'visible',section:'主要记录',widget:'text',fieldState:{empty:true,invalid:false,required:true,value:'PRIVATE_VALUE'}}};
const selection=()=>({version:1,source:'manual',timestamp:Date.now(),confidence:1,dwellMs:0,page:{id:'page',title:'Synthetic form',evidence:[structuredClone(field)]},region:{id:'overview',label:'Overview',excerpt:'Record details'}});
const clarification=()=>({question:'本次记录标题是什么？',neededFor:'填写当前记录的标题字段',slot:'record_title',kind:'user_fact',options:[]});
const asking=()=>({status:'clarification_needed',summary:'本次记录标题是什么？',mode:'steps',sourceIds:['p0'],nextStep:null,clarification:clarification(),missing:[]});
const context=()=>({userFacts:[{id:'task',text:goal}],knownText:[goal]});
const provided=(quote='翠鸟讨论',targetId='p0')=>({availability:'provided',targetId,candidates:[{factId:'task',quote}],reason:'One current user statement identifies this record.'});
const inspect=(raw=provided(),g=asking(),c=context(),s=selection())=>checkClarification(g,{formContext:c,selection:s,check:async()=>raw});

test('provided facts require a unique semantic verdict and a verbatim current user source, independent of kind',async()=>{
 for(const kind of ['user_fact','preference','goal','target']){
  const g=asking();g.clarification.kind=kind;const result=await inspect(provided(),g);
  assert.equal(result.clarification,null);assert.equal(result.nextStep,null);assert.equal(result.replan.reason,'clarification_fact_check');
  assert.equal(result.factCheck.proposedKind,kind);assert.equal(result.preparationBoundary,undefined);
  assert.deepEqual(currentFactMatches(result.replan.validation,context().userFacts),[{factId:'task',quote:'翠鸟讨论'}]);
  assert.doesNotMatch(JSON.stringify(result.factCheck),/翠鸟讨论|PRIVATE_/);
 }
 for(const [text,quote]of [['Call the session Orchard exchange, with five guests.','Orchard exchange'],['四位伙伴参加；这次用「石桥午谈」作为标题。','石桥午谈']]){
  const c={userFacts:[{id:'task',text}],knownText:[text]};const s=selection();s.page.evidence[0].label='Session caption';
  assert.equal((await inspect(provided(quote),asking(),c,s)).factCheck.availability,'provided');
 }
});
test('actual ambiguity, absence and a new decision retain the original question instead of choosing a substring',async()=>{
 const texts=['名称可能为松林，也可能为石桥，暂未决定。','甲队叫松林，乙队叫石桥；尚未说明预约哪队。','不是松林；刚才只是引用别人的示例。','如果将来使用松林这个名字会怎样？','请准备一次预约，未提供名称。'];
 for(const text of texts){const c={userFacts:[{id:'task',text}],knownText:[text]};
  for(const availability of ['ambiguous','missing','not_factual']){
   const g=asking(),result=await inspect({availability,targetId:'p0',candidates:[],reason:'The available context does not establish a unique current answer.'},g,c);
   assert.deepEqual(result.clarification,g.clarification);assert.equal(result.replan,undefined);assert.equal(result.nextStep,null);
  }
 }
});
test('an exact source with no uniquely bound current object retains the clarification',async()=>{
 const s=selection();s.page.evidence.push({...field,id:'p1',ui:{...field.ui,section:'Other record'}});
 const g=asking(),result=await inspect(provided('翠鸟讨论',null),g,context(),s);
 assert.deepEqual(result.clarification,g.clarification);assert.equal(result.replan,undefined);assert.equal(result.nextStep,null);
});
test('invalid source, invented target, conflicting candidates and invalid schemas fail closed without a repair retry',async()=>{
 const s=selection(),input=factCheckInput(asking(),context(),s);
 for(const raw of [provided('not supplied'),{...provided(),candidates:[{factId:'page',quote:'PRIVATE_EXISTING_TEXT'}]},
   {...provided(),candidates:[{factId:'task',quote:'翠鸟 讨论'}]}, {...provided(),candidates:[]},
   {...provided(),candidates:[{factId:'task',quote:'翠鸟讨论'},{factId:'task',quote:'4人'}]},
   {...provided(),targetId:'p999'}, {...provided(),availability:'missing'}, {...provided(),operation:'fill'},'not JSON'])
  assert.throws(()=>validateFactCheck(raw,input),error=>error.code==='FACT_CHECK_SCHEMA');
 input.fields[0].ambiguous=true;assert.throws(()=>validateFactCheck(provided(),input),error=>error.code==='FACT_CHECK_SCHEMA');
});
test('field descriptors are value-free and an existing valid native entry can request a personal review, never disclose its value',async()=>{
 const s=selection();s.page.evidence[0].ui.fieldState.empty=false;
 const input=factCheckInput(asking(),context(),s);assert.doesNotMatch(JSON.stringify(input),/PRIVATE_/);
 const raw={availability:'review_existing',targetId:'p0',candidates:[],reason:'The native field is already populated; its actual contents were not provided.'};
 const result=await inspect(raw,asking(),context(),s);assert.equal(result.nextStep,null);assert.equal(result.clarification,null);
 assert.equal(result.replan.validation.issue,'review_existing_entry');assert.equal(result.preparationBoundary,undefined);
 for(const change of [f=>f.fieldState.empty=true,f=>f.fieldState.invalid=true,f=>f.widget='file',f=>f.widget='checkbox',f=>f.enabled=false]){
  const altered=structuredClone(input);change(altered.fields[0]);assert.throws(()=>validateFactCheck(raw,altered),error=>error.code==='FACT_CHECK_SCHEMA');
 }
});
test('editing or deleting a supporting source invalidates its hint; generated repair prose never becomes a source',async()=>{
 const result=await inspect(),validation=result.replan.validation;
 assert.deepEqual(currentFactMatches(validation,[]),[]);
 assert.deepEqual(currentFactMatches(validation,[{id:'task',text:goal+' 不再用这个标题，改成新标题。'}]),[]);
 const c=taskFormContext({userMessage:'人数改为6'},{view:'live',goal,userState:{facts:[]}});
 assert.equal(c.userFacts.some(f=>f.text.includes('最多4项')),false);
 assert.equal((await inspect(provided('翠鸟讨论'),asking(),c)).factCheck.availability,'provided');
});
test('rephrased questions on the same field and verified source share the no-progress key; changed targets/sources do not',async()=>{
 const one=await inspect();const g=asking();g.clarification.question='这个标题该怎么写？';g.clarification.slot='renamed_slot';
 const two=await inspect(provided(),g);assert.equal(one.replan.validation.matchKey,two.replan.validation.matchKey);
 const s=selection();s.page.evidence.push({...field,id:'p1',label:'Secondary caption'});
 assert.notEqual((await inspect(provided('翠鸟讨论','p1'),g,context(),s)).replan.validation.matchKey,one.replan.validation.matchKey);
 const c=context();c.userFacts[0].text+='人数已更新。';assert.notEqual((await inspect(provided(),g,c)).replan.validation.matchKey,one.replan.validation.matchKey);
});
test('no question means no checker call; cancellation and provider failures never publish a late verdict',async()=>{
 let calls=0;const g={...asking(),status:'ready',clarification:null};
 assert.equal(await checkClarification(g,{formContext:context(),selection:selection(),check:async()=>{calls++;}}),g);assert.equal(calls,0);
 const abort=new AbortController();let release;
 const work=checkClarification(asking(),{formContext:context(),selection:selection(),signal:abort.signal,check:()=>new Promise(resolve=>release=resolve)});
 abort.abort();release(provided());await assert.rejects(work,{name:'AbortError'});
 await assert.rejects(checkClarification(asking(),{formContext:context(),selection:selection(),check:async()=>{calls++;throw Error('temporary outage');}}));assert.equal(calls,1);
});
test('the actual checker adapter is ephemeral, tool-free and counted as factCheck including failed dispatches',async()=>{
 const metrics=createModelMetrics();let preparations=0,dispatches=0,options;
 const ctx={agentDefaultModel:{currentSelection:()=>({provider:'deepseek',model:'synthetic'})},llm:{prepareCall:async()=>{preparations++;return {config:{tools:[{name:'must-not-be-used'}]},stream:async function*(value){dispatches++;options=value;yield {type:'text-delta',index:0,text:JSON.stringify(provided())};yield {type:'finish',reason:{kind:'stop'}};}};}}};
 const check=factCheckModel(ctx,metrics);await check(factCheckInput(asking(),context(),selection()));
 assert.equal(dispatches,1);assert.deepEqual(options.tools,[]);assert.equal(options.sessionId,undefined);assert.equal(options.messages.length,2);
 assert.deepEqual(metrics.state(),{intent:0,guidance:0,repair:0,factCheck:1,total:1});
 const stopped=new AbortController();stopped.abort();await assert.rejects(check({},stopped.signal),{name:'AbortError'});assert.equal(preparations,1);
 ctx.llm.prepareCall=async()=>({config:{},stream:async function*(){dispatches++;yield {type:'finish',reason:{kind:'error'}};}});
 await assert.rejects(check({}),error=>error.code==='FACT_CHECK_MODEL');assert.equal(dispatches,2);assert.equal(metrics.state().factCheck,2);
});

function flowFixture({repeat=false,waitForCheck=false,churn=false}={}){
 let flow,guideCalls=0,checks=0,release,signals=[];
 const controller=createController({automatic:false,cooldownMs:0,guide:async(attention,question,signal,ctx)=>{
  guideCalls++;const progress=flow.context().taskProgress,formContext=taskFormContext(progress,ctx);
  let raw=asking();raw.mode=ctx.decision.mode;raw.clarification.kind='preference';
  if(guideCalls>1&&!repeat){
   assert.deepEqual(currentFactMatches(progress.replan.validation,formContext.userFacts),[{factId:'task',quote:'翠鸟讨论'}]);
   raw={...raw,status:'ready',summary:'请填写标题。',clarification:null,nextStep:{instruction:'填写标题',expectedObservation:'出现标题',preconditions:[],sourceIds:['p0'],targetId:'p0',materials:[],uiAction:'fill',valueText:'翠鸟讨论'}};
  }else if(guideCalls>1){raw.clarification.question='换个问法，这次的标题怎么写？';raw.clarification.slot='other_spelling';}
  let guidance=validateGuidance(raw,{selection:attention,decision:ctx.decision,formContext});
  guidance=await checkClarification(guidance,{formContext,selection:attention,signal,check:async()=>{checks++;signals.push(signal);if(waitForCheck)return new Promise(resolve=>release=resolve);return provided();}});
  return {text:guidance.summary,guidance};
 }});
 const browser={state:()=>({connected:true}),open:async()=>{},overview:async()=>{const s=selection();if(churn)s.page.evidence.push(
  {id:'p1',kind:'heading',label:'Clock',text:'Unrelated tick '+guideCalls},
  {...structuredClone(field),id:'p2',label:'Unrelated field',ui:{...field.ui,fieldState:{empty:!!(guideCalls%2),invalid:false,required:false}}});
  controller.attention(s);},taskPage:async()=>({key:'document'}),taskCue:async()=>({shown:true}),clearTaskCue:async()=>{}};
 flow=createTaskFlow({controller,browser,intervalMs:0,refreshReuseMs:0});
 return {flow,controller,counts:()=>({guideCalls,checks}),get release(){return release;},signals,close(){flow.close();controller.close();}};
}
test('a supplied natural fact repairs the question through normal grounding and retains a value-free receipt',async()=>{
 const f=flowFixture();try{await f.flow.start({goal,url:'https://example.org'});
  assert.deepEqual(f.counts(),{guideCalls:2,checks:1});assert.equal(f.controller.state().userState.pending,null);
  assert.match(f.flow.state().current.instruction,/翠鸟讨论/);assert.equal(f.flow.state().completed.length,0);assert.equal(f.flow.state().goal,goal);
  const receipts=f.flow.state().clarificationChecks;assert.equal(receipts.length,1);assert.equal(receipts[0].proposedKind,'preference');assert.equal(receipts[0].availability,'provided');assert.equal(receipts[0].pageKey,undefined);assert.match(receipts[0].documentKeyHash,/^[a-f0-9]{64}$/);assert.doesNotMatch(JSON.stringify(receipts),/翠鸟讨论|PRIVATE_/);
 }finally{f.close();}
});
test('changing the words or kind of the same repeated question does not retry until the model agrees',async()=>{
 const f=flowFixture({repeat:true});try{await f.flow.start({goal,url:'https://example.org'});
  assert.deepEqual(f.counts(),{guideCalls:2,checks:2});assert.equal(f.controller.state().userState.pending,null);assert.equal(f.flow.state().current,null);assert.equal(f.flow.state().completed.length,0);
 }finally{f.close();}
});
test('unrelated live headings and other fields cannot reset the same question retry signature',async()=>{
 const f=flowFixture({repeat:true,churn:true});try{await f.flow.start({goal,url:'https://example.org'});
  assert.deepEqual(f.counts(),{guideCalls:2,checks:2});assert.equal(f.controller.state().userState.pending,null);assert.equal(f.flow.state().current,null);
 }finally{f.close();}
});
test('Stop or a user-fact edit during checking discards late results and leaves no pending question',async()=>{
 for(const edit of [false,true]){const f=flowFixture({waitForCheck:true});try{
  const work=f.flow.start({goal,url:'https://example.org'});while(!f.release)await new Promise(resolve=>setImmediate(resolve));
  if(edit){const u=f.controller.state().userState;f.controller.progress({action:'update',revision:u.revision,facts:['新名称另定'],topics:[]});f.flow.invalidate();}else f.flow.stop();
  assert.equal(f.signals[0].aborted,true);f.release(provided());await work;
  assert.equal(f.controller.state().userState.pending,null);assert.equal(f.flow.state().clarificationChecks.length,0);assert.equal(f.flow.state().completed.length,0);assert.equal(f.flow.state().goal,goal);
 }finally{f.close();}}
});

test('clarification answers cannot turn a generated question into a user source, including legacy mixed records',async()=>{
 const journey=createJourney(),g=asking();g.clarification.question='标题用模型提出的云台大会吗？';
 journey.apply(g,selection());journey.answer({id:journey.state().pending.id,answer:'另一个，尚未定；线路是 A → B。'});
 const saved=journey.state().facts[0];assert.equal(saved.answer,'另一个，尚未定；线路是 A → B。');
 const c=taskFormContext({userMessage:''},{view:'live',goal:'请准备预约',userState:journey.state()});
 const source=c.userFacts.find(f=>f.id===saved.id);assert.equal(source.text,saved.answer);assert.equal(source.contextQuestion,g.clarification.question);
 assert.equal(c.knownText.some(text=>text.includes('云台大会')),false);
 const input=factCheckInput(asking(),c,selection());
 assert.throws(()=>validateFactCheck({...provided(),candidates:[{factId:saved.id,quote:'云台大会'}]},input),error=>error.code==='FACT_CHECK_SCHEMA');
 assert.equal(validateFactCheck({...provided(),candidates:[{factId:saved.id,quote:'A → B'}]},input).sources.length,1);
 const legacy={id:'legacy',origin:'clarification-answer',text:'候选名称云台大会？ → 另一个，尚未定'};
 assert.equal(factCheckInput(asking(),{userFacts:[legacy]},selection()).userFacts.length,0);
 const c2=taskFormContext({},{view:'live',goal:'继续',userState:{facts:[legacy]}});assert.equal(c2.userFacts.length,1);
 const optionJourney=createJourney(),choice=asking();choice.clarification.options=[{label:'石桥',outcome:'甲',sourceIds:['p0']},{label:'青石',outcome:'乙',sourceIds:['p0']}];
 optionJourney.apply(choice,selection());optionJourney.answer({id:optionJourney.state().pending.id,option:1});
 const picked=taskFormContext({},{view:'live',goal:'继续',userState:optionJourney.state()});assert.equal(picked.userFacts.at(-1).text,'青石');
});

test('unrelated fact edits preserve answer provenance; answer edits and deletion invalidate old sources',async()=>{
 const journey=createJourney(),g=asking();g.clarification.question='模型候选是云台大会吗？';
 journey.apply(g,selection());journey.answer({id:journey.state().pending.id,answer:'用户选的白桦；路线 A → B。'});
 let state=journey.state();journey.update({revision:state.revision,facts:[state.facts[0].text,'人数4'],topics:[]});
 state=journey.state();const original=state.facts[0];
 journey.update({revision:state.revision,facts:[original.text,'人数6'],topics:[]});
 state=journey.state();assert.deepEqual(state.facts[0],original);
 const ctx=()=>taskFormContext({},{view:'live',goal:'预约',userState:journey.state()});
 let input=factCheckInput(asking(),ctx(),selection());
 assert.throws(()=>validateFactCheck({...provided(),candidates:[{factId:original.id,quote:'云台大会'}]},input),error=>error.code==='FACT_CHECK_SCHEMA');
 const old=validateFactCheck({...provided(),candidates:[{factId:original.id,quote:'白桦'}]},input);
 assert.equal(validateFactCheck({...provided(),candidates:[{factId:state.facts[1].id,quote:'人数6'}]},input).sources.length,1);
 journey.update({revision:state.revision,facts:[{id:original.id,answer:'路线改为 C → D。'},state.facts[1].text],topics:[]});
 assert.equal(journey.state().facts[0].answer,'路线改为 C → D。');
 assert.deepEqual(currentFactMatches({issue:'answer_in_user_facts',sources:old.sources},ctx().userFacts),[]);
 assert.equal(ctx().knownText.some(text=>text.includes('白桦')||text.includes('云台大会')),false);
 state=journey.state();journey.update({revision:state.revision,facts:[state.facts[1].text],topics:[]});
 assert.equal(ctx().knownText.some(text=>text.includes('C → D')),false);
 assert.throws(()=>journey.update({revision:journey.state().revision,facts:[{id:original.id,answer:'冒名',question:'不能改问题'}],topics:[]}),/进度信息格式/);
});

test('all grounded value and review paths exclude candidates found only in generated questions',()=>{
 const facts=[{id:'answer',origin:'clarification-answer',question:'是否使用云台大会并保留页码？',answer:'用户已指定白桦',text:'是否使用云台大会并保留页码？ → 用户已指定白桦'}];
 const progress={businessGaps:[{field:'记录标题',blocking:true}],completed:[]};
 const c=taskFormContext(progress,{view:'live',goal:'请继续',userState:{facts}}),s=selection();
 const step={instruction:'填写标题',expectedObservation:'出现标题',preconditions:[],sourceIds:['p0'],targetId:'p0',materials:[],uiAction:'fill'};
 const base={...asking(),status:'ready',summary:'继续核对这项。',clarification:null,nextStep:step};
 const validate=(raw,view=s)=>validateGuidance(raw,{selection:view,decision:{mode:'steps'},formContext:c});
 assert.equal(validate({...base,nextStep:{...step,valueText:'云台大会'}}).nextStep,null);
 const description=selection();description.page.evidence[0].label='总描述';
 assert.equal(validate({...base,nextStep:{...step,valueParts:['云台大会','保留页码']}},description).nextStep,null);
 const review=validate({...base,nextStep:{...step,uiAction:'read',reviewItems:[{sourceId:'p0',quote:'记录标题',expectedText:'云台大会'}]}});
 assert.doesNotMatch(JSON.stringify(review.nextStep),/云台大会/);
 assert.equal(validate({...base,nextStep:{...step,uiAction:'read'},resolvedFacts:[{field:'记录标题',factId:'answer',quote:'云台大会'}]}).resolvedFacts,undefined);
 assert.match(validate({...base,nextStep:{...step,valueText:'用户已指定白桦'}}).nextStep.instruction,/用户已指定白桦/);
});

test('resending duplicate fact text never merges IDs or launders answer provenance',()=>{
 const journey=createJourney(),g=asking();journey.apply(g,selection());journey.answer({id:journey.state().pending.id,answer:'白桦'});
 const first=journey.state().facts[0];let state=journey.state();
 journey.update({revision:state.revision,facts:[first.text,first.text],topics:[]});state=journey.state();
 assert.equal(new Set(state.facts.map(f=>f.id)).size,2);assert.ok(state.facts.every(f=>f.origin==='clarification-answer'&&f.answer==='白桦'));
 const ids=state.facts.map(f=>f.id);journey.update({revision:state.revision,facts:state.facts.map(f=>f.text),topics:[]});
 assert.deepEqual(journey.state().facts.map(f=>f.id),ids);
});
