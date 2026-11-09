import test from 'node:test';
import assert from 'node:assert/strict';
import { createController } from '../lib/controller.mjs';
import { createJourney } from '../lib/journey.mjs';
import { validateGuidance } from '../lib/guidance.mjs';
import { buildInput } from '../lib/attention.mjs';
import { createIntention } from '../lib/intention.mjs';

const event = (timestamp, page = 'portal', region = 'services') => ({version:1, source:'pointer', adapter:'chrome-cdp', timestamp, confidence:.9, dwellMs:1600,
 page:{id:page,title:page,outline:['HPC','Application records'],evidence:[{id:'p0',label:'Applications',text:'New account; view existing requests',kind:'page'}]},
 region:{id:region,label:region,excerpt:'New account; application records'}});
const proposal = (slot='application_goal', extra={}) => ({status:'clarification_needed',summary:'有两条路线。',mode:'steps',sourceIds:['p0'],nextStep:null,
 clarification:{slot,kind:'goal',question:'你要申请新账号，还是查已有申请？',neededFor:'决定进入申请入口还是申请记录',
 options:[{label:'申请新账号',outcome:'打开新账号说明',sourceIds:['p0']},{label:'查看申请进度',outcome:'打开申请记录',sourceIds:['p0']}]},missing:[],...extra});
const ready = {status:'ready',summary:'从申请记录查看这笔申请。',mode:'steps',sourceIds:['p0'],nextStep:{instruction:'打开申请记录',preconditions:[],expectedObservation:'申请列表',sourceIds:['p0']},clarification:null,missing:[]};
const settled = () => new Promise(resolve=>setImmediate(resolve));

test('a pending question survives new pointer regions without further model calls',async()=>{
 let now=10000,calls=0;
 const c=createController({now:()=>now,guide:async()=>{calls++;return {text:'question',guidance:proposal()};}});
 try{c.attention(event(now));await settled();const id=c.state().userState.pending.id;
 now+=20000;c.attention(event(now,'portal','other'));await settled();
 assert.equal(calls,1);assert.equal(c.state().userState.pending.id,id);assert.match(c.state().reply,/新账号/);
 assert.equal(c.state().userState.executionAuthorized,false);
 }finally{c.close();}
});
test('selected answer continues the same goal; a reworded duplicate cannot ask again',async()=>{
 let now=10000;const contexts=[];
 const c=createController({now:()=>now,automatic:false,guide:async(a,q,s,x)=>{contexts.push(x);return {text:'reply',guidance:proposal()};}});
 try{c.goal('办理账号相关事项');c.attention(event(now));await c.ask({question:'帮我找入口'});const id=c.state().userState.pending.id;
 now+=4000;await c.clarify({id,option:1});
 assert.equal(contexts[1].goal,'办理账号相关事项');assert.match(contexts[1].userState.facts[0].text,/查看申请进度/);
 assert.equal(c.state().userState.pending,null);assert.equal(c.state().guidance.interaction.reason,'already_addressed');
 assert.equal(c.state().userState.questions[0].status,'answered');
 await assert.rejects(c.clarify({id,option:0}),/过期/);
 }finally{c.close();}
});
test('unknown answers defer without becoming confirmed facts or triggering a model turn',async()=>{
 let now=10000,calls=0;const c=createController({now:()=>now,automatic:false,guide:async()=>{calls++;return {text:'reply',guidance:proposal()};}});
 try{c.attention(event(now));await c.ask();now+=4000;await c.clarify({id:c.state().userState.pending.id,answer:'不知道'});
 assert.equal(calls,1);assert.deepEqual(c.state().userState.facts,[]);assert.equal(c.state().userState.questions[0].status,'deferred');
 }finally{c.close();}
});
test('progress corrections remove old dialogue and reject an in-flight late answer',async()=>{
 let now=10000,release;const contexts=[];
 const c=createController({now:()=>now,automatic:false,guide:async(a,q,s,x)=>{contexts.push(x);if(contexts.length===2)return new Promise(r=>release=r);return {text:'reply',guidance:ready};}});
 try{c.attention(event(now));await c.ask({question:'old user statement'});now+=4000;
 const pending=c.ask({question:'follow-up',followup:true});
 const state=c.state().userState;c.progress({action:'update',revision:state.revision,facts:['corrected statement'],topics:[]});
 release({text:'late old answer',guidance:ready});assert.deepEqual(await pending,{discarded:true});assert.equal(c.state().reply,'');
 now+=4000;c.attention(event(now));await c.ask({question:'继续'});
 assert.deepEqual(contexts[2].history,[]);assert.equal(contexts[2].userState.facts[0].text,'corrected statement');
 const latest=c.state().userState;c.progress({action:'update',revision:latest.revision,facts:[],topics:[]});
 assert.deepEqual(c.state().userState.facts,[]);
 }finally{c.close();}
});
test('observed/explained status never becomes understood without user feedback',()=>{
 const j=createJourney(),a=event(10000);j.visit(a);assert.equal(j.state().topics[0].status,'visited');
 j.apply(ready,a);assert.equal(j.state().topics[0].status,'explained');const s=j.state();
 j.update({revision:s.revision,facts:[],topics:[{id:s.topics[0].id,status:'understood'}]});
 j.apply(ready,a);assert.equal(j.state().topics[0].status,'understood');
 assert.throws(()=>j.update({revision:s.revision,facts:[],topics:[]}),/变化/);
 j.reset();assert.deepEqual(j.state().topics,[]);
});
test('equivalent candidate consequences and repeated question chains stop instead of looping',()=>{
 const a=event(10000),j=createJourney();const g=proposal();g.clarification.options[1].outcome=g.clarification.options[0].outcome;
 assert.equal(j.apply(g,a).interaction.reason,'equivalent_outcomes');assert.equal(j.state().pending,null);
 for(let n=0;n<2;n++){const g=proposal('slot'+n);g.clarification.question='具体问题'+n;j.apply(g,a);j.answer({id:j.state().pending.id,option:0});}
 const third=proposal('slot3');third.clarification.question='又一个问题';assert.equal(j.apply(third,a).interaction.reason,'question_budget');
});
test('clarification choices require observed IDs and cannot represent missing institutional rules',()=>{
 const selection=event(10000),decision={mode:'steps',revision:0};
 assert.equal(validateGuidance(proposal(),{selection,decision}).clarification.options.length,2);
 const fabricated=proposal();fabricated.clarification.options[0].sourceIds=['invented'];assert.throws(()=>validateGuidance(fabricated,{selection,decision}));
 const rule=proposal();rule.clarification.kind='institutional_rule';assert.throws(()=>validateGuidance(rule,{selection,decision}));
});
test('a new page supplies fresh evidence on continuation while dialogue remains attributed',async()=>{
 let now=10000;const seen=[];const c=createController({now:()=>now,automatic:false,guide:async(a,q,s,x)=>{seen.push({a,x});return {text:'reply',guidance:ready};}});
 try{c.attention(event(now,'directory'));await c.ask();now+=4000;c.attention(event(now,'form'));await c.ask({question:'下一步呢',followup:true,currentPage:true});
 assert.equal(seen[1].a.page.id,'form');assert.equal(seen[1].x.history[0].page,'directory');assert.equal(seen[1].x.view,'live');
 }finally{c.close();}
});
test('changing goal clears question/facts and editable memory enters model context only as data',()=>{
 const j=createJourney(),a=event(10000);j.apply(proposal(),a);j.answer({id:j.state().pending.id,option:0});
 const input=JSON.parse(buildInput(a,'继续',{userState:j.state()}));assert.equal(input.userState.executionAuthorized,false);
 j.reset();assert.deepEqual(j.state().questions,[]);assert.deepEqual(j.state().facts,[]);
});
test('editing facts also drops questions that could paraphrase deleted information',()=>{
 const j=createJourney(),a=event(10000),g=proposal();g.clarification.question='继续办理你提到的私人事项？';
 j.apply(g,a);j.answer({id:j.state().pending.id,answer:'确认'});const s=j.state();
 j.update({revision:s.revision,facts:[],topics:[]});
 assert.deepEqual(j.state().questions,[]);assert.deepEqual(j.state().facts,[]);assert.equal(j.state().pending,null);
});
test('a short answer retains the help mode while a new explicit request can change it',()=>{
 const i=createIntention();assert.equal(i.decide({question:'帮我找申请入口'}).mode,'steps');
 assert.equal(i.decide({question:'已有的那个',continuation:true}).mode,'steps');
 assert.equal(i.decide({question:'解释一下含义',continuation:true}).mode,'concept');
});


test('deferred clarification records the answer without a model turn, then fresh guidance includes it',async()=>{
 let now=10000;const received=[];
 const c=createController({now:()=>now,automatic:false,guide:async(a,q,s,x)=>{
   received.push({a,q,x});return {text:'reply',guidance:received.length===1?proposal():ready};
 }});
 try{
  c.goal('办理账号相关事项');c.attention(event(now));await c.ask();
  const id=c.state().userState.pending.id;now+=4000;
  const answered=await c.clarify({id,option:1},{deferGuidance:true});
  assert.equal(received.length,1);assert.equal(answered.userState.pending,null);
  assert.equal(answered.userState.questions[0].status,'answered');
  assert.match(answered.userState.facts[0].text,/查看申请进度/);
  const latest=event(now,'portal','application-records');c.attention(latest);
  await c.ask({question:'按原目标继续',followup:true,currentPage:true});
  assert.equal(received.length,2);assert.equal(received[1].a.region.id,'application-records');
  assert.equal(received[1].x.view,'live');assert.match(received[1].x.userState.facts[0].text,/查看申请进度/);
  await assert.rejects(c.clarify({id,option:0},{deferGuidance:true}),e=>e.code==='STALE_CLARIFICATION');
 }finally{c.close();}
});

test('deferred clarification preserves explicit skip and unknown-answer semantics without model calls',async()=>{
 for(const value of [{skip:true},{answer:'不知道'}]){
  let now=10000,calls=0;
  const c=createController({now:()=>now,automatic:false,guide:async()=>{calls++;return {text:'reply',guidance:proposal()};}});
  try{
   c.attention(event(now));await c.ask();now+=4000;
   const result=await c.clarify({id:c.state().userState.pending.id,...value},{deferGuidance:true});
   assert.equal(calls,1);assert.equal(result.userState.pending,null);
   assert.equal(result.userState.questions[0].status,'deferred');assert.deepEqual(result.userState.facts,[]);
   assert.equal(result.guidance,null);assert.match(result.reply,/先放在一边/);
  }finally{c.close();}
 }
});
