import test from "node:test";
import assert from "node:assert/strict";
import { createController } from "../lib/controller.mjs";
const event=(timestamp,id="a")=>({version:1,source:"pointer",adapter:"windows-uia",timestamp,confidence:.85,dwellMs:1500,
  page:{id,title:`Page ${id}`},region:{id,label:`Area ${id}`,excerpt:`Content ${id}`}});
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test("completed replies survive leaving, navigation, pending replacement and failed replacement",async()=>{
  let now=10000, rejectNext, calls=0;
  const c=createController({now:()=>now,automatic:false,guide:async()=>{
    if(++calls===1)return {text:"你想办理新事项，还是查进度？"};
    return await new Promise((_resolve,reject)=>{rejectNext=reject});
  }});
  try {
    c.attention(event(now));await c.ask(); const answer=c.state().reply;
    c.clear({adapter:"windows-uia"});assert.equal(c.state().reply,answer);assert.equal(c.state().replyHistorical,true);
    now+=4000;c.attention(event(now,"b"));assert.equal(c.state().reply,answer);
    const request=c.ask();assert.equal(c.state().phase,"thinking");assert.equal(c.state().reply,answer);
    rejectNext(new Error("network error"));await assert.rejects(()=>request);assert.equal(c.state().reply,answer);
    c.pause(true);assert.equal(c.state().reply,"");
  } finally {c.close()}
});

test("follow-up stays bound to the displayed reply even when a different page is live",async()=>{
  let now=10000;const received=[];
  const c=createController({now:()=>now,automatic:false,guide:async(a,_q,_s,context)=>{received.push({a,context});return {text:"A 的答复"}}});
  try {
    c.attention(event(now));await c.ask();now+=4000;c.attention(event(now,"b"));
    await c.ask({question:"我想查进度",followup:true});
    assert.equal(received[1].a.region.id,"a");assert.equal(received[1].context.view,"previous-selection");
    assert.deepEqual(received[1].context.recentRegions,[]);assert.equal(c.state().replyFor,"Area a");
    now+=601000;c.attention(event(now,"c"));
    await assert.rejects(()=>c.ask({question:"继续",followup:true}),/过期/);
    assert.equal(c.state().reply,"A 的答复");
  }finally{c.close()}
});

test("composing cancels automatic replacement and keeps the question visible while typing",async()=>{
  let now=10000,calls=0,finish,signal;
  const c=createController({now:()=>now,guide:async(_a,_q,s)=>{
    calls++;if(calls===1)return {text:"你想办理什么？"};signal=s;return await new Promise(resolve=>{finish=resolve});
  }});
  try {
    c.attention(event(now));await settle();now+=16000;c.attention(event(now,"b"));assert.equal(calls,2);
    c.compose(true);assert.equal(signal.aborted,true);finish({text:"Should be discarded"});await settle();
    assert.equal(c.state().reply,"你想办理什么？");now+=16000;c.attention(event(now,"c"));assert.equal(calls,2);
    c.compose(false);c.attention(event(now,"c"));assert.equal(calls,3);finish({text:"C 的新回复"});await settle();
    assert.equal(c.state().reply,"C 的新回复");
  }finally{c.close()}
});

test("an explicit follow-up finishes for its original reply after the pointer leaves or changes page",async()=>{
  let now=10000,finish,signal,calls=0;
  const c=createController({now:()=>now,automatic:false,guide:async(a,_q,s)=>{
    if(++calls===1)return {text:"你想办理什么？"};
    assert.equal(a.region.id,"a");signal=s;return new Promise(resolve=>{finish=resolve});
  }});
  try {
    c.attention(event(now));await c.ask();now+=4000;
    const request=c.ask({question:"查进度",followup:true});
    c.clear({adapter:"windows-uia"});c.attention(event(now,"b"));
    assert.equal(signal.aborted,false);assert.equal(c.state().reply,"你想办理什么？");
    finish({text:"从申请记录查看进度。"});await request;
    assert.equal(c.state().reply,"从申请记录查看进度。");assert.equal(c.state().replyFor,"Area a");
    assert.equal(c.state().replyHistorical,true);
  }finally{c.close()}
});


test("explicit current-page continuation refreshes same-page controls while ordinary follow-up retains its anchor",async()=>{
  for(const currentPage of [false,true]){
    let now=10000;const received=[];
    const c=createController({now:()=>now,automatic:false,guide:async(a,_q,_s,context)=>{
      received.push({a,context});return {text:"当前步骤"};
    }});
    try{
      const old=event(now);old.page.evidence=[{id:'p0',kind:'page',label:'Task',text:'Declaration not selected'}];
      c.attention(old);await c.ask();now+=4000;
      const latest=event(now);latest.page.evidence=[{id:'p0',kind:'page',label:'Task',text:'Declaration selected; description empty'}];
      c.attention(latest);
      await c.ask({question:"继续原任务",followup:true,...(currentPage?{currentPage:true}:{})});
      assert.equal(received[1].a.page.id,old.page.id);
      assert.equal(received[1].context.view,currentPage?'live':'previous-selection');
      assert.equal(received[1].a.page.evidence[0].text,currentPage?latest.page.evidence[0].text:old.page.evidence[0].text);
    }finally{c.close();}
  }
});

test("current-page continuation observes a replaced embedded region under the unchanged page identity",async()=>{
  let now=10000;const received=[];
  const c=createController({now:()=>now,automatic:false,guide:async(a,_q,_s,context)=>{received.push({a,context});return {text:"reply"};}});
  try{
    c.attention(event(now));await c.ask();now+=4000;
    const form=event(now);form.region={id:'new-embedded-form',label:'Current form',excerpt:'Project name required'};
    c.attention(form);await c.ask({question:'继续填写',followup:true,currentPage:true});
    assert.equal(received[1].a.page.id,'a');
    assert.equal(received[1].a.region.id,'new-embedded-form');
    assert.equal(received[1].context.view,'live');
    assert.equal(received[1].context.history[0].page,'Page a');
  }finally{c.close();}
});
