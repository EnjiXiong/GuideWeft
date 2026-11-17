import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {loadTasks,validateTask} from '../lib/data.mjs';
import {createReplayAdapter} from '../lib/adapter.mjs';
import {mockProvider} from '../lib/providers.mjs';
const root=fileURLToPath(new URL('../',import.meta.url)),[base]=await loadTasks(root,'development');
const adapter=(arm,task=base,provider=mockProvider())=>createReplayAdapter({task,arm,provider,trialId:'unit-'+arm});
test('same-evidence reuse saves a model call while reactive refresh invokes it',async()=>{
  for(const [arm,expected]of [['S',1],['R',2],['S-no-local',2]]){
    const a=adapter(arm);try{
      const first=await a.dispatch(base.events[0]);assert.equal(first.error,null);assert.equal(first.newGuidance,true);
      const second=await a.dispatch(base.events[1]);assert.equal(second.state.modelCalls.guidance,expected);
      await a.dispatch(base.events[2]);assert.equal(a.metrics().modelCalls.intent,arm==='S'?0:1);
    }finally{await a.close();}
  }
});
test('explicit fact correction invalidates reuse and does not keep stale fact',async()=>{
  const t=structuredClone(base);t.initialFacts=['地点：校内'];t.events[1]={id:'e1',atMs:1000,kind:'message',text:'请把“地点：校内”改为“地点：校外”'};
  const a=adapter('S',t);try{
    await a.dispatch(t.events[0]);const o=await a.dispatch(t.events[1]);
    assert.equal(o.error,null);assert.equal(o.state.turn.action,'edit_fact');
    assert(o.state.facts.some(f=>f.includes('地点：校外')));assert(!o.state.facts.includes('地点：校内'));
    assert.equal(o.state.modelCalls.intent,0);assert.equal(o.state.modelCalls.guidance,2);
  }finally{await a.close();}
});
test('production timing guard stays quiet while typing; ablated reminder exposes known omission',async()=>{
  for(const arm of ['R','S','S-no-timing']){
    const a=adapter(arm);try{
      for(const event of base.events.slice(0,3))await a.dispatch(event);
      const typing=await a.dispatch(base.events[3]);assert.equal(typing.newGuidance,false);
      assert.equal(typing.newReminder,arm==='S-no-timing');
      const quiet=await a.dispatch(base.events[4]);
      assert.equal(!!quiet.state.reminder,arm!=='R');
      if(arm!=='R')assert(quiet.state.reminder.items.some(i=>i.id==='purpose'));
    }finally{await a.close();}
  }
});
test('late model response after Stop cannot revive guidance',async()=>{
  const t=structuredClone(base);t.events=[t.events[0],{id:'e1',atMs:100,kind:'refresh_async'},{id:'e2',atMs:101,kind:'stop'},{id:'e3',atMs:102,kind:'settle'}];
  let n=0;const fixture=mockProvider();const p={async complete(args){if(++n>1)await new Promise(r=>setTimeout(r,30));return fixture.complete(args);}};
  const a=adapter('R',t,p);try{
    await a.dispatch(t.events[0]);const pending=await a.dispatch(t.events[1]);assert.equal(pending.newGuidance,false);
    await a.dispatch(t.events[2]);const late=await a.dispatch(t.events[3]);
    assert.equal(late.state.stopped,true);assert.equal(late.newGuidance,false);assert.equal(late.state.guidanceCurrent,false);
  }finally{await a.close();}
});
test('malformed model output and provider failure stay visible',async()=>{
  for(const p of [{async complete(){return {raw:'not JSON',model:'malformed'};}},{async complete(){throw Object.assign(new Error('fixture'),{code:'TRANSPORT_ERROR'});}}]){
    const a=adapter('S',base,p);try{const o=await a.dispatch(base.events[0]);assert(o.error);assert.equal(o.newGuidance,false);}finally{await a.close();}
  }
});
test('provider sees public evidence, never an injected evaluator field',async()=>{
  const t=structuredClone(base);t.pages.decision.gold={correctRoute:'leak'};assert.throws(()=>validateTask(t),/Evaluator/);
  let messages=[];const fixture=mockProvider(),a=adapter('S',base,{async complete(args){messages=args.messages;return fixture.complete(args);}});
  try{await a.dispatch(base.events[0]);const text=JSON.stringify(messages);assert(text.includes(base.goal));assert(text.includes(base.initialFacts[0]));assert(!/eventGold|reviewerId|correctRoute|materialAliases/.test(text));}finally{await a.close();}
});
