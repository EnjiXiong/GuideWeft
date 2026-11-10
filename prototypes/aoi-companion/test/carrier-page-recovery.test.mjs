import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createChromeCarrier} from '../lib/chrome-carrier.mjs';

async function fixture(run){
 const dir=await mkdtemp(join(tmpdir(),'sage-carrier-recovery-'));
 const previous={attached:process.env.SAGE_BROWSER_ATTACHED,config:process.env.SAGE_CHROME_CONFIG};
 await writeFile(join(dir,'config.json'),JSON.stringify({brokerSocket:join(dir,'broker.sock')}));
 process.env.SAGE_BROWSER_ATTACHED='1';process.env.SAGE_CHROME_CONFIG=join(dir,'config.json');
 let pages=[{id:1,url:'https://example.test/application',selected:true}],listFailure=false,clears=0;
 const calls=[],state={paused:false};
 const meta={url:'https://example.test/application',epoch:1,title:'Application',outline:['Details'],label:'Details',text:'Continue application',ready:true,frameDocuments:[],evidence:[{id:'p0',kind:'heading',label:'Details',text:'Continue application',anchor:'main'}]};
 const ctx={agentDefaultModel:{currentSelection:()=>({})},agents:{create:async()=>({agent:{},dispose:async()=>{}})},tools:{execute:async({calls:batch})=>{
  const c=batch[0],name=c.name.split('__').at(-1),args=JSON.parse(c.arguments);calls.push({name,args});let text='';
  if(name==='list_pages'){if(listFailure)throw Error('read failed');text=pages.map(p=>p.id+': '+p.url+(p.selected?' [selected]':'')).join('\n');}
  else if(name==='select_page')assert.ok(pages.some(p=>p.id===args.pageId));
  else if(name==='evaluate_script'){
   assert.ok(pages.some(p=>p.id===args.pageId),'no evaluation may target a closed page');
   const clear=args.function.includes('"clear":true');if(clear)clears++;
   text='```json\n'+JSON.stringify(clear?{cleared:true}:meta)+'\n```';
  }else throw Error('Unexpected browser operation '+name);
  return {results:[{result:{content:[{type:'text',text}]}}]};
 }}};
 const controller={state:()=>state,attention:a=>{state.attention=a;},clear:()=>{}};
 const carrier=createChromeCarrier(ctx,dir,controller,{NativeToolExecutor:class{},McpClient:{Config:x=>x},createScope:()=>({ctx:{plugin:async()=>{}},dispose:async()=>{}})});
 try{
  await carrier.open({url:meta.url,reuseExisting:true});await carrier.overview();
  await carrier.taskCue({pageId:state.attention.page.id,targetId:'p0'});
  await run({carrier,calls,replace:p=>{pages=p;},failList:()=>{listFailure=true;},clears:()=>clears});
 }finally{await carrier.dispose();for(const [key,v]of [['SAGE_BROWSER_ATTACHED',previous.attached],['SAGE_CHROME_CONFIG',previous.config]])if(v===undefined)delete process.env[key];else process.env[key]=v;await rm(dir,{recursive:true,force:true});}
}

test('closed login tab cleanup sends no JavaScript, then adopts the exact original task URL',()=>fixture(async({carrier,calls,replace})=>{
 replace([{id:2,url:'https://example.test/application',selected:true}]);const before=calls.length;
 await carrier.clearTaskCue();assert.deepEqual(calls.slice(before).map(c=>c.name),['list_pages']);
 await carrier.overview();assert.equal(await carrier.selected(),2);assert.equal(carrier.state().connected,true);
}));
test('cue removal still runs for a live target and cannot select a different record',()=>fixture(async({carrier,calls,replace})=>{
 const before=calls.length;await carrier.clearTaskCue();assert.deepEqual(calls.slice(before).map(c=>c.name),['list_pages','evaluate_script']);
 replace([{id:3,url:'https://example.test/other-record',selected:true}]);await assert.rejects(carrier.selected(),{code:'BROWSER_PAGE_MISSING'});
}));
test('failed page-list read does not dispatch speculative cleanup',()=>fixture(async({carrier,calls,failList})=>{
 failList();const before=calls.length;await assert.rejects(carrier.clearTaskCue());assert.deepEqual(calls.slice(before).map(c=>c.name),['list_pages']);
}));
test('replacement tabs with an ambiguous exact address remain unbound',()=>fixture(async({carrier,replace})=>{
 replace([{id:2,url:'https://example.test/application'},{id:3,url:'https://example.test/application'}]);await assert.rejects(carrier.overview(),{code:'BROWSER_AMBIGUOUS_PAGE'});
}));
