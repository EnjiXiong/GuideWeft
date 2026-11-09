import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {chromeAttachArgs,matchingPage} from '../lib/chrome-attachment.mjs';
import {createChromeCarrier,pagesIn} from '../lib/chrome-carrier.mjs';
import {PAGE_STATE,TASK_PAGE_STATE,PAGE_OVERVIEW,PAGE_EVIDENCE,pageObservationScript} from '../lib/chrome-observer.mjs';

test('attachment resolves the configured live profile through the official provider, retaining endpoint compatibility',()=>{
 const args=chromeAttachArgs({cli:'/official/mcp.js',userDataDir:'/profile',endpoint:'ws://127.0.0.1:1/stale'});
 assert.deepEqual(args.slice(0,4),['/official/mcp.js','--auto-connect','--user-data-dir','/profile']);
 assert.ok(!args.includes('--ws-endpoint'));
 assert.ok(chromeAttachArgs({cli:'/official/mcp.js',endpoint:'ws://127.0.0.1:9222/devtools/browser/id'}).includes('--ws-endpoint'));
 for(const config of [{userDataDir:'relative'},{endpoint:'wss://remote.example/path'},{endpoint:'ws://secret@localhost/path'}])assert.throws(()=>chromeAttachArgs({cli:'/official/mcp.js',...config}));
});
test('tab selection uses exact URLs and refuses ambiguous or unrelated pages',()=>{
 const pages=pagesIn('## Pages\n1: https://example.org/ [selected]\n2: https://example.org/work?q=1\n3: https://example.org/work?q=1');
 assert.equal(pages[0].url,'https://example.org/');
 assert.equal(matchingPage(pages,'https://example.org/').id,1);
 assert.equal(matchingPage(pages,'https://example.org/work?q=2'),null);
 assert.throws(()=>matchingPage(pages,'https://example.org/work?q=1'),/多个/);
 pages[2].selected=true;assert.equal(matchingPage(pages,'https://example.org/work?q=1').id,3);
 const titled=pagesIn('4: myPortal | Example (GZ) (https://portal.example/task?q=(draft)) [selected] isolatedContext=test\n5: Other title (https://personal.example/)');
 assert.equal(titled[0].url,'https://portal.example/task?q=(draft)');assert.equal(titled[0].selected,true);
 assert.equal(matchingPage(titled,'https://portal.example/task?q=(draft)').id,4);
});

async function fixture(run){
 const dir=await mkdtemp(join(tmpdir(),'sage-real-tabs-')),config=join(dir,'config.json');
 await writeFile(config,JSON.stringify({cli:'/official/mcp.js',userDataDir:'/profile'}));
 const old=[process.env.SAGE_BROWSER_ATTACHED,process.env.SAGE_CHROME_CONFIG];
 process.env.SAGE_BROWSER_ATTACHED='1';process.env.SAGE_CHROME_CONFIG=config;
 const f={pages:[{id:1,url:'https://personal.example/',selected:true},{id:2,url:'https://portal.example/task'}],calls:[],starts:0,disposed:0,fail:false,race:false,observations:[]};
 const encoded=value=>'```json\n'+JSON.stringify(value)+'\n```';
 const ctx={agentDefaultModel:{currentSelection:()=>({})},agents:{create:async()=>{f.starts++;return {agent:{},dispose:async()=>{f.disposed++;}};}},tools:{execute:async input=>{
  const c=input.calls[0],name=c.name.split('__').at(-1),args=JSON.parse(c.arguments);f.calls.push({name,args});
  if(f.fail){f.fail=false;throw new Error('Connection closed');}
  let text='OK';
  if(name==='list_pages')text=f.pages.map(p=>`${p.id}: Portal (${p.url})${p.selected?' [selected]':''}`).join('\n');
  if(name==='new_page'||name==='navigate_page')throw new Error('Unexpected navigation');
  if(name==='evaluate_script'){
   const page=f.pages.find(p=>p.id===args.pageId),meta={url:f.race?'https://unrelated.example/':page.url,title:'Portal',epoch:1,focused:page.focused??true,visible:true};
   text=encoded((args.function===PAGE_STATE||args.function===TASK_PAGE_STATE)?{...meta,frameDocuments:[],ready:true}:args.function===PAGE_OVERVIEW?{...meta,label:'Overview',text:'Task portal',outline:[]}:args.function===pageObservationScript()?{evidence:[],coverage:{complete:true}}:args.function===PAGE_EVIDENCE?[]:null);
  }
  return {results:[{result:{content:[{type:'text',text}]}}]};
 }}};
 const browser=createChromeCarrier(ctx,dir,{state:()=>({paused:true}),attention:a=>f.observations.push(a)},{NativeToolExecutor:class{},McpClient:{Config:x=>x},createScope:()=>({ctx:{plugin:async()=>{}},dispose:async()=>{}})});
 try{await run(browser,f);}finally{await browser.dispose();for(const [key,v]of [['SAGE_BROWSER_ATTACHED',old[0]],['SAGE_CHROME_CONFIG',old[1]]]){if(v===undefined)delete process.env[key];else process.env[key]=v;}await rm(dir,{recursive:true,force:true});}
}
test('explicit matching task adopts the existing page, preserves tabs and ignores later personal focus',()=>fixture(async(browser,f)=>{
 await browser.open({url:'https://portal.example/task',newTab:true,reuseExisting:true});
 assert.equal(browser.state().connected,true);
 assert.equal(await browser.selected(undefined,true),2);
 assert.deepEqual(f.calls.filter(c=>c.name==='evaluate_script').map(c=>c.args.pageId),[2]);
 assert.ok(!f.calls.some(c=>['new_page','navigate_page','close_page'].includes(c.name)));
 await browser.close();assert.equal(f.disposed,1);assert.equal(f.pages.length,2);
}));
test('a page that navigates during adoption is not accepted as the authorized task',()=>fixture(async(browser,f)=>{
 f.race=true;
 await assert.rejects(browser.open({url:'https://portal.example/task',reuseExisting:true}),e=>e.code==='BROWSER_PAGE_CHANGED');
 assert.equal(browser.state().connected,false);assert.equal(f.observations.length,0);
}));
test('ambiguous existing pages are not replaced with yet another new tab or chosen from emulated focus',()=>fixture(async(browser,f)=>{
 f.pages.push({id:3,url:'https://portal.example/task',focused:true});
 await assert.rejects(browser.open({url:'https://portal.example/task',newTab:true,reuseExisting:true}),e=>e.code==='BROWSER_AMBIGUOUS_PAGE');
 assert.ok(!f.calls.some(c=>['evaluate_script','new_page','navigate_page'].includes(c.name)));
}));
test('closed task never falls back to an older authorized tab',()=>fixture(async(browser,f)=>{
 await browser.open({url:'https://portal.example/task',reuseExisting:true});
 await browser.open({url:'https://personal.example/',reuseExisting:true});
 f.pages=f.pages.filter(p=>p.id!==1);
 await assert.rejects(browser.selected(undefined,true),e=>e.code==='BROWSER_PAGE_MISSING');
}));
test('failed connection is visible and an explicit overview reconnects without replaying navigation',()=>fixture(async(browser,f)=>{
 await browser.open({url:'https://portal.example/task',reuseExisting:true});
 f.fail=true;await assert.rejects(browser.taskPage(),e=>e.code==='BROWSER_UNAVAILABLE');
 assert.equal(browser.state().connected,false);assert.match(browser.state().error,/重新指导/);
 await browser.overview();assert.equal(browser.state().connected,true);assert.equal(f.starts,2);assert.equal(f.disposed,1);assert.equal(f.observations.length,1);
 assert.ok(!f.calls.some(c=>['new_page','navigate_page'].includes(c.name)));
}));
test('initial connection failure does not claim connection and can retry an existing page',()=>fixture(async(browser,f)=>{
 f.fail=true;
 await assert.rejects(browser.open({url:'https://portal.example/task',reuseExisting:true}),e=>e.code==='BROWSER_UNAVAILABLE');
 assert.equal(browser.state().connected,false);
 await browser.overview();assert.equal(browser.state().connected,true);assert.equal(f.starts,2);
}));

test('a closed task reports disconnection and explicit observation adopts a unique replacement at the original URL',()=>fixture(async(browser,f)=>{
 await browser.open({url:'https://portal.example/task',reuseExisting:true});
 f.pages=f.pages.filter(page=>page.id!==2);
 f.pages.push({id:7,url:'https://portal.example/task'});
 await assert.rejects(browser.taskPage(),error=>error.code==='BROWSER_PAGE_MISSING');
 assert.equal(browser.state().connected,false);
 assert.match(browser.state().error,/任务标签页已关闭/);
 await browser.overview();
 assert.equal(await browser.selected(),7);
 assert.equal(browser.state().connected,true);
 assert.equal(f.observations.length,1);
 assert.ok(!f.calls.some(call=>['new_page','navigate_page'].includes(call.name)));
}));
test('missing or ambiguous replacement tabs stay disconnected without adopting unrelated tabs',()=>fixture(async(browser,f)=>{
 await browser.open({url:'https://portal.example/task',reuseExisting:true});
 f.pages=f.pages.filter(page=>page.id!==2);
 await assert.rejects(browser.taskPage(),error=>error.code==='BROWSER_PAGE_MISSING');
 await assert.rejects(browser.overview(),error=>error.code==='BROWSER_PAGE_MISSING');
 assert.equal(browser.state().connected,false);
 assert.match(browser.state().error,/原任务页面已关闭/);
 f.pages.push({id:7,url:'https://portal.example/task'},{id:8,url:'https://portal.example/task'});
 await assert.rejects(browser.overview(),error=>error.code==='BROWSER_AMBIGUOUS_PAGE');
 assert.equal(browser.state().connected,false);
 assert.match(browser.state().error,/多个标签页/);
 assert.equal(f.observations.length,0);
 assert.ok(!f.calls.some(call=>['new_page','navigate_page'].includes(call.name)));
}));
