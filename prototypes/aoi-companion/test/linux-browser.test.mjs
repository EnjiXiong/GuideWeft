import test from 'node:test';
import assert from 'node:assert/strict';
import {createChromePolicy} from '../lib/chrome-policy.mjs';
import {createController} from '../lib/controller.mjs';
import {createLinuxExecutor} from '../lib/linux-executor.mjs';
import {createChromeCarrier} from '../lib/chrome-carrier.mjs';
import {PAGE_STATE} from '../lib/chrome-observer.mjs';

const evaluated=value=>'Script returned:\n```json\n'+JSON.stringify(value)+'\n```';
function fixture({approve=async()=>{}}={}){
 const abort=new AbortController();
 const data={url:'https://example.org/form',title:'Practice',epoch:1,focused:true,visible:true};
 const meta={tag:'INPUT',type:'text',name:'project',label:'Project title',role:'',formMethod:'post',formAction:data.url,pageUrl:data.url,focused:true};
 const writes=[];let snapshot='uid=1_0 RootWebArea "Practice"\n  uid=1_1 textbox "Project title"';
 const browser={selected:async()=>1,call:async(name,args)=>{
  if(name==='evaluate_script')return evaluated(args.function===PAGE_STATE?data:meta);
  if(name==='take_snapshot')return snapshot;
  writes.push({name,args});return 'OK';
 }};
 const published=[];
 const policy=createChromePolicy({browser,signal:abort.signal,approve,publish:p=>published.push(p)});
 return {policy,data,meta,writes,abort,published,browser,setSnapshot:s=>snapshot=s};
}
test('ordinary form input requires exact approval, then returns fresh evidence',async()=>{
 let pending;const f=fixture({approve:async value=>{pending=value;assert.equal(f.writes.length,0);}});
 const read=await f.policy.run('sage_web_read');
 const result=await f.policy.run('sage_web_fill',{observation:read.observation,target:'1_1',value:'SAGE demo'});
 assert.equal(pending.value,'SAGE demo');assert.equal(f.writes.length,1);
 assert.notEqual(result.verifiedObservation.observation,read.observation);
 await assert.rejects(f.policy.run('sage_web_fill',{observation:read.observation,target:'1_1',value:'stale'}),/过期/);
});
test('navigation or changed controls during confirmation cannot authorize a write',async()=>{
 const f=fixture({approve:async()=>{f.data.epoch++;}});
 const read=await f.policy.run('sage_web_read');
 await assert.rejects(f.policy.run('sage_web_fill',{observation:read.observation,target:'1_1',value:'x'}),/改变/);
 assert.equal(f.writes.length,0);
});
test('cancel during confirmation dispatches no write',async()=>{
 const f=fixture({approve:async()=>{f.abort.abort();}});
 const read=await f.policy.run('sage_web_read');
 await assert.rejects(f.policy.run('sage_web_fill',{observation:read.observation,target:'1_1',value:'x'}));
 assert.equal(f.writes.length,0);
});
test('uncertain write locks subsequent mutations, including retries',async()=>{
 const f=fixture();const call=f.browser.call;
 f.browser.call=async(name,args)=>{if(name==='fill'){f.writes.push(name);throw new Error('connection lost after dispatch');}return call(name,args);};
 const read=await f.policy.run('sage_web_read');
 await assert.rejects(f.policy.run('sage_web_fill',{observation:read.observation,target:'1_1',value:'x'}),/结果尚未确认/);
 const fresh=await f.policy.run('sage_web_read');
 await assert.rejects(f.policy.run('sage_web_fill',{observation:fresh.observation,target:'1_1',value:'x'}),/只允许读取/);
 assert.equal(f.writes.length,1);
});
test('sensitive fields never reach approval or browser writes',async()=>{
 let approvals=0;const f=fixture({approve:async()=>{approvals++;}});f.meta.type='password';
 const read=await f.policy.run('sage_web_read');
 await assert.rejects(f.policy.run('sage_web_fill',{observation:read.observation,target:'1_1',value:'x'}),/密码/);
 assert.equal(approvals,0);assert.equal(f.writes.length,0);
});
test('Chrome pointer guidance retains completed text after departure and never starts during execution',async()=>{
 let calls=0;const c=createController({guide:async()=>{calls++;return {text:'选择项目后再填写资源要求。'};}});
 const event={version:1,source:'pointer',adapter:'chrome-cdp',timestamp:Date.now(),confidence:.85,dwellMs:1800,page:{title:'Practice'},region:{id:'resources',label:'Resources',excerpt:'Choose a project before selecting resources.'}};
 try{
  c.attention(event);await new Promise(r=>setImmediate(r));assert.equal(calls,1);
  c.clear({adapter:'chrome-cdp'});assert.equal(c.state().reply,'选择项目后再填写资源要求。');
  c.execution(true);c.attention({...event,timestamp:Date.now(),region:{...event.region,id:'other'}});assert.equal(calls,1);
 }finally{c.close();}
});
test('carrier guard rejects unissued calls even from its own agent',async()=>{
 let guard,agent;const ctx={agentDefaultModel:{currentSelection:()=>({})},agents:{create:async options=>{
  agent={};options.setup({tools:{restrict(){},setExecutor(){},guard(g){guard=g;}}},agent);return {agent,dispose:async()=>{}};
 }},tools:{execute:async input=>{
  const call=input.calls[0];assert.equal(guard({agent:input.agent,callId:call.id,name:call.name}),undefined);
  assert.ok(guard({agent,callId:'forged',name:call.name}));
  assert.ok(guard({agent:{},callId:call.id,name:call.name}));
  return {results:[{result:{isError:false,content:[{type:'text',text:'1: about:blank [selected]'}]}}]};
 }}};
 const carrier=createChromeCarrier(ctx,'/tmp',{state:()=>({paused:true})},{NativeToolExecutor:class{}});
 try{assert.equal(await carrier.selected(),1);}finally{await carrier.dispose();}
});
test('delegation advertises only SAGE tools and rejects raw MCP or unrelated agents',async()=>{
 const f=fixture();let executor,guard,agent;
 const ctx={agentDefaultModel:{currentSelection:()=>({provider:'deepseek-official',model:'deepseek-flash'})},agents:{create:async options=>{
  agent={id:'owned',followup(){},whenIdle:async()=>{},cancel(){}};
  options.setup({tools:{restrict(){},setExecutor(e){executor=e;},guard(g){guard=g;},register(){}},systemPrompt:{section(){},suppressRuntimeContext(){}},on(){}},agent);
  return {agent,dispose:async()=>{}};
 }}};
 Object.assign(f.browser,{state:()=>({connected:true}),setBusy(){},settle:async()=>{}});
 const run=createLinuxExecutor(ctx,'/missing',f.browser,{execution(){}},{NativeToolExecutor:class{describe(tools){return tools;} execute(){}}});
 run.start({task:'Read the project form'});
 for(let i=0;i<30&&!guard;i++)await new Promise(r=>setTimeout(r,5));
 assert.ok(guard);assert.deepEqual(executor.describe([{name:'sage_web_read'},{name:'mcp__chrome-devtools-mcp__evaluate_script'},{name:'bash'}]),[{name:'sage_web_read'}]);
 assert.ok(guard({agent,name:'mcp__chrome-devtools-mcp__evaluate_script'}));assert.ok(guard({agent:{},name:'sage_web_read'}));
 await run.close();
});
