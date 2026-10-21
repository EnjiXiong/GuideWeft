import test from "node:test";
import assert from "node:assert/strict";
import { createController } from "../lib/controller.mjs";
import { characterControls } from "../lib/character.mjs";
import { buildInput, SYSTEM_PROMPT } from "../lib/attention.mjs";
const event=(time,page="page-a",id="format")=>({version:1,source:"pointer",adapter:"windows-uia",timestamp:time,
  confidence:.85,dwellMs:1000,page:{id:page,title:"同名文档"},region:{id,label:"公式排版",excerpt:"公式居中，说明与公式同页。"}});

test("follow-up preserves a short dialogue and explicit goal after the live pointer lease expires",async()=>{
  let now=10000;const received=[];
  const c=createController({now:()=>now,automatic:false,guide:async(a,q,s,context)=>{received.push({a,q,context});return {text:received.length===1?"你想调整排版，还是理解公式？":"先让公式单独成段，再设置居中。"}}});
  try {
    c.attention(event(now));await c.ask();
    now+=10000;await c.ask({question:"我想调整排版",followup:true});
    assert.equal(received[1].context.view,"previous-selection");
    assert.equal(received[1].context.history[1].text,"你想调整排版，还是理解公式？");
    c.goal("整理课程报告的公式排版");now+=4000;c.attention(event(now));await c.ask();
    assert.equal(received[2].context.goal,"整理课程报告的公式排版");
    assert.deepEqual(received[2].context.history,[]);
    now+=601000;assert.equal(c.state().canFollowUp,false);
    await assert.rejects(()=>c.ask({question:"继续",followup:true}),/过期/);
  }finally{c.close()}
});
test("navigation resets page regions while preserving attributed task dialogue; pause clears it",async()=>{
  let now=10000;const contexts=[];
  const c=createController({now:()=>now,automatic:false,guide:async(_a,_q,_s,x)=>{contexts.push(x);return {text:"一个步骤。"}}});
  try {
    c.attention(event(now));await c.ask();now+=4000;c.attention(event(now,"page-b"));await c.ask();
    assert.equal(contexts[1].history.length,2);assert.equal(contexts[1].history[0].page,"同名文档");assert.deepEqual(contexts[1].recentRegions,[]);
    c.pause(true);c.pause(false);assert.equal(c.state().canFollowUp,false);
    await assert.rejects(()=>c.ask({question:"继续",followup:true}),/可靠/);
  }finally{c.close()}
});
test("prompt distinguishes automatic observation from a user question and bounds context",()=>{
  const input=JSON.parse(buildInput(event(10000),"default",{trigger:"automatic",goal:"整理报告",history:[],view:"live"}));
  assert.equal(input.question,null);assert.equal(input.explicitGoal,"整理报告");
  assert.match(SYSTEM_PROMPT,/关键歧义/);assert.match(SYSTEM_PROMPT,/不要重复问/);assert.match(SYSTEM_PROMPT,/40–80/);
});
test("Harness character controls open one owned window and end it together with observation",async()=>{
  let open=false, opens=0;
  const c=createController({guide:async()=>({text:"ok"})});
  const control=characterControls(c,{open(){if(!open)opens++;open=true},close(){open=false},isOpen(){return open}});
  try {
    await control("open");await control("open");assert.equal(opens,1);
    assert.equal((await control("status")).running,true);
    assert.equal((await control("close")).paused,true);assert.equal(open,false);
    assert.equal((await control("open")).paused,false);
    await assert.rejects(()=>control("unknown"),/未知/);
  }finally{c.close()}
});
