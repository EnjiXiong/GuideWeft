import test from 'node:test';import assert from 'node:assert/strict';
import {createIntention} from '../lib/intention.mjs';
import {validateGuidance} from '../lib/guidance.mjs';
import {createChromePolicy} from '../lib/chrome-policy.mjs';
import {PAGE_STATE} from '../lib/chrome-observer.mjs';
const decision={mode:'reference',revision:3},selection={page:{id:'p',evidence:[{id:'p0',label:'Streaming',text:'Set stream true',url:'https://example.org/docs#streaming'}]},region:{id:'r',label:'Docs',excerpt:'API guide'}};
const reply={status:'ready',summary:'设置 stream 为 true；对应说明在 Streaming 小节。',mode:'reference',sourceIds:['p0'],nextStep:null,clarification:null,missing:[]};
test('manual intention survives passive context but explicit request can correct it',()=>{const i=createIntention();i.select('steps');assert.equal(i.decide({automatic:true,goal:'解释一下'}).mode,'steps');assert.equal(i.decide({question:'只想理解这个概念，解释一下'}).mode,'concept');assert.equal(i.state().manualModeLocked,true);assert.equal(i.decide().executionAuthorized,false);});
test('grounded references are derived from evidence; invented source ids are rejected',()=>{assert.equal(validateGuidance(reply,{selection,decision}).references[0].url,selection.page.evidence[0].url);assert.throws(()=>validateGuidance({...reply,sourceIds:['invented']},{selection,decision}));assert.throws(()=>validateGuidance({...reply,mode:'steps'},{selection,decision}));assert.throws(()=>validateGuidance({...reply,status:'clarification_needed'},{selection,decision}));});
function fixture(metaExtra={}){const page={url:'https://example.org/form',title:'Form',epoch:1};const meta={tag:'INPUT',type:'text',name:'Applicant',label:'Applicant',pageUrl:page.url,value:'',...metaExtra};let previews=0,writes=0,approvals=0;const encoded=v=>'```json\n'+JSON.stringify(v)+'\n```';const browser={selected:async()=>1,call:async(name,args)=>{if(name==='take_snapshot')return 'uid=1_0 RootWebArea "Form"\n uid=1_1 textbox "Applicant"';if(name==='evaluate_script'){if(args.function===PAGE_STATE)return encoded(page);if(args.function.includes('eventsDispatched:0')){previews++;return encoded({verified:true});}return encoded(meta);}writes++;return 'OK';}};const policy=createChromePolicy({browser,signal:new AbortController().signal,fillOnly:true,facts:[{id:'f0',field:'Applicant',value:'SAGE Test'}],approve:async()=>{approvals++;}});return {policy,meta,browser,counts:()=>({previews,writes,approvals})};}
test('known facts permit local preview; unknown or mismatched values cannot be written',async()=>{const f=fixture();let read=await f.policy.run('sage_web_read');await assert.rejects(f.policy.run('sage_web_fill',{observation:read.observation,target:'1_1',value:'Invented',factId:'f0'}),/已知值/);const result=await f.policy.run('sage_web_fill',{observation:read.observation,target:'1_1',value:'SAGE Test',factId:'f0'});assert.equal(result.preview,true);assert.deepEqual(f.counts(),{previews:1,writes:0,approvals:0});});
test('existing values are not overwritten',async()=>{const f=fixture({value:'Existing'}),r=await f.policy.run('sage_web_read');await assert.rejects(f.policy.run('sage_web_fill',{observation:r.observation,target:'1_1',value:'SAGE Test',factId:'f0'}),/已有值/);assert.equal(f.counts().previews,0);});
for(const label of ['Submit application','Save draft','申请','Proceed'])test('fill-only blocks '+label+' before approval or writes',async()=>{const f=fixture({tag:'BUTTON',type:'button',label}),r=await f.policy.run('sage_web_read');await assert.rejects(f.policy.run('sage_web_click',{observation:r.observation,target:'1_1'}));assert.deepEqual(f.counts(),{previews:0,writes:0,approvals:0});});
test('same-origin embedded field can be previewed but cross-origin cannot',async()=>{const f=fixture({pageUrl:'https://example.org/embedded'}),r=await f.policy.run('sage_web_read');await f.policy.run('sage_web_fill',{observation:r.observation,target:'1_1',value:'SAGE Test',factId:'f0'});const other=fixture({pageUrl:'https://other.example/form'}),o=await other.policy.run('sage_web_read');await assert.rejects(other.policy.run('sage_web_fill',{observation:o.observation,target:'1_1',value:'SAGE Test',factId:'f0'}),/跨域/);});
test('an observed select label maps to its exact option value',async()=>{const f=fixture({tag:'SELECT',type:'select-one',options:[{value:'internal',label:'SAGE Test'}]}),r=await f.policy.run('sage_web_read');await f.policy.run('sage_web_fill',{observation:r.observation,target:'1_1',value:'SAGE Test',factId:'f0'});assert.equal(f.counts().previews,1);});
test('attached carrier never follows focus into older or personal tabs',async()=>{
 const {createChromeCarrier}=await import('../lib/chrome-carrier.mjs');
 const {mkdtemp,writeFile,rm}=await import('node:fs/promises');const {tmpdir}=await import('node:os');const {join}=await import('node:path');
 const dir=await mkdtemp(join(tmpdir(),'sage-tab-test-')),config=join(dir,'config.json');await writeFile(config,JSON.stringify({endpoint:'ws://127.0.0.1:9222/devtools/browser/test',cli:'/test/official-mcp.js'}));
 const old={attached:process.env.SAGE_BROWSER_ATTACHED,config:process.env.SAGE_CHROME_CONFIG};process.env.SAGE_BROWSER_ATTACHED='1';process.env.SAGE_CHROME_CONFIG=config;
 let count=1;const evaluated=[];const pageList=()=>Array.from({length:count},(_,i)=>`${i+1}: https://example.org/${i+1}${i===0?' [selected]':''}`).join('\n');
 const ctx={agentDefaultModel:{currentSelection:()=>({})},agents:{create:async()=>({agent:{},dispose:async()=>{}})},tools:{execute:async input=>{
  const c=input.calls[0],args=JSON.parse(c.arguments);let text='OK';
  if(c.name.endsWith('__new_page')){count++;text=pageList();}
  if(c.name.endsWith('__list_pages'))text=pageList();
  if(c.name.endsWith('__evaluate_script')){evaluated.push(args.pageId);text='```json\n'+JSON.stringify({url:'https://example.org/'+args.pageId,title:'Test',epoch:1,focused:args.pageId===2,visible:true})+'\n```';}
  return {results:[{result:{content:[{type:'text',text}]}}]};
 }}};
 const browser=createChromeCarrier(ctx,dir,{state:()=>({paused:true})},{NativeToolExecutor:class{},McpClient:{Config:x=>x},createScope:()=>({ctx:{plugin:async()=>{}},dispose:async()=>{}})});
 try{await browser.open({url:'https://example.org/one'});await browser.open({url:'https://example.org/two',newTab:true});evaluated.length=0;assert.equal(await browser.selected(undefined,true),3);assert.deepEqual(evaluated,[]);}finally{await browser.dispose();if(old.attached===undefined)delete process.env.SAGE_BROWSER_ATTACHED;else process.env.SAGE_BROWSER_ATTACHED=old.attached;if(old.config===undefined)delete process.env.SAGE_CHROME_CONFIG;else process.env.SAGE_CHROME_CONFIG=old.config;await rm(dir,{recursive:true,force:true});}
});
test('missing finish gets one read-only repair; a clarification can resume and Stop invalidates it',async()=>{
 const {createLinuxExecutor}=await import('../lib/linux-executor.mjs');const f=fixture();let creates=0,repairs=0,lastTask='';
 Object.assign(f.browser,{state:()=>({connected:true}),setBusy(){},settle:async()=>{}});
 const ctx={agentDefaultModel:{currentSelection:()=>({provider:'deepseek-official',model:'test'})},agents:{create:async options=>{
  creates++;const tools=new Map();let input,round=0;
  const agent={id:'test',cancel(){},followup(m){const t=m.content.find(c=>c.type==='text').text;try{input=JSON.parse(t);lastTask=input.task;}catch{repairs++;}},whenIdle:async()=>{
   if(++round===1)return;
   await assert.rejects(tools.get('sage_web_fill').execute({}, {signal:new AbortController().signal}),/收尾阶段/);
   await tools.get('sage_web_finish').execute({observation:input.initialObservation.observation,status:'needs_user',summary:'申请类型是哪一种？'},{signal:new AbortController().signal});
  }};
  options.setup({tools:{restrict(){},setExecutor(){},guard(){},register(t){tools.set(t.name,t);}},systemPrompt:{section(){},suppressRuntimeContext(){}},on(){}},agent);return {agent,dispose:async()=>{}};
 }}};
 const executor=createLinuxExecutor(ctx,'/missing',f.browser,{execution(){}},{NativeToolExecutor:class{}});
 const wait=async()=>{for(let i=0;i<100&&executor.state().busy;i++)await new Promise(r=>setTimeout(r,2));assert.equal(executor.state().busy,false);};
 executor.start({task:'准备申请，其他留空'});await wait();assert.equal(repairs,1);assert.equal(executor.state().phase,'needs_user');
 executor.resume({id:executor.state().id,answer:'新账号'});await wait();assert.equal(creates,2);assert.match(lastTask,/用户补充：新账号/);
 const id=executor.state().id;executor.stop();assert.throws(()=>executor.resume({id,answer:'继续'}),/过期/);await executor.close();
});
