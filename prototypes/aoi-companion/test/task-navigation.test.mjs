import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {access,mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {taskNavigationFor} from '../lib/browser-rules.mjs';
import {taskTargetScript} from '../lib/task-cue.mjs';
import {BROWSER_INSPECTION} from '../lib/browser-inspection.mjs';
let packaged;
try {
 const {build}=await import('../.runtime/build-tools/node_modules/esbuild/lib/main.js');
 const bundled=await build({stdin:{contents:'export {taskNavigationFor} from "./lib/browser-rules.mjs";export {BROWSER_INSPECTION} from "./lib/browser-inspection.mjs";export {taskTargetScript} from "./lib/task-cue.mjs";',resolveDir:new URL('..',import.meta.url).pathname},bundle:true,platform:'node',format:'esm',target:'node22',write:false,charset:'utf8'});
 packaged=await import('data:text/javascript;base64,'+Buffer.from(bundled.outputFiles[0].text).toString('base64'));
} catch(error) { if(error.code!=='ERR_MODULE_NOT_FOUND')throw error; }


// Native application handlers run only inside this isolated fixture Chrome.
test('explicit task navigation revalidates a narrow GET modal and tab family',{timeout:25000},async t=>{
 try{await access('/usr/bin/google-chrome');}catch{t.skip('isolated Chrome binary unavailable');return;}
 const fixture=`<!doctype html><title>Navigation fixture</title><main>
 <a id="entry" href="javascript:void(0)" onclick="beginLine()">Add line</a>
 <a id="bare">Invoice details</a>
 <button id="tab" role="tab" aria-controls="panel" aria-selected="false" type="button">Details</button><div id="panel" role="tabpanel" hidden>Panel content</div>
 <div id="dialog" class="easyui-window" style="display:none"><div id="content"></div></div>
 <input aria-label="Private account" value="PRIVATE_VALUE">
 </main><script>
 window.clicks=0;window.getterReads=0;window.writes=0;
 function $(selector){const target=typeof selector==='string'?document.querySelector(selector):selector;const result=Object.create($.fn);result.node=target;return result;}
 $.fn={jquery:'fixture',empty(){this.node.replaceChildren();return this;},append(markup){this.node.insertAdjacentHTML('beforeend',markup);return this;},
 load(url){const node=this.node;fetch(url).then(r=>r.text()).then(html=>setTimeout(()=>{node.innerHTML=html;},80));return this;},
 window(options){if(options==='open')this.node.style.display='block';return this;}};
 function panelHeight() {
    return document.body.offsetHeight;
}
 function panelWidth() {
    return document.body.offsetWidth;
}
 function showDialog(id, title, icon, w, h,callback) {
    if (w == null) {
        w = 800;
    }
    if (h == null) {
        h = 400;
    }
    var wh = panelHeight() * 0.8;
    var ww = panelWidth() * 0.8;
    if (h > wh) {
        h = wh;
    }
    if (w > ww) {
        w = ww;
    }
    var t = (panelHeight() - h) / 2;
    var l = (panelWidth() - w) / 2;
    if (t > 80) {
        t = 80;
    }
    if (l > 80) {
        l = 80;
    }
    var $win;
    $win = $('#' + id).window({
        title: title,
        width: w,
        height: h,
        top: t,
        left: l,
        shadow: true,
        modal: true,
        iconCls: icon,
        closed: true,
        onBeforeClose: callback,
        minimizable: false,
        maximizable: true,
        collapsible: false
    });
    //if (typeof (callback) == 'function') $win.window('options').onBeforeClose = callback;
    $win.window('open');
}
 function beginLine() {

        $("#content").empty();
        $("#content").append("<p id='loading'>&nbsp;&nbsp;<img src='/loading.gif' style='vertical-align:middle' />&nbsp;&nbsp;Loading</p>");

        $("#content").load("/forms/edit?context=fixture&line=" + 0);
        showDialog('dialog', 'Add', 'icon-add', 1000, 600);
    }
 function beginConditional(category) {
        //openPage('Fixture artifact', '/forms/confirmation?context=fixture');
        $("#content").empty();
        $("#content").append("<p id='loading'>&nbsp;&nbsp;<img src='/loading.gif' style='vertical-align:middle' />&nbsp;&nbsp;Loading</p>");
        var url = "/forms/confirmation?context=fixture";
        if (category) url = url + "&category=" + category;
        $("#content").load(url);
        showDialog('dialog', 'Details', 'icon-edit', 1000, 1400);
    }
 document.getElementById('entry').addEventListener('click',()=>window.clicks++);
 document.getElementById('tab').addEventListener('click',event=>{event.currentTarget.setAttribute('aria-selected','true');document.getElementById('panel').hidden=false;window.clicks++;});
 </script>`;
 const requests=[];
 const server=createServer((req,res)=>{
  requests.push({method:req.method,url:req.url});
  if(req.url.startsWith('/forms/'))return res.writeHead(200,{'Content-Type':'text/html'}).end('<label>Line description <input required></label><button type="button">Save</button>');
  if(req.url==='/loading.gif')return res.writeHead(204).end();
  res.writeHead(200,{'Content-Type':'text/html'}).end(fixture);
 });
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
  const classify=expression=>evaluate('('+taskNavigationFor+')('+expression+')');
  await evaluate("for (const name of ['beginLine','beginConditional','showDialog','panelHeight','panelWidth']) window[name]=(0,eval)('('+window[name].toString().replaceAll('\\n','\\r\\n')+')');void 0");
  // Legacy page shims may implement startsWith(prefix) without its position argument.
  await evaluate('String.prototype.startsWith=function(prefix){return this.slice(0,prefix.length)===prefix;};void 0');
  const diagnostic=await evaluate(BROWSER_INSPECTION+'()');
  const diagnosis=diagnostic.controls.find(control=>control.label==='Add line').navigationDiagnosis;
  assert.equal(diagnosis.allowed,true,JSON.stringify(diagnosis));assert.equal(diagnosis.reason,'supported_navigation');
  assert.deepEqual(diagnosis.functions.map(index=>diagnostic.navigationFunctions[index].name),['beginLine','showDialog','panelHeight','panelWidth']);
  assert.equal(diagnosis.dom.container.exists,true);assert.equal(diagnosis.dom.popup.visible,false);assert.equal(diagnosis.dom.contains,true);
  assert.equal(await evaluate('window.__sageTaskNavigationV1===undefined'),true,'read-only diagnosis creates no navigation registry');
  assert.equal(diagnostic.controls.find(control=>control.label==='Invoice details').navigationDiagnosis.reason,'no_supported_handler_or_tab');
  assert.doesNotMatch(JSON.stringify(diagnostic),/PRIVATE_VALUE/);
  await t.test('packaged fixed inspection and target scripts preserve the same grammar',{skip:!packaged},async()=>{
   const packedInspection=await evaluate(packaged.BROWSER_INSPECTION+'()');
   const packed=packedInspection.controls.find(control=>control.label==='Add line').navigationDiagnosis;
   assert.equal(packed.allowed,true,JSON.stringify(packed));
   const p=await evaluate('({url:location.href,epoch:performance.timeOrigin})');
   const target={label:'Add line',kind:'control',anchor:'entry'};
   const inspected=await evaluate('('+packaged.taskTargetScript({...p,target,inspect:true})+')()');
   assert.equal(inspected.navigation.kind,'get-form');
   await evaluate('entry.setAttribute("onclick","beginConditional()");');
   const conditional=await evaluate('('+packaged.taskNavigationFor+')(entry,true)');
   assert.equal(conditional.allowed,true,JSON.stringify(conditional));
   await evaluate('entry.setAttribute("onclick","beginLine()");');
  });
  const entry=await classify('document.getElementById("entry")');
  assert.equal(entry?.kind,'get-form');assert.equal(entry.url,origin+'/forms/edit?context=fixture&line=0');
  assert.equal(await evaluate('clicks'),0);
  assert.equal(await classify('document.getElementById("bare")'),null);
  await evaluate('entry.setAttribute("onclick","beginConditional()");');
  assert.equal((await classify('document.getElementById("entry")'))?.kind,'get-form');
  await evaluate('entry.setAttribute("onclick","beginLine()");');
  const base=await evaluate('beginLine.toString()');
  const denied=[
   base.replace(/\.load\([^;]+\)/,".load('/forms/edit', {line:0})"),
   base.replace("/forms/edit?context=fixture&line=","https://example.net/forms/edit?line="),
   base.replace('/forms/edit?','/forms/save?'),
   base.replace('/forms/edit?','/forms/%73ave?'),
   base.replace('/forms/edit?','/forms/%2573ave?'),
   base.replace('/forms/edit?','/forms/edit?action=delete&'),
   base.replace("showDialog('dialog'","fetch('/write');showDialog('dialog'"),
   base.replace("showDialog('dialog'","$.post('/write');showDialog('dialog'"),
   base.replace(/1000,\s*600\)/,"1000,600,'callback')"),
   base.replace("<p id='loading'>","<p onclick='writes++'>"),
   base.replace("<p id='loading'>","<script>writes++</script><p>"),
   base.replace("<p id='loading'>","<form><button>Go</button></form><p>"),
   base.replace("/loading.gif","https://example.net/loading.gif"),
   base.replace("/loading.gif","javascript:alert(1)"),
   base.replace("<p id='loading'>","<base href='https://example.net'><p>"),
  ];
  for(const source of denied){assert.notEqual(source,base,'negative fixture must change source');await evaluate('window.beginLine=('+source+')');assert.equal(await classify('entry'),null,source);}
  await evaluate('window.beginLine=('+base+')');
  const helper=await evaluate('showDialog.toString()');
  for(const source of [helper.replace(/modal:\s*true/,'modal:true,onOpen:callback'),helper.replace(/var wh\s*=/,'window.writes++;var wh='),helper.replace(/var wh\s*=/,"title='<img onerror=bad()>';var wh="),helper.replace(/var wh\s*=/,"id='other';var wh="),helper.replace(/var wh\s*=\s*panelHeight\(\)/,'var wh=unknownMetric()')]){
   await evaluate('window.showDialog=('+source+')');assert.equal(await classify('entry'),null);
  }
  await evaluate('window.showDialog=('+helper+')');
  const metric=await evaluate('panelHeight.toString()');
  await evaluate('window.panelHeight=function panelHeight(){window.writes++;return window.innerHeight;}');assert.equal(await classify('entry'),null);
  const rejected=await evaluate('('+taskNavigationFor+')(entry,true)');
  assert.equal(rejected.allowed,false);assert.equal(rejected.stage,'geometry_helper');assert.equal(rejected.reason,'nonlocal_write');assert.equal(rejected.functionName,'panelHeight');
  assert.deepEqual(rejected.functions.map(item=>item.name),['beginLine','showDialog','panelHeight']);
  assert.equal(await evaluate('writes'),0);
  await evaluate('Object.defineProperty(window,"guardedHeight",{configurable:true,get(){getterReads++;return function(){return window.innerHeight}}});void 0');
  await evaluate('window.showDialog=('+helper.replaceAll('panelHeight','guardedHeight')+')');
  assert.equal(await classify('entry'),null);assert.equal(await evaluate('getterReads'),0);
  await evaluate('window.showDialog=('+helper+')');
  await evaluate('window.panelHeight=('+metric+')');
  for(const label of ['Save','Submit','Sign','Delete','保存','签署']){
   await evaluate('entry.textContent='+JSON.stringify(label));assert.equal(await classify('entry'),null);
  }
  await evaluate('entry.textContent="Add line"');
  const target={label:'Add line',kind:'control',anchor:'entry'};
  const page=await evaluate('({url:location.href,epoch:performance.timeOrigin})');
  const inspect=await evaluate('('+taskTargetScript({...page,target,inspect:true})+')()');assert.equal(inspect.navigation?.kind,'get-form',JSON.stringify(inspect));
  await evaluate('window.showDialog=('+helper+')'); // Same text, different function identity.
  const stale=await evaluate('('+taskTargetScript({...page,target,inspect:true,activateNavigation:inspect.navigation})+')()');
  assert.equal(stale.error,'navigation_changed');assert.equal(await evaluate('clicks'),0);
  const beforeMethod=await evaluate('('+taskTargetScript({...page,target,inspect:true})+')()');
  await evaluate('$.fn.append=(function(markup){this.node.insertAdjacentHTML("beforeend",markup);return this;})');
  const staleMethod=await evaluate('('+taskTargetScript({...page,target,inspect:true,activateNavigation:beforeMethod.navigation})+')()');
  assert.equal(staleMethod.error,'navigation_changed');assert.equal(await evaluate('clicks'),0);
  const fresh=await evaluate('('+taskTargetScript({...page,target,inspect:true})+')()');
  const opened=await evaluate('('+taskTargetScript({...page,target,inspect:true,activateNavigation:fresh.navigation})+')()');
  assert.deepEqual(opened,{activated:true,ready:true,kind:'get-form'});
  assert.equal(await evaluate('clicks'),1);assert.equal(await evaluate('writes'),0);
  assert.deepEqual(requests.filter(r=>r.url.startsWith('/forms/')),[{method:'GET',url:'/forms/edit?context=fixture&line=0'}]);
  assert.equal(await evaluate('!!document.querySelector("#content input[required]")'),true);
  assert.equal(await classify('entry'),null,'already-open modal cannot be replayed');
  const tabTarget={label:'Details',kind:'control',anchor:'tab'};
  const tab=await evaluate('('+taskTargetScript({...page,target:tabTarget,inspect:true})+')()');assert.equal(tab.navigation.kind,'tab');
  const switched=await evaluate('('+taskTargetScript({...page,target:tabTarget,inspect:true,activateNavigation:tab.navigation})+')()');
  assert.deepEqual(switched,{activated:true,ready:true,kind:'tab'});assert.equal(await evaluate('clicks'),2);
  assert.equal(await classify('document.getElementById("tab")'),null,'selected tab cannot be replayed');
  assert.equal(await evaluate('writes+getterReads'),0);
  await evaluate('window.frame=document.createElement("iframe");frame.style.cssText="width:600px;height:400px";frame.src="/child";document.body.append(frame);void 0');
  while(!await evaluate('frame.contentDocument?.readyState==="complete" && frame.contentDocument?.location.pathname==="/child"'))await new Promise(resolve=>setTimeout(resolve,20));
  await evaluate('window.__sagePageEvidenceV1={nodes:new Map([[99,frame.contentDocument.getElementById("entry")]])};void 0');
  const framedTarget={...target,nodeId:99};
  const framed=await evaluate('('+taskTargetScript({...page,target:framedTarget,inspect:true})+')()');assert.equal(framed.navigation.kind,'get-form');
  const framedOpen=await evaluate('('+taskTargetScript({...page,target:framedTarget,inspect:true,activateNavigation:framed.navigation})+')()');
  assert.deepEqual(framedOpen,{activated:true,ready:true,kind:'get-form'});assert.equal(await evaluate('frame.contentWindow.clicks'),1);
  await evaluate('frame.contentDocument.getElementById("dialog").style.display="none"');
  const frameBefore=await evaluate('('+taskTargetScript({...page,target:framedTarget,inspect:true})+')()');
  await evaluate('frame.src="/child?reloaded"');
  while(!await evaluate('frame.contentDocument?.readyState==="complete" && frame.contentDocument?.location.search==="?reloaded"'))await new Promise(resolve=>setTimeout(resolve,20));
  const replaced=await evaluate('('+taskTargetScript({...page,target:framedTarget,inspect:true,activateNavigation:frameBefore.navigation})+')()');
  assert.equal(replaced.error,'ambiguous_or_missing');assert.equal(await evaluate('frame.contentWindow.clicks'),0);

 }finally{
  socket?.close();chrome.kill();await new Promise(resolve=>chrome.exitCode!==null?resolve():chrome.once('exit',resolve));
  server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await rm(profile,{recursive:true,force:true,maxRetries:5,retryDelay:100});
 }
});
