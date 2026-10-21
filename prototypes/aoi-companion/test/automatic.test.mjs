import test from "node:test";
import assert from "node:assert/strict";
import { createController } from "../lib/controller.mjs";
const event=(timestamp,id="paragraph",extra={})=>({version:1,source:"pointer",adapter:"windows-uia",timestamp,
  confidence:.85,dwellMs:1500,page:{title:"Documentation"},region:{id,label:id,excerpt:"This model accepts text."},...extra});
const settle=()=>new Promise(resolve=>setImmediate(resolve));

test("only stable, readable browser attention starts automatic guidance; duplicate heartbeats do not repeat",async()=>{
  let calls=0, now=10000;
  const c=createController({now:()=>now,guide:async()=>{calls++;return {text:"Read the example."}}});
  try {
    c.attention(event(now,"a",{dwellMs:700})); await settle(); assert.equal(calls,0);
    c.attention(event(now,"a",{confidence:.1})); await settle(); assert.equal(calls,0);
    c.attention(event(now,"a",{adapter:undefined})); await settle(); assert.equal(calls,0);
    c.attention(event(now,"a",{region:{id:"a",label:"a",excerpt:""}}));await settle();assert.equal(calls,0);
    c.attention(event(now)); await settle(); assert.equal(calls,1); assert.equal(c.state().reply,"Read the example.");
    now+=16000; c.attention(event(now)); await settle(); assert.equal(calls,1);
    c.attention(event(now,"next")); await settle(); assert.equal(calls,2);
    now+=16000;c.attention(event(now));await settle();assert.equal(calls,2,"revisiting within ten minutes is deduplicated");
  } finally {c.close()}
});
test("a new region waits for the automatic cooldown and manual mode stays usable",async()=>{
  let calls=0,now=10000;
  const c=createController({now:()=>now,guide:async()=>{calls++;return {text:"Next step"}}});
  try {
    c.attention(event(now));await settle();assert.equal(calls,1);
    now+=4000;c.attention(event(now,"next"));await settle();assert.equal(calls,1);
    now+=11000;c.attention(event(now,"next"));await settle();assert.equal(calls,2);
    c.automatic(false);now+=16000;c.attention(event(now,"third"));await settle();assert.equal(calls,2);
    await c.ask();assert.equal(calls,3);
    c.pause(true);assert.equal(c.state().attention,null);assert.throws(()=>c.attention(event(now)),/暂停/);
  }finally {c.close()}
});
test("losing the browser region cancels its response; late clears cannot erase a new region",async()=>{
  let finish,signal;
  const c=createController({now:()=>10000,guide:(_a,_q,s)=>{signal=s;return new Promise(r=>{finish=r})}});
  try {
    c.attention(event(10000));assert.equal(signal.aborted,false);
    c.clear({adapter:"windows-uia",regionId:"paragraph"});assert.equal(signal.aborted,true);
    c.attention(event(10000,"new"));c.clear({adapter:"windows-uia",regionId:"paragraph"});
    assert.equal(c.state().attention.region.id,"new");
    finish({text:"Old page answer"});await settle();assert.equal(c.state().reply,"");
    c.attention(event(10000,"manual",{source:"manual",adapter:undefined}));
    c.clear({adapter:"windows-uia"});assert.equal(c.state().attention.source,"manual");
  }finally{c.close()}
});
test("turning automatic guidance off cancels pending auto work and errors are not retried",async()=>{
  let finish,signal,now=10000;
  const c=createController({now:()=>now,guide:(_a,_q,s)=>{signal=s;return new Promise(r=>{finish=r})}});
  try {c.attention(event(now));c.automatic(false);assert.equal(signal.aborted,true);finish({text:"late"});await settle();assert.equal(c.state().reply,"");}
  finally{c.close()}
  let calls=0;
  const bad=createController({now:()=>now,guide:async()=>{calls++;throw new Error("Bearer private")}});
  try {bad.attention(event(now));await settle();assert.equal(bad.state().phase,"error");assert.ok(!bad.state().error.includes("private"));
    now+=20000;bad.attention(event(now));await settle();assert.equal(calls,1);
  }finally{bad.close()}
});
