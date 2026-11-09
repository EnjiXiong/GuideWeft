import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {access,mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {BROWSER_INSPECTION} from '../lib/browser-inspection.mjs';

// Isolated fixture Chrome only: never attach to a running user profile or broker.
test('fixed inspection reads visible direct-frame controls without executing handlers or reading private fields',{timeout:20000},async t=>{
 try{await access('/usr/bin/google-chrome');}catch{t.skip('isolated Chrome binary unavailable');return;}
 const embedded='<main><h2>Line items</h2><button onclick="addMatter()">Add matter</button><iframe srcdoc="<button>Nested secret action</button>"></iframe></main><script>window.executed=0;function addMatter(){window.executed++;}</script>';
 const escape=value=>value.replaceAll('&','&amp;').replaceAll('"','&quot;');
 const body='<!doctype html><title>Inspection fixture</title><main><section><h2>Services</h2>'+
  '<a href="/service" onclick="return openService(1, \'literal\');" aria-selected="true">Purchase Confirmation</a>'+
  '<button onclick="getterHandler()">Getter route</button><button onclick="nested.run()">Object route</button>'+
  '<button onclick="openService(makeValue())">Nested call</button><button onclick="openService(); other()">Multiple calls</button>'+
  '<button onclick="openService()" aria-expanded="false" disabled>Disabled route</button>'+
  '<button hidden onclick="openService()">Hidden route</button><button style="opacity:0">Transparent route</button>'+
  '<input type="button" value="Static button caption"><label>Reference name<input id="wrapped" value="PRIVATE_WRAPPED"></label><input aria-label="Account" value="PRIVATE_ACCOUNT_VALUE">'+
  '<textarea>PRIVATE_TEXTAREA_VALUE</textarea><select><option>PRIVATE_OPTION_VALUE</option></select>'+
  '<table><tr><th>Payee</th><td><span>PRIVATE_ACCOUNT_TEXT</span><button>Select</button></td></tr></table>'+
  '<table id="legacy"><tr><td>Item name</td><td>Service dates</td></tr><tr><td><input id="item" name="itemName" value="PRIVATE_ITEM"></td><td><span>Start date:</span><input name="startDate" value="PRIVATE_DATE"></td></tr></table><div contenteditable="true">PRIVATE_EDITABLE_TEXT</div>'+
  '<table><tr><th>Description</th><td>PRIVATE_STATIC_DESCRIPTION</td></tr><tr><th>Service</th><td><input id="detailField" value="PRIVATE_DETAIL_VALUE"></td></tr></table>'+
  '<table><tr><td>Summary</td><td>PRIVATE_STATIC_SUMMARY</td></tr><tr><th>Amount</th><td><input id="summaryField"></td></tr></table>'+
  '<div class="window-mask" style="position:fixed;left:0;top:0;width:100vw;height:100vh;z-index:50"></div><div id="modal-shell" class="window" style="position:fixed;left:100px;top:80px;width:300px;height:200px;z-index:51"><div id="modal-body" class="window-body" role="dialog" aria-modal="true">PRIVATE_MODAL_BODY</div></div>'+
  '<table><tbody><tr><td class="heading" style="font-weight:bold;text-align:center" role="columnheader">Index</td><td class="heading">Item</td></tr></tbody><tbody><tr><td>1</td><td><input id="indexedField" value="PRIVATE_INDEXED_VALUE"></td></tr></tbody></table>'+
  '<a href="/account">1234 5678 9012</a></section>'+
  '<div class="tabs-container"><div class="tabs-header"><ul class="tabs"><li><a class="tabs-inner" role="tab" aria-controls="invoice-panel">Invoice tab</a></li></ul></div><div class="tabs-panels"><div id="invoice-panel" role="tabpanel"><input value="PRIVATE_PANEL_VALUE"></div></div></div>'+
  '<iframe srcdoc="'+escape(embedded)+'"></iframe>'+
  '<iframe hidden srcdoc="<button>Hidden iframe route</button>"></iframe>'+
  '<iframe sandbox srcdoc="<button>Opaque-origin route</button>"></iframe>'+
  '<div id="many"></div></main><script>window.executed=0;window.getterReads=0;window.storageReads=0;function openService(){window.executed++;showBox();getterHelper();objectHelper.run();/* fakeCall() */var text="stringCall()";}'+
  'function showBox(){window.executed++;secondLevel();}function secondLevel(){window.executed++;}function fakeCall(){window.executed++;}function stringCall(){window.executed++;}'+
  'Object.defineProperty(window,"getterHelper",{get(){window.getterReads++;return showBox;}});'+
  'Object.defineProperty(window,"getterHandler",{get(){window.getterReads++;return openService;}});'+
  'Object.defineProperty(window,"nested",{get(){window.getterReads++;return {run:openService};}});'+
  'Object.defineProperty(document,"cookie",{get(){window.storageReads++;return "PRIVATE_COOKIE";}});'+
  'Object.defineProperty(window,"localStorage",{get(){window.storageReads++;throw Error("storage must not be read");}});</script>';
 const server=createServer((_req,res)=>res.writeHead(200,{'Content-Type':'text/html'}).end(body));
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const profile=await mkdtemp(join(tmpdir(),'sage-inspection-test-'));
 const chrome=spawn('/usr/bin/google-chrome',['--headless','--no-first-run','--no-default-browser-check','--disable-dev-shm-usage','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
 let socket;
 try{
  let marker;const deadline=Date.now()+10000;
  while(!marker){
   if(chrome.exitCode!==null||Date.now()>deadline)throw Error('Isolated fixture Chrome did not start');
   marker=await readFile(join(profile,'DevToolsActivePort'),'utf8').catch(()=>'');
   if(!marker)await new Promise(resolve=>setTimeout(resolve,30));
  }
  const [port,path]=marker.trim().split('\n');socket=new WebSocket('ws://127.0.0.1:'+port+path);
  await new Promise((resolve,reject)=>{socket.onopen=resolve;socket.onerror=reject;});
  let sequence=0;const pending=new Map();
  socket.onmessage=event=>{
   const message=JSON.parse(event.data),request=pending.get(message.id);if(!request)return;
   pending.delete(message.id);if(message.error)request.reject(Error(message.error.message));else request.resolve(message.result);
  };
  const call=(method,params={},sessionId)=>new Promise((resolve,reject)=>{
   const id=++sequence;pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params,sessionId}));
  });
  const {targetId}=await call('Target.createTarget',{url:origin+'/inspection?fixture=1'});
  const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
  const evaluate=async expression=>{
   const result=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true},sessionId);
   if(result.exceptionDetails)throw Error(result.exceptionDetails.exception?.description);
   return result.result.value;
  };
  while(!await evaluate('document.readyState==="complete" && location.origin==='+JSON.stringify(origin)))await new Promise(resolve=>setTimeout(resolve,30));
  const before=await evaluate('({executed,getterReads,storageReads,child:document.querySelector("iframe").contentWindow.executed})');
  const result=await evaluate(BROWSER_INSPECTION+'()');
  assert.equal(result.pageURL,origin+'/inspection?fixture=1');assert.equal(result.route,'/inspection');
  assert.equal(result.truncated,false);
  for(const id of ['detailField','summaryField'])assert.deepEqual(result.fields.find(field=>field.id===id).columnHeaders,[]);
  const indexed=result.fields.find(field=>field.id==='indexedField'),table=result.tableStructures[indexed.tableIndex];assert.equal(table.bodyGroupCount,2);assert.equal(table.candidateRows[0].groupRowCount,1);assert.equal(table.candidateRows[0].cells[0].role,'columnheader');assert.equal(table.candidateRows[0].cells[0].style.fontWeight,'bold');assert.ok(Number(table.candidateRows[0].cells[0].fontWeight)>=600);
  assert.deepEqual(table.candidateRows.find(row=>row.isFirstFieldRow).firstCell,{pureNumericRowIndex:true,controlCount:0});assert.doesNotMatch(JSON.stringify(result.tableStructures),/PRIVATE_|"text"|"value"/);
  const mask=result.surfaces.find(surface=>surface.kind==='mask');assert.equal(mask.zIndex,50);assert.ok(mask.rect.width>300);
  const modal=result.surfaces.find(surface=>surface.id==='modal-body');assert.equal(modal.ariaModal,'true');assert.equal(modal.parent.id,'modal-shell');assert.equal(modal.enclosing.id,'modal-shell');assert.equal(modal.visible,true);assert.ok(result.surfaces.every(surface=>!Object.hasOwn(surface,'text')));
  assert.ok(result.fields.find(field=>field.id==='wrapped').candidates.some(candidate=>candidate.text==='Reference name'));
  const item=result.fields.find(field=>field.id==='item');assert.equal(item.name,'itemName');assert.equal(item.cell.index,0);assert.ok(item.columnHeaders.some(header=>header.text==='Item name'&&header.column===0));
  const date=result.fields.find(field=>field.name==='startDate');assert.ok(date.candidates.some(candidate=>candidate.text==='Start date:'));
  assert.ok(result.fields.some(field=>field.tag==='textarea'));assert.ok(result.fields.some(field=>field.tag==='div'));
  assert.ok(result.fields.every(field=>!Object.hasOwn(field,'value')&&!Object.hasOwn(field,'text')));assert.equal(result.unsupportedFrames,2);
  const labels=result.controls.map(control=>control.label);
  assert.ok(labels.includes('Add matter'));assert.ok(labels.includes('Purchase Confirmation'));assert.ok(labels.includes('Static button caption'));
  for(const forbidden of ['Nested secret action','Opaque-origin route','Hidden iframe route','Hidden route','Transparent route','1234 5678 9012'])assert.ok(!labels.includes(forbidden),forbidden);
  const route=result.controls.find(control=>control.label==='Purchase Confirmation');
  assert.equal(route.ancestors[0].tag,'section');assert.ok(route.ancestors.every(ancestor=>!Object.hasOwn(ancestor,'text')));
  assert.equal(route.group,'Services');assert.equal(route.href,'/service');assert.equal(route.selected,true);
  assert.equal(result.handlers[route.handlerIndex].name,'openService');assert.match(result.handlers[route.handlerIndex].source,/window.executed\+\+/);
  assert.ok(result.helpers.some(helper=>helper.name==='showBox'&&helper.referencedBy.includes(route.handlerIndex)));
  assert.ok(!result.helpers.some(helper=>['secondLevel','fakeCall','stringCall','getterHelper','run'].includes(helper.name)));
  const embeddedControl=result.controls.find(control=>control.label==='Add matter');assert.equal(embeddedControl.frame,'iframe:0');
  assert.equal(result.handlers[embeddedControl.handlerIndex].name,'addMatter');
  const tab=result.controls.find(control=>control.label==='Invoice tab');
  assert.equal(tab.controlledElements[0].id,'invoice-panel');assert.equal(tab.controlledElements[0].role,'tabpanel');
  assert.ok(tab.ancestors.some(ancestor=>ancestor.classes.includes('tabs-container')&&ancestor.panels[0].classes.includes('tabs-panels')));
  const select=result.controls.find(control=>control.label==='Select');assert.equal(select.group,'Payee');
  for(const name of ['Getter route','Object route','Nested call','Multiple calls'])assert.equal(result.controls.find(control=>control.label===name).handlerIndex,undefined,name);
  assert.equal(result.controls.find(control=>control.label==='Getter route').navigationDiagnosis.reason,'unknown_function');
  assert.ok(!result.navigationFunctions.some(fn=>fn.name==='getterHandler'));
  assert.ok(result.navigationFunctions.reduce((sum,fn)=>sum+fn.source.length,0)<=24000);
  const disabled=result.controls.find(control=>control.label==='Disabled route');assert.equal(disabled.disabled,true);assert.equal(disabled.expanded,false);
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE_|1234 5678 9012/);
  assert.deepEqual(await evaluate('({executed,getterReads,storageReads,child:document.querySelector("iframe").contentWindow.executed})'),before);
  await evaluate('for(let i=0;i<140;i++){const b=document.createElement("button");b.textContent="Fixture action "+i;document.getElementById("many").append(b)}');
  const bounded=await evaluate(BROWSER_INSPECTION+'()');assert.ok(bounded.controls.length<=100);assert.equal(bounded.truncated,true);assert.ok(Buffer.byteLength(JSON.stringify(bounded))<=48000);assert.ok(bounded.fields.some(field=>field.id==='item'));
  assert.deepEqual(await evaluate('({executed,getterReads,storageReads})'),{executed:0,getterReads:0,storageReads:0});
  await evaluate('for(let i=0;i<80;i++){const f=document.createElement("input");f.name="syntheticField"+i;f.value="PRIVATE_STRESS_VALUE";document.body.append(f)}');
  const stressed=await evaluate(BROWSER_INSPECTION+'()');assert.equal(stressed.fieldsTruncated,true);assert.ok(stressed.fields.length<=60);assert.ok(Buffer.byteLength(JSON.stringify(stressed))<=48000);assert.doesNotMatch(JSON.stringify(stressed),/PRIVATE_/);
  await evaluate('Object.defineProperty(document,"visibilityState",{value:"hidden"})');
  const hidden=await evaluate(BROWSER_INSPECTION+'()');assert.equal(hidden.error,'hidden_page');assert.deepEqual(hidden.controls,[]);assert.deepEqual(hidden.handlers,[]);assert.deepEqual(hidden.helpers,[]);
 }finally{
  socket?.close();chrome.kill();await new Promise(resolve=>chrome.exitCode!==null?resolve():chrome.once('exit',resolve));
  server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});
 }
});
