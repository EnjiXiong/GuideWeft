import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,mkdir,stat,rm} from 'node:fs/promises';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {tmpdir} from 'node:os';
import {join,dirname} from 'node:path';
import {chromeAttachArgs,chromeTransportArgs,matchingPage} from '../lib/chrome-attachment.mjs';
import {createChromeCarrier,pagesIn} from '../lib/chrome-carrier.mjs';
import {BROWSER_INSPECTION} from '../lib/browser-inspection.mjs';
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

async function fixture(run,{attachment={}}={}){
 const dir=await mkdtemp(join(tmpdir(),'sage-real-tabs-')),config=join(dir,'config.json');
 await writeFile(config,JSON.stringify({cli:'/official/mcp.js',userDataDir:'/profile',...attachment}));
 const old=[process.env.SAGE_BROWSER_ATTACHED,process.env.SAGE_CHROME_CONFIG];
 process.env.SAGE_BROWSER_ATTACHED='1';process.env.SAGE_CHROME_CONFIG=config;
 const f={pages:[{id:1,url:'https://personal.example/',selected:true},{id:2,url:'https://portal.example/task'}],calls:[],starts:0,disposed:0,fail:false,race:false,observations:[],transports:[],startupError:null,toolError:null,hidden:false,frameDocuments:[],onInspection:()=>{}};
 const encoded=value=>'```json\n'+JSON.stringify(value)+'\n```';
 const ctx={agentDefaultModel:{currentSelection:()=>({})},agents:{create:async()=>{f.starts++;return {agent:{},dispose:async()=>{f.disposed++;}};}},tools:{execute:async input=>{
  const c=input.calls[0],name=c.name.split('__').at(-1),args=JSON.parse(c.arguments);f.calls.push({name,args});
  if(f.fail){f.fail=false;throw new Error('Connection closed');}
  if(f.toolError)return {results:[{result:{isError:true,content:[{type:'text',text:f.toolError}]}}]};
  let text='OK';
  if(name==='list_pages')text=f.pages.map(p=>`${p.id}: Portal (${p.url})${p.selected?' [selected]':''}`).join('\n');
  if(name==='new_page'||name==='navigate_page')throw new Error('Unexpected navigation');
  if(name==='evaluate_script'){
   const page=f.pages.find(p=>p.id===args.pageId),meta={url:f.race?'https://unrelated.example/':page.url,title:'Portal',epoch:1,focused:page.focused??true,visible:!f.hidden};
   if(args.function===BROWSER_INSPECTION){
    text=encoded({pageURL:meta.url,epoch:meta.epoch,route:'/task',controls:[{label:'Add matter',tag:'button'}],handlers:[]});f.onInspection();
   }else text=encoded((args.function===PAGE_STATE||args.function===TASK_PAGE_STATE)?{...meta,frameDocuments:f.frameDocuments,ready:true}:args.function===PAGE_OVERVIEW?{...meta,label:'Overview',text:'Task portal',outline:[]}:args.function===pageObservationScript()?{evidence:[],coverage:{complete:true}}:args.function===PAGE_EVIDENCE?[]:null);
  }
  return {results:[{result:{content:[{type:'text',text}]}}]};
 }}};
 const browser=createChromeCarrier(ctx,dir,{state:()=>({paused:true}),attention:a=>f.observations.push(a)},{NativeToolExecutor:class{},McpClient:{Config:x=>x},createScope:()=>({ctx:{plugin:async(_plugin,config)=>{f.transports.push(config);if(f.startupError)throw f.startupError;}},dispose:async()=>{}})});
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


test('broker transport uses only the local shim while upstream and legacy arguments retain their meaning',()=>{
 const config={cli:'/official/mcp.js',userDataDir:'/profile',brokerSocket:'/run/user/1000/sage.sock'};
 assert.deepEqual(chromeTransportArgs(config,'/sage'),['/sage/scripts/chrome-broker-shim.mjs','--socket','/run/user/1000/sage.sock']);
 assert.deepEqual(chromeAttachArgs(config).slice(0,4),['/official/mcp.js','--auto-connect','--user-data-dir','/profile']);
 const {brokerSocket,...legacy}=config;
 assert.deepEqual(chromeTransportArgs(legacy,'/sage'),chromeAttachArgs(legacy));
 assert.deepEqual(chromeTransportArgs({brokerSocket},'/sage'),['/sage/scripts/chrome-broker-shim.mjs','--socket',brokerSocket]);
 for(const invalid of ['',null,12,'relative.sock','C:/broker.sock','http://localhost:1234','/','/tmp/socket/','/tmp/line\n.sock','/tmp/nul\0.sock']){
  assert.throws(()=>chromeTransportArgs({...config,brokerSocket:invalid},'/sage'),e=>e.code==='BROWSER_BROKER_CONFIG');
 }
});

test('broker startup failures report busy or unavailable and retry only the configured local service',()=>fixture(async(browser,f)=>{
 for(const [prefix,code] of [['SAGE_CHROME_BROKER_BUSY','BROWSER_BROKER_BUSY'],['SAGE_CHROME_BROKER_UNAVAILABLE','BROWSER_BROKER_UNAVAILABLE']]){
  f.startupError=new Error(prefix+': local service failed');
  await assert.rejects(browser.open({url:'https://portal.example/task',reuseExisting:true}),e=>e.code===code);
  assert.equal(browser.state().connected,false);
  assert.match(browser.state().error,/连接服务/);assert.doesNotMatch(browser.state().error,/允许|Allow|解锁/);
 }
 assert.equal(f.calls.length,0);
 f.startupError=null;await browser.overview();assert.equal(browser.state().connected,true);
 assert.equal(f.transports.length,3);
 for(const config of f.transports){
  assert.equal(config.command,process.execPath);assert.equal(config.transport,'stdio');
  assert.deepEqual(config.args,[join(config.cwd,'scripts/chrome-broker-shim.mjs'),'--socket','/tmp/sage-test.sock']);
  assert.equal(config.reconnect.enabled,false);assert.ok(!config.args.includes('/official/mcp.js'));
 }
},{attachment:{brokerSocket:'/tmp/sage-test.sock'}}));

test('broker disconnect and upstream errors never become Chrome permission advice or direct fallback',()=>fixture(async(browser,f)=>{
 await browser.open({url:'https://portal.example/task',reuseExisting:true});
 for(const [prefix,code] of [['SAGE_CHROME_BROKER_BUSY','BROWSER_BROKER_BUSY'],['SAGE_CHROME_BROKER_UPSTREAM_UNAVAILABLE','BROWSER_BROKER_UNAVAILABLE'],['SAGE_CHROME_BROKER_UNCERTAIN','BROWSER_BROKER_UNCERTAIN']]){
  f.toolError=prefix;
  await assert.rejects(browser.taskPage(),e=>e.code===code);
  assert.equal(browser.state().connected,false);assert.doesNotMatch(browser.state().error,/允许|Allow|解锁/);
  if(prefix.endsWith('UNCERTAIN'))assert.match(browser.state().error,/结果尚未确认.*不要重复操作/);
  f.toolError=null;await browser.overview();
 }
 f.fail=true;await assert.rejects(browser.taskPage(),e=>e.code==='BROWSER_BROKER_UNAVAILABLE');
 assert.match(browser.state().error,/连接服务/);assert.doesNotMatch(browser.state().error,/允许|Allow/);
 assert.ok(f.transports.every(config=>config.args[0].endsWith('/scripts/chrome-broker-shim.mjs')));
 assert.ok(!f.calls.some(call=>['new_page','navigate_page','click','fill'].includes(call.name)));
},{attachment:{brokerSocket:'/tmp/sage-test.sock'}}));

test('configuration records an explicit private socket without changing Chrome settings and remains legacy-compatible',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'sage-broker-config-'));
 try{
  const marker=join(dir,'profile','DevToolsActivePort'),output=join(dir,'private','chrome.json');
  const cli=join(dir,'packages/experimental/browser-use-chrome-devtools-mcp/node_modules/chrome-devtools-mcp/build/src/bin/chrome-devtools-mcp.js');
  await mkdir(dirname(cli),{recursive:true});await writeFile(cli,'');
  await mkdir(dirname(marker),{recursive:true});await writeFile(marker,'9222\n/devtools/browser/test-id\n');
  const env={...process.env,SAGE_HARNESS_SOURCE:dir,SAGE_CHROME_CONFIG:output,SAGE_CHROME_PORT_FILE:marker};
  delete env.SAGE_CHROME_BROKER_SOCKET;
  const script=new URL('../scripts/configure-attached-chrome.mjs',import.meta.url).pathname;
  const run=promisify(execFile);
  await run(process.execPath,[script],{env});
  assert.equal(JSON.parse(await readFile(output,'utf8')).brokerSocket,undefined);
  const socket=join(dir,'broker.sock');
  const result=await run(process.execPath,[script],{env:{...env,SAGE_CHROME_BROKER_SOCKET:socket}});
  const written=await readFile(output,'utf8'),config=JSON.parse(written);
  assert.equal(config.brokerSocket,socket);assert.equal(config.cli,cli);
  assert.equal(config.userDataDir,dirname(marker));assert.equal((await stat(output)).mode&0o777,0o600);
  assert.doesNotMatch(result.stdout,/Allow|允许/);
  await assert.rejects(run(process.execPath,[script],{env:{...env,SAGE_CHROME_BROKER_SOCKET:'relative.sock'}}));
  assert.equal(await readFile(output,'utf8'),written);
  assert.equal(await readFile(marker,'utf8'),'9222\n/devtools/browser/test-id\n');
 }finally{await rm(dir,{recursive:true,force:true});}
});


test('invalid explicit broker configuration cannot create a direct Chrome connection',()=>fixture(async(browser,f)=>{
 await assert.rejects(browser.open({url:'https://portal.example/task',reuseExisting:true}),e=>e.code==='BROWSER_BROKER_CONFIG');
 assert.equal(f.starts,0);assert.equal(f.transports.length,0);assert.equal(f.calls.length,0);
 assert.equal(browser.state().connected,false);assert.match(browser.state().error,/Unix socket/);
 assert.doesNotMatch(browser.state().error,/允许|Allow/);
},{attachment:{brokerSocket:'relative.sock'}}));


test('inspection reads only its already-bound task with fixed code and does not publish model evidence',()=>fixture(async(browser,f)=>{
 await assert.rejects(browser.inspection(),e=>e.code==='BROWSER_INSPECTION_UNAVAILABLE');
 assert.equal(f.starts,0);assert.equal(f.calls.length,0);
 await browser.open({url:'https://portal.example/task',reuseExisting:true});f.calls.length=0;
 const result=await browser.inspection();
 assert.equal(result.route,'/task');assert.equal(result.controls[0].label,'Add matter');
 assert.equal(f.starts,1);assert.equal(f.observations.length,0);
 assert.deepEqual(f.calls.map(call=>call.name),['list_pages','evaluate_script','evaluate_script','evaluate_script']);
 assert.deepEqual(f.calls.slice(1).map(call=>call.args.function),[TASK_PAGE_STATE,BROWSER_INSPECTION,TASK_PAGE_STATE]);
 assert.ok(f.calls.slice(1).every(call=>call.args.pageId===2));
}));

test('inspection does not reconnect, follow another tab, or inspect hidden or changing pages',()=>fixture(async(browser,f)=>{
 await browser.open({url:'https://portal.example/task',reuseExisting:true});f.calls.length=0;
 f.hidden=true;await assert.rejects(browser.inspection(),e=>e.code==='BROWSER_INSPECTION_HIDDEN');
 assert.ok(!f.calls.some(call=>call.args.function===BROWSER_INSPECTION));
 f.hidden=false;f.calls.length=0;
 f.onInspection=()=>{f.frameDocuments=[[1,2,'https://portal.example/other-document',2]];};
 await assert.rejects(browser.inspection(),e=>e.code==='PAGE_LOADING');
 f.onInspection=()=>{};f.calls.length=0;
 browser.setBusy(true);await assert.rejects(browser.inspection(),e=>e.code==='EXECUTION_BUSY');assert.equal(f.calls.length,0);browser.setBusy(false);
 const abort=new AbortController();abort.abort();await assert.rejects(browser.inspection({signal:abort.signal}),{name:'AbortError'});assert.equal(f.calls.length,0);
 f.fail=true;await assert.rejects(browser.taskPage(),e=>e.code==='BROWSER_UNAVAILABLE');f.calls.length=0;
 await assert.rejects(browser.inspection(),e=>e.code==='BROWSER_INSPECTION_UNAVAILABLE');assert.equal(f.starts,1);assert.equal(f.calls.length,0);
}));

test('inspection refuses a closed bound tab rather than adopting a personal page',()=>fixture(async(browser,f)=>{
 await browser.open({url:'https://portal.example/task',reuseExisting:true});f.calls.length=0;
 f.pages=f.pages.filter(page=>page.id!==2);
 await assert.rejects(browser.inspection(),e=>e.code==='BROWSER_PAGE_MISSING');
 assert.deepEqual(f.calls.map(call=>call.name),['list_pages']);assert.equal(f.starts,1);
}));
