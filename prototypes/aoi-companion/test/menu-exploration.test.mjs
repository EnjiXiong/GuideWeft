import test from 'node:test';
import assert from 'node:assert/strict';
import {createChromeCarrier} from '../lib/chrome-carrier.mjs';
import {PAGE_STATE, TASK_PAGE_STATE, PAGE_OVERVIEW, pageObservationScript} from '../lib/chrome-observer.mjs';

async function fixture(run) {
  const previous = process.env.SAGE_BROWSER_ATTACHED;
  delete process.env.SAGE_BROWSER_ATTACHED;
  const page = {url:'https://example.org/tasks', epoch:1, title:'Tasks'};
  const calls = [], observations = [];
  const f = {calls, observations, count:0, onMenu:()=>{}, frameDocuments:[], ready:true, onDocumentRead:()=>{}};
  const controller = {state:()=>({paused:false}),attention:value=>observations.push(value)};
  const ctx = {
    agentDefaultModel:{currentSelection:()=>({})},
    agents:{create:async()=>({agent:{},dispose:async()=>{}})},
    tools:{execute:async({calls:requests})=>{
      const request=requests[0], name=request.name.split('__').at(-1), args=JSON.parse(request.arguments);
      calls.push({name,args});
      let text='OK';
      if(name==='list_pages')text='1: Tasks ('+page.url+') [selected]';
      if(name==='evaluate_script') {
        let result = {cleared:true};
        if(args.function===PAGE_STATE)result=page;
        else if(args.function===TASK_PAGE_STATE){
          f.onDocumentRead();
          result={...page,frameDocuments:f.frameDocuments,ready:f.ready};
        }
        else if(args.function===PAGE_OVERVIEW)result={...page,label:'Overview',text:'Available services',outline:[]};
        else if([pageObservationScript(false),pageObservationScript(true)].includes(args.function))result={evidence:[{label:'Observed entry'}],coverage:{complete:false,unnamedFields:1}};
        else if(args.function.includes('function highlight(')&&f.onTarget) result=f.onTarget(args.function);
        else if(args.function.includes('function expandOne(')) {
          f.count++;
          f.onMenu();
          result=f.count<=2?{key:'branch'+f.count,activated:true,expanded:true}:{done:true};
        }
        const fence=String.fromCharCode(96).repeat(3);
        text=fence+'json\n'+JSON.stringify(result)+'\n'+fence;
      }
      return {results:[{result:{content:[{type:'text',text}]}}]};
    }}
  };
  const browser=createChromeCarrier(ctx,'/tmp',controller,{NativeToolExecutor:class{}});
  try {
    await browser.open({url:page.url});
    calls.length=0;
    await run(browser,f);
  } finally {
    await browser.dispose();
    if(previous===undefined)delete process.env.SAGE_BROWSER_ATTACHED;
    else process.env.SAGE_BROWSER_ATTACHED=previous;
  }
}
test('loaded-menu inspection without exploration dispatches no activation',()=>fixture(async(browser,f)=>{
  await browser.overview({inspectMenus:true,exploreMenus:false});
  assert.equal(f.count,0);
  assert.equal(f.observations.length,1);
  assert.ok(f.calls.some(call=>call.args.function===pageObservationScript(true)));
}));
test('exploration observes the final menu state before publishing guidance evidence',()=>fixture(async(browser,f)=>{
  await browser.overview({exploreMenus:true,inspectMenus:false});
  assert.equal(f.count,3);
  assert.equal(f.observations.length,1);
  const functions=f.calls.filter(call=>call.name==='evaluate_script').map(call=>call.args.function);
  assert.equal(functions.at(-3),PAGE_OVERVIEW);
  assert.equal(functions.at(-2),pageObservationScript(true));
  assert.equal(functions.at(-1),TASK_PAGE_STATE);
  assert.equal(f.observations[0].region.excerpt,'Available services\nObserved entry');
  assert.deepEqual(f.observations[0].page.coverage,{complete:false,unnamedFields:1});
}));
test('stop before or during exploration prevents later menu activations',()=>fixture(async(browser,f)=>{
  const stopped=new AbortController();
  stopped.abort();
  await assert.rejects(browser.overview({exploreMenus:true,signal:stopped.signal}),{name:'AbortError'});
  assert.equal(f.calls.length,0);
  const running=new AbortController();
  f.onMenu=()=>running.abort();
  await assert.rejects(browser.overview({exploreMenus:true,signal:running.signal}),{name:'AbortError'});
  assert.equal(f.count,1);
  assert.equal(f.observations.length,0);
}));

test('an iframe still loading cannot publish the old outer-page evidence',()=>fixture(async(browser,f)=>{
  f.ready=false;
  await assert.rejects(browser.overview({exploreMenus:true}),error=>error.code==='PAGE_LOADING');
  assert.equal(f.count,0);
  assert.equal(f.observations.length,0);
  assert.equal((await browser.taskPage()).ready,false);
}));
test('iframe document identities change task keys and reject a read racing navigation',()=>fixture(async(browser,f)=>{
  f.frameDocuments=[[1,2,'https://example.org/embedded',100]];
  const old=await browser.taskPage();
  assert.equal((await browser.taskPage()).key,old.key);
  f.frameDocuments=[[1,3,'https://example.org/embedded',101]];
  assert.notEqual((await browser.taskPage()).key,old.key);
  let reads=0;
  f.onDocumentRead=()=>{if(++reads===2)f.frameDocuments=[[1,4,'https://example.org/embedded',102]];};
  await assert.rejects(browser.overview(),error=>error.code==='PAGE_LOADING');
  assert.equal(f.observations.length,0);
}));

test('explicit task open dispatches verified navigation and aborts before activation after Stop',()=>fixture(async(browser,f)=>{
  await browser.overview();
  const value={pageId:f.observations.at(-1).page.id,targetId:'p0'};
  const activations=[];
  f.onTarget=script=>{
    const activate=script.includes('"activateNavigation":');
    if(activate){activations.push(script);return {activated:true,ready:true,kind:'get-form'};}
    return {navigation:{kind:'get-form',proof:'fixture-proof'}};
  };
  assert.deepEqual(await browser.openTaskTarget(value),{activated:true,ready:true,kind:'get-form'});
  assert.equal(activations.length,1);
  const stopped=new AbortController();stopped.abort();
  await assert.rejects(browser.openTaskTarget(value,stopped.signal),{name:'AbortError'});
  assert.equal(activations.length,1);
  const interrupted=new AbortController();
  browser.clearTaskCue=async()=>interrupted.abort();
  await assert.rejects(browser.openTaskTarget(value,interrupted.signal),{name:'AbortError'});
  assert.equal(activations.length,1);
}));
test('unknown task entry remains manual; an already activated loading modal is not replayed',()=>fixture(async(browser,f)=>{
  await browser.overview();
  const value={pageId:f.observations.at(-1).page.id,targetId:'p0'};
  f.onTarget=()=>({tag:'A',href:'javascript:void(0)',label:'Unknown entry',pageUrl:'https://example.org/tasks'});
  await assert.rejects(browser.openTaskTarget(value),error=>error.code==='NAVIGATION_MANUAL');
  let activations=0;
  f.onTarget=script=>script.includes('"activateNavigation":')?(activations++,{activated:true,ready:false,kind:'get-form'}):({navigation:{kind:'get-form',proof:'fixture-proof'}});
  await assert.rejects(browser.openTaskTarget(value),error=>error.code==='PAGE_LOADING');
  assert.equal(activations,1);
}));
