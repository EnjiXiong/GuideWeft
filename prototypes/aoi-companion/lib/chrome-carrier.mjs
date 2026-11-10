import {readFile} from 'node:fs/promises';
import { randomUUID, createHash } from 'node:crypto';
import { PAGE_STATE, TASK_PAGE_STATE, POINTER_OBSERVER, PAGE_OVERVIEW, pageObservationScript } from './chrome-observer.mjs';
import {taskTargetScript} from './task-cue.mjs';
import {actionPolicy} from './browser-rules.mjs';
import { InputError } from './attention.mjs';
import {GAZE_FRAME,frameIdentity,gazePointScript,calibrationTargetScript} from './gaze-observer.mjs';
import {reviewSnapshotScript,reviewCueScript,heatmapScript} from './review-observer.mjs';
import {chromeTransportArgs,matchingPage} from './chrome-attachment.mjs';
import {menuExplorationScript} from './menu-exploration.mjs';
import {BROWSER_INSPECTION} from './browser-inspection.mjs';

const PREFIX='mcp__chrome-devtools-mcp__';
const ALLOWED=new Set(['new_page','list_pages','select_page','navigate_page','take_snapshot','evaluate_script','click','fill','press_key']);
function matchesPageControl(target,control) {
 return target?.ui?.enabled && !target.ui.ambiguous && target.label===control.label &&
   ['section','widget','naming','expanded','selected'].every(key=>target.ui[key]===control[key]) &&
   (!control.menuMatch||target.ui.menuItems?.includes(control.menuMatch));
}
export function evaluation(text) {
 const body=text.match(/```json\s*\n([\s\S]*?)\n```/)?.[1];
 if(!body)throw new Error('Chrome 未返回可验证的页面状态。');
 return JSON.parse(body);
}
export function pagesIn(text) {
 return [...text.matchAll(/^(\d+): (.+)$/gm)].map(m=>{
  const label=m[2].replace(/\s+isolatedContext=\S+$/,'').trim();
  const selected=label.endsWith(' [selected]'),body=label.replace(/\s+\[selected\]$/,'');
  // Current official MCP returns "Title (URL)"; older versions return "URL".
  const url=body.match(/\(([a-z][a-z\d+.-]*:[^\s]*)\)$/i)?.[1]||body;
  return {id:Number(m[1]),url,selected};
 });
}

// A model-free carrier keeps the official browser provider alive across guidance and tasks.
// Browser calls still pass through Harness's scoped tool pipeline and its cancellation policies.
export function createChromeCarrier(ctx,root,controller,{NativeToolExecutor,McpClient,createScope}) {
 let mcpScope,handle,opening,closing,abort,queue=Promise.resolve(),pageId,busy=false,paused=false,polling=false,pollDone=Promise.resolve(),timer;
 let status={connected:false,pageTitle:'',url:'',error:''};
 let attentionSource=()=> 'pointer';
 const permits=new Set(),ownedPages=new Set();
 let reconnectUrl='',requestedUrl='';
 const attached=process.env.SAGE_BROWSER_ATTACHED==='1';
 let brokerTransport=false;
 function brokerError(detail='') {
  if(/SAGE_CHROME_BROKER_BUSY/.test(detail))return new InputError('浏览器连接服务正被另一任务使用。请等待该任务结束后重新指导。','BROWSER_BROKER_BUSY',409);
  if(/SAGE_CHROME_BROKER_UNCERTAIN/.test(detail))return new InputError('浏览器连接服务中断，刚才操作的结果尚未确认。请先核对当前页面，不要重复操作。','BROWSER_BROKER_UNCERTAIN',503);
  return new InputError('浏览器连接服务暂不可用，请检查本机连接服务后重新指导。','BROWSER_BROKER_UNAVAILABLE',503);
 }
 const initialUrl=process.env.SAGE_BROWSER_START_URL||'https://www.bing.com/';
 let cue=null;
 let beforeActionPages=new Set(),taskSnapshot=null,reviewSnapshot=null;
 async function ensure() {
  if(closing)throw new Error('工作浏览器正在关闭。');
  if(handle)return;
  if(opening)return opening;
  abort=new AbortController();
  opening=(async()=>{
   let transportArgs;
   if(attached){
    const config=JSON.parse(await readFile(process.env.SAGE_CHROME_CONFIG,'utf8'));
    brokerTransport=config.brokerSocket!==undefined;
    transportArgs=chromeTransportArgs(config,root);
   }
   const h=await ctx.agents.create({sessionId:'sage-browser-'+randomUUID(),meta:{cwd:root},signal:abort.signal,
   agentOptions:ctx.agentDefaultModel.currentSelection(),
   setup(agentCtx,agent){
    agentCtx.tools.restrict({allow:[]});
    agentCtx.tools.setExecutor(new NativeToolExecutor(agentCtx,()=>1));
    agentCtx.tools.guard(exec=>exec.agent!==agent||!permits.has(exec.callId)||!ALLOWED.has(exec.name.slice(PREFIX.length))||!exec.name.startsWith(PREFIX)?'SAGE browser carrier accepts only its own fixed adapter calls.':undefined);
   },
   });
   try{if(attached){
    mcpScope=createScope(ctx,h.agent);
    await mcpScope.ctx.plugin(McpClient,McpClient.Config({transport:'stdio',serverName:'chrome-devtools-mcp',command:process.execPath,args:transportArgs,cwd:root,toolCallTimeoutMs:30000,failOnStartupError:true,reconnect:{enabled:false}}));
   }handle=h;}
   catch(e){await mcpScope?.dispose();mcpScope=undefined;await h.dispose();throw e;}
  })().finally(()=>{opening=undefined;});
  return opening;
 }
 async function dispatch(name,args,signal,release=false) {
  try{if(!release)await ensure();}catch(e){
   if(signal?.aborted||abort?.signal.aborted)throw e;
   const error=e instanceof InputError?e:brokerTransport?brokerError(e?.message):new InputError('无法连接 Chrome。请确认浏览器已打开；若有远程调试提示，请允许后重新指导。','BROWSER_UNAVAILABLE',503);
   status={...status,connected:false,error:error.message};
   throw error;
  }
  const combined=release?AbortSignal.timeout(3000):signal?AbortSignal.any([signal,abort.signal]):abort.signal;
  combined.throwIfAborted();
  if(!ALLOWED.has(name))throw new Error('Unsupported SAGE browser operation.');
  const id=randomUUID();permits.add(id);
  try {
   const batch=await ctx.tools.execute({agent:handle.agent,signal:combined,calls:[{type:'tool-call',id,name:PREFIX+name,arguments:JSON.stringify(args)}]});
   const result=batch.results[0]?.result;
   if(!result||result.isError){
    const detail=result?.content?.filter(b=>b.type==='text').map(b=>b.text).join('\n')||'';
    const connection=!status.connected||/connect|socket|closed|timeout|timed out|ECONN|target.*not found/i.test(detail)||brokerTransport&&/SAGE_CHROME_BROKER_/.test(detail);
    if(connection&&brokerTransport)throw brokerError(detail);
    throw new InputError(connection?'无法连接 Chrome。请解锁电脑；若有远程调试提示，请允许后重新指导。':'网页读取未完成，请重新指导；若页面已关闭，请重新选择任务页面。',connection?'BROWSER_UNAVAILABLE':'BROWSER_OPERATION',503);
   }
   combined.throwIfAborted();
   return result.content.filter(b=>b.type==='text').map(b=>b.text).join('\n');
  } catch(e){
   if(combined.aborted)throw e;
   const error=e instanceof InputError?e:brokerTransport?brokerError(e?.message):new InputError('网页连接已中断，请确认 Chrome 可用后重新指导。','BROWSER_UNAVAILABLE',503);
   status={...status,...(error.code==='BROWSER_UNAVAILABLE'||error.code.startsWith('BROWSER_BROKER_')?{connected:false}:{}),error:error.message};
   throw error;
  } finally {permits.delete(id);}
 }
 function call(name,args={},signal) {
  const work=queue.then(()=>dispatch(name,args,signal));queue=work.catch(()=>{});return work;
 }
 async function removeCue(record,release=false) {
  // A cue in a closed document is already gone. Do not send cleanup JavaScript
  // to a dead target: the retained broker must not interpret it as an uncertain
  // operation. If the page list fails, propagate that failure without cleanup.
  const pages=pagesIn(await (release?dispatch('list_pages',{},undefined,true):call('list_pages')));
  if(!pages.some(p=>p.id===record.pageId))return {cleared:true,pageClosed:true};
  const args={pageId:record.pageId,function:taskTargetScript({clear:true,owner:record.owner}),waitForStableDom:false};
  return release?dispatch('evaluate_script',args,undefined,true):call('evaluate_script',args);
 }
 async function showCue(pageId,kind,script,signal) {
  const previous=cue,record={pageId,kind,owner:randomUUID()};
  cue=record;
  if(previous&&previous.pageId!==pageId)await removeCue(previous).catch(()=>{});
  if(cue!==record||closing)throw new InputError('定位请求已取消。');
  try{
   const result=evaluation(await call('evaluate_script',{pageId,function:script(record.owner),waitForStableDom:false},signal));
   if(result.error&&cue===record)cue=previous?.pageId===pageId?previous:null;
   return result;
  }catch(error){
   if(cue===record) {
    await removeCue(record).catch(()=>{});
    if(cue===record)cue=previous?.pageId===pageId?previous:null;
   }
   throw error;
  }
 }
 async function selected(signal,followFocus=false) {
  const all=pagesIn(await call('list_pages',{},signal));
  const pages=attached?all.filter(p=>ownedPages.has(p.id)):all;
  if(!pages.length||(attached&&pageId!==undefined&&!pages.some(p=>p.id===pageId))){
   const message='任务标签页已关闭，请重新指导以连接原地址的页面。';
   status={...status,connected:false,error:message};
   throw new InputError(message,'BROWSER_PAGE_MISSING',409);
  }
  let selected=pages.find(p=>p.id===pageId)||pages.find(p=>p.selected)||pages[0];
  if(followFocus&&!attached){
   for(const p of pages.slice(0,8)){
    const meta=evaluation(await call('evaluate_script',{pageId:p.id,function:PAGE_STATE,waitForStableDom:false},signal));
    if(meta.focused&&meta.visible){selected=p;break;}
   }
  }
  pageId=selected.id;return pageId;
 }
 function attention(meta,source='pointer') {
  const digest=value=>createHash('sha256').update(value).digest('hex').slice(0,32);
  return {version:1,source,...(source==='pointer'?{adapter:'chrome-cdp'}:{}),timestamp:Date.now(),confidence:.85,dwellMs:meta.dwellMs||0,
   page:{id:digest(meta.url+'|'+meta.epoch),title:meta.title,outline:meta.outline,evidence:meta.evidence||[],...(meta.coverage?{coverage:meta.coverage}:{})},
   region:{id:digest(meta.label+'|'+meta.text),label:meta.label,excerpt:meta.text,...(meta.rect?{rect:meta.rect}:{})}};
 }
 async function poll(){
  if(polling||!handle||!status.connected||busy||paused||controller.state().paused)return;
  polling=true;
  try {
   const id=await selected(undefined,true);
   const meta=evaluation(await call('evaluate_script',{pageId:id,function:POINTER_OBSERVER,waitForStableDom:false}));
   if(busy||paused||controller.state().paused||attentionSource()==='gaze')return;
   if(meta){const observation=evaluation(await call('evaluate_script',{pageId:id,function:pageObservationScript(),waitForStableDom:false}));meta.evidence=observation.evidence;meta.coverage=observation.coverage;status={...status,pageTitle:meta.title,url:meta.url,error:''};controller.attention(attention(meta));}
   else controller.clear({adapter:'chrome-cdp'});
  } catch(error){status.error=error instanceof InputError?error.message:'网页关注暂不可用；请重新指导。';controller.clear({adapter:'chrome-cdp'});}
  finally {polling=false;}
 }
 timer=setInterval(()=>{if(!polling)pollDone=poll();},1000);timer.unref?.();
 return {
  call,selected,
  state:()=>({...status}),
  setAttentionSource(getSource){attentionSource=getSource;},
  async gazeContext(){
   if(!handle||busy||paused||controller.state().paused)throw new InputError('工作浏览器当前不可用于关注输入。');
   const id=await selected();
   const meta=evaluation(await call('evaluate_script',{pageId:id,function:GAZE_FRAME,waitForStableDom:false}));
   if(!meta?.focused||!meta?.visible)throw new InputError('请将目标工作页面置于前台。');
   return frameIdentity(meta,id);
  },
  async gazePoint(target,point,radius){
   if(!handle||busy||paused||controller.state().paused)return null;
   const id=await selected();if(id!==target.pageId)return null;
   const meta=evaluation(await call('evaluate_script',{pageId:id,function:gazePointScript(point,radius),waitForStableDom:false}));
   if(!meta||frameIdentity(meta,id).frameKey!==target.frameKey||frameIdentity(meta,id).layoutKey!==target.layoutKey)return null;
   const result=attention(meta,'gaze');
   // Page evidence is bounded and read again only for an accepted coarse region.
   const observation=evaluation(await call('evaluate_script',{pageId:id,function:pageObservationScript(),waitForStableDom:false}));
   meta.evidence=observation.evidence;meta.coverage=observation.coverage;
   const after=evaluation(await call('evaluate_script',{pageId:id,function:GAZE_FRAME,waitForStableDom:false}));
   if(busy||paused||!after?.focused||!after?.visible||frameIdentity(after,id).layoutKey!==target.layoutKey)return null;
   result.page.evidence=meta.evidence;result.page.coverage=meta.coverage;return result;
  },
  async gazeTarget(target,point,owner){
   if(!handle||busy||paused)return false;
   const id=await selected();if(id!==target.pageId)return false;
   const meta=evaluation(await call('evaluate_script',{pageId:id,function:GAZE_FRAME,waitForStableDom:false}));
   if(point!==null&&(!meta.focused||!meta.visible||frameIdentity(meta,id).frameKey!==target.frameKey))return false;
   const ack=evaluation(await call('evaluate_script',{pageId:id,function:calibrationTargetScript(point,owner),waitForStableDom:false}));
   return point===null||!!(ack?.shown&&ack?.paintAcknowledged);
  },
  async open(value={},signal){
   signal?.throwIfAborted();
   if(busy)throw new InputError('正在操作网页，请先停止任务。','EXECUTION_BUSY',409);
   if(closing)await closing;
   if(handle&&!status.connected)await this.close();
   const url=new URL(value.url||initialUrl);
   if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw new InputError('请输入 HTTP/HTTPS 网页地址。');
   reconnectUrl=url.href;
   let id,adopted=false;
   if(attached&&value.reuseExisting){
    const pages=pagesIn(await call('list_pages',{},signal));
    // The official provider emulates focus, so document.hasFocus() cannot
    // identify the human's tab. Do not guess among duplicate URL matches.
    let match;
    try{match=matchingPage(pages,url.href);}
    catch(error){status={...status,connected:false,error:error.message};throw error;}
    if(match){id=match.id;adopted=true;}
    else if(value.existingOnly){
     const message='原任务页面已关闭或地址已改变，请在新任务中填写当前页面地址。';
     status={...status,connected:false,error:message};
     throw new InputError(message,'BROWSER_PAGE_MISSING',409);
    }
   }
   if(id===undefined&&(value.newTab || (attached && !pageId))){
    const before=new Set(pagesIn(await call('list_pages',{},signal)).map(p=>p.id));
    const pages=pagesIn(await call('new_page',{url:url.href},signal));
    const created=pages.filter(p=>!before.has(p.id));
    if(created.length!==1)throw new InputError('无法唯一识别新建测试标签页。');
    id=pageId=created[0].id;ownedPages.add(id);
   }else if(id===undefined){
    const wasOpen=!!handle;id=await selected(signal);
    if(!wasOpen||value.url){
     const url=new URL(value.url||initialUrl);
     if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw new InputError('请输入 HTTP/HTTPS 网页地址。');
     await call('navigate_page',{pageId:id,type:'url',url:url.href},signal);
    }
   }
   await call('select_page',{pageId:id,bringToFront:!value.background},signal);
   const meta=evaluation(await call('evaluate_script',{pageId:id,function:PAGE_STATE,waitForStableDom:false},signal));
   if(adopted&&meta.url!==url.href)throw new InputError('页面地址已变化，请重新选择当前任务页面。','BROWSER_PAGE_CHANGED',409);
   pageId=id;ownedPages.add(id);reconnectUrl=meta.url;requestedUrl=url.href;
   status={connected:true,pageTitle:meta.title,url:meta.url,error:''};return this.state();
  },
  async inspection({signal}={}){
   signal?.throwIfAborted();
   const owner=handle,id=pageId;
   const guard=()=>{
    signal?.throwIfAborted();
    if(!owner||handle!==owner||!status.connected||pageId!==id||!ownedPages.has(id)||closing)
     throw new InputError('只读检查需要已连接的当前任务页，不会自动重新连接。','BROWSER_INSPECTION_UNAVAILABLE',409);
    if(busy)throw new InputError('正在操作网页，请稍后再检查。','EXECUTION_BUSY',409);
   };
   guard();
   const work=queue.then(async()=>{
    const read=async(name,args={})=>{guard();const text=await dispatch(name,args,signal);guard();return text;};
    const pages=pagesIn(await read('list_pages'));
    if(!pages.some(page=>page.id===id))throw new InputError('已绑定的任务标签页已关闭。','BROWSER_PAGE_MISSING',409);
    const state=()=>read('evaluate_script',{pageId:id,function:TASK_PAGE_STATE,waitForStableDom:false}).then(evaluation);
    const before=await state();
    if(before.ready===false)throw new InputError('任务页面正在载入，请稳定后再检查。','PAGE_LOADING',409);
    if(before.visible===false)throw new InputError('任务页当前不可见；只读检查不会切换页面。','BROWSER_INSPECTION_HIDDEN',409);
    const result=evaluation(await read('evaluate_script',{pageId:id,function:BROWSER_INSPECTION,waitForStableDom:false}));
    const after=await state();
    const key=page=>JSON.stringify([page.url,page.epoch,page.frameDocuments||[]]);
    if(after.ready===false||key(before)!==key(after)||result.pageURL!==before.url||result.epoch!==before.epoch)
     throw new InputError('检查期间任务页面已变化，请稳定后再检查。','PAGE_LOADING',409);
    if(after.visible===false||result.error==='hidden_page')throw new InputError('任务页当前不可见；只读检查不会切换页面。','BROWSER_INSPECTION_HIDDEN',409);
    return result;
   });
   queue=work.catch(()=>{});return work;
  },
  async overview({exploreMenus=false,inspectMenus=exploreMenus,signal}={}){
   signal?.throwIfAborted();
   if(busy)throw new InputError('先停止网页任务，再查看页面。');
   if(!handle||!status.connected){
    if(!reconnectUrl)throw new InputError('请先打开工作浏览器。');
    await this.open({url:requestedUrl||reconnectUrl,reuseExisting:true,existingOnly:true,background:true},signal);
   }
   let id;
   try{id=await selected(signal);}catch(error){
    if(error.code!=='BROWSER_PAGE_MISSING')throw error;
    // Explicit re-observation may adopt the unique original task address after
    // login replaced its tab. Do not navigate or guess among other records.
    await this.open({url:requestedUrl||reconnectUrl,reuseExisting:true,existingOnly:true,background:true},signal);
    id=await selected(signal);
   }
   const documentState=()=>call('evaluate_script',{pageId:id,function:TASK_PAGE_STATE,waitForStableDom:false},signal).then(evaluation);
   const documentKey=meta=>JSON.stringify([meta.url,meta.epoch,meta.frameDocuments||[]]);
   const ensureReady=meta=>{
    if(meta.ready===false)throw new InputError('任务页面正在载入，稍候会按新页面继续。','PAGE_LOADING',409);
    return meta;
   };
   let before=ensureReady(await documentState());
   if(exploreMenus){
    const before=evaluation(await call('evaluate_script',{pageId:id,function:PAGE_STATE,waitForStableDom:false},signal));
    const visited=[];
    for(;;){
     signal?.throwIfAborted();
     if(paused||controller.state().paused||busy)throw new InputError('网页探索已停止。','TASK_HELD',409);
     const result=evaluation(await call('evaluate_script',{pageId:id,
      function:menuExplorationScript({url:before.url,epoch:before.epoch,visited}),waitForStableDom:false},signal));
     if(result.error)throw new InputError('菜单探索期间页面已变化，请重新指导。','STALE_TARGET',409);
     if(result.done)break;
     visited.push(result.key);
    }
   }
   if(exploreMenus)before=ensureReady(await documentState());
   const meta=evaluation(await call('evaluate_script',{pageId:id,function:PAGE_OVERVIEW,waitForStableDom:false},signal));
   status={connected:true,pageTitle:meta.title,url:meta.url,error:''};reconnectUrl=meta.url;
   const observation=evaluation(await call('evaluate_script',{pageId:id,function:pageObservationScript(inspectMenus||exploreMenus),waitForStableDom:false},signal));
   meta.evidence=observation.evidence;meta.coverage=observation.coverage;
   const after=ensureReady(await documentState());
   if(documentKey(before)!==documentKey(after))
    throw new InputError('任务页面正在切换，请等待新页面就绪。','PAGE_LOADING',409);
   taskSnapshot={id,meta,attention:attention(meta,'manual')};
   if(meta.evidence.length)meta.text += '\n'+meta.evidence.map(e=>e.label).join('\n');
   meta.text=meta.text.slice(0,2400);
   if(!meta.text)throw new InputError('当前页没有可读取的文字。');
   controller.attention(attention(meta,'manual'));return controller.state();
  },
  async taskPage(step){
   if(!handle)throw new InputError('请先打开任务页面。');
   const id=await selected();
   let script=TASK_PAGE_STATE;
   if(step?.pageControl) {
    const snap=taskSnapshot;
    const target=snap?.id===id && snap.attention.page.id===step.pageId && /^p\d+$/.test(step.targetId)
      ?snap.meta.evidence[Number(step.targetId.slice(1))]:null;
    const check=matchesPageControl(target,step.pageControl)
      ?taskTargetScript({url:snap.meta.url,epoch:snap.meta.epoch,target,inspect:true,requireUnique:true,menuMatch:step.pageControl.menuMatch}):null;
    script=`()=>{const error=${check?`(${check})().error`:'true'};return {...(${TASK_PAGE_STATE})(),targetCurrent:!error,disclosureOpened:error==='disclosure_opened'}}`;
   }
   const meta=evaluation(await call('evaluate_script',{pageId:id,function:script,waitForStableDom:false}));
   return {key:JSON.stringify([id,meta.url,meta.epoch,meta.frameDocuments||[]]),ready:meta.ready!==false,pageTitle:meta.title,targetCurrent:meta.targetCurrent,disclosureOpened:meta.disclosureOpened};

  },
  async reviewPage(value={}){
   if(!handle||busy||paused||controller.state().paused)throw new InputError('任务页面当前无法检查。');
   const id=await selected();
   const index=/^p(\d+)$/.exec(value.targetId||'');
   const scopeTarget=taskSnapshot?.id===id&&taskSnapshot.attention.page.id===value.pageId&&index
    ?taskSnapshot.meta.evidence[Number(index[1])]:null;
   const meta=evaluation(await call('evaluate_script',{pageId:id,function:reviewSnapshotScript(scopeTarget),waitForStableDom:false}));
   const frame=frameIdentity(meta,id);
   reviewSnapshot={id,meta,scopeTarget};
   return {...meta,...frame,key:JSON.stringify([id,meta.url,meta.epoch]),geometry:frame.layoutKey,observedAt:Date.now()};
  },
  async reviewCue(item,scroll=false,signal){
   if(!handle||busy||paused||controller.state().paused)throw new InputError('任务页面当前无法定位。');
   const snap=reviewSnapshot,id=await selected(signal);
   if(!snap||snap.id!==id)throw new InputError('检查结果已过期。','STALE_REVIEW',409);
   if(scroll)await call('select_page',{pageId:id,bringToFront:true},signal);
   const result=await showCue(id,'review',owner=>reviewCueScript({url:snap.meta.url,epoch:snap.meta.epoch,scopeTarget:snap.scopeTarget,item,scroll,owner}),signal);
   if(result.error)throw new InputError('该项已变化，请重新检查。','STALE_REVIEW',409);
   return result;
  },
  async reviewHeatmap(regions,current=()=>true){
   if(!handle||busy||paused||controller.state().paused)throw new InputError('任务页面当前无法显示热图。');
   const snap=reviewSnapshot,id=await selected();
   if(!snap||id!==snap.id)throw new InputError('页面已改变，请重新查看热图。');
   if(!current())throw new InputError('任务已改变。');
   await call('select_page',{pageId:id,bringToFront:true});
   if(!current())throw new InputError('任务已改变。');
   const result=evaluation(await call('evaluate_script',{pageId:id,function:heatmapScript({url:snap.meta.url,epoch:snap.meta.epoch,
     scopeTarget:snap.scopeTarget,scopeId:snap.meta.scopeId,regions}),waitForStableDom:false}));
   if(!current()){await call('evaluate_script',{pageId:id,function:heatmapScript({clear:true}),waitForStableDom:false}).catch(()=>{});throw new InputError('任务已改变。');}
   return result;
  },
  async clearHeatmap(){
   if(handle&&reviewSnapshot)await call('evaluate_script',{pageId:reviewSnapshot.id,function:heatmapScript({clear:true}),waitForStableDom:false}).catch(()=>{});
  },
  async reviewGaze(target){
   if(!handle||busy||paused||controller.state().paused)return null;
   const id=await selected();if(id!==target.pageId)return null;
   const meta=evaluation(await call('evaluate_script',{pageId:id,function:GAZE_FRAME,waitForStableDom:false}));
   const frame=frameIdentity(meta,id);
   return meta.focused&&meta.visible&&frame.frameKey===target.frameKey&&frame.layoutKey===target.layoutKey?frame:null;
  },
  async clearTaskCue(kind){
   const record=cue;
   if(!record||(kind&&record.kind!==kind))return;
   if(handle)await removeCue(record);
   if(cue===record)cue=null;
  },
  async taskTarget(value,options={},signal){
   if(busy||paused||controller.state().paused)throw new InputError('页面当前不可定位。');
   const snapshot=taskSnapshot,index=/^p(\d+)$/.exec(value.targetId||'');
   if(!snapshot||snapshot.attention.page.id!==value.pageId||!index||!snapshot.meta.evidence[Number(index[1])])
    throw new InputError('页面依据已过期，请刷新当前步骤。','STALE_TARGET',409);
   const id=await selected(signal);if(id!==snapshot.id)throw new InputError('任务标签页已变化。','STALE_TARGET',409);
   const target=snapshot.meta.evidence[Number(index[1])];
   if(value.pageControl && !matchesPageControl(target,value.pageControl))throw new InputError('页面上的控件已经变化。','STALE_TARGET',409);
   const script=owner=>taskTargetScript({url:snapshot.meta.url,epoch:snapshot.meta.epoch,target,...options,menuMatch:value.pageControl?.menuMatch,requireUnique:!!value.pageControl,owner});
   const result=options.inspect
    ?evaluation(await call('evaluate_script',{pageId:id,function:script(),waitForStableDom:false},signal))
    :await showCue(id,'task',script,signal);
   if(result.error)throw new InputError('目标已变化、不唯一或不在当前视口，请刷新步骤或手动定位。','STALE_TARGET',409);
   return result;
  },
  async taskCue(value,signal){
   if(value.scroll)await call('select_page',{pageId:await selected(signal),bringToFront:true},signal);
   return this.taskTarget(value,{scroll:!!value.scroll},signal);
  },
  async expandTaskTarget(value,signal){
   await this.taskTarget(value,{inspect:true},signal);
   signal?.throwIfAborted();
   const snapshot=taskSnapshot,index=Number(value.targetId.slice(1));
   const target=snapshot?.meta.evidence[index];
   if(snapshot?.attention.page.id!==value.pageId||target?.ui.expanded!==false)
    throw new InputError('当前目标不是可展开的导航栏目。','STALE_TARGET',409);
   const id=await selected(signal);
   if(id!==snapshot.id)throw new InputError('任务标签页已变化。','STALE_TARGET',409);
   const result=evaluation(await call('evaluate_script',{pageId:id,
    function:menuExplorationScript({url:snapshot.meta.url,epoch:snapshot.meta.epoch,visited:[],target}),waitForStableDom:false},signal));
   if(result.unsupported===true && result.activated===false && result.expanded===false && !result.error){
    // Only an explicit no-dispatch capability result may keep manual guidance.
    // Revalidate again after the provider round trip, including modal scope.
    await this.taskTarget(value,{inspect:true},signal);signal?.throwIfAborted();
    return {manual:true,activated:false,expanded:false};
   }
   if(result.error||!result.activated||!result.expanded)throw new InputError('导航栏目已变化，请重新指导。','STALE_TARGET',409);
   await this.clearTaskCue();
   return {...result,expanded:true};
  },
  async openTaskTarget(value,signal){
   const meta=await this.taskTarget(value,{inspect:true},signal);
   signal?.throwIfAborted();
   if(meta.navigation){
    await this.clearTaskCue();signal?.throwIfAborted();
    const result=await this.taskTarget(value,{inspect:true,activateNavigation:meta.navigation},signal);
    signal?.throwIfAborted();
    if(!result.activated||!result.ready)throw new InputError('入口已打开，内容仍未稳定；请稍后重新指导，不要重复打开。','PAGE_LOADING',409);
    return result;
   }
   let policy;try{policy=actionPolicy('click',meta,meta.pageUrl);}catch{throw new InputError('当前入口的导航方式尚未确认。请按定位框在网页中打开，再继续指导。','NAVIGATION_MANUAL',409);}
   if(policy.operation!=='navigate'||policy.approval||/save|submit|delete|create|logout|token|password/i.test(new URL(policy.url).pathname+new URL(policy.url).search))
    throw new InputError('当前入口尚不能确认是普通页面、页签或只读表单导航。请按定位框在网页中打开，再继续指导。','NAVIGATION_MANUAL',409);
   await this.clearTaskCue();
   signal?.throwIfAborted();
   return this.open({url:policy.url,newTab:true},signal);
  },
  async beforeAction(signal){beforeActionPages=new Set(pagesIn(await call('list_pages',{},signal)).map(p=>p.id));},
  async afterAction(signal){
   if(!attached)return;
   const raw=await call('list_pages',{},signal);
   const candidates=pagesIn(raw).filter(p=>!beforeActionPages.has(p.id));
   // Only a single newly opened institutional tab from this explicit action can be adopted.
   if(candidates.length===1){
    const p=candidates[0];
    if(/^https:\/\/([a-z0-9-]+\.)*hkust-gz\.edu\.cn[/:]/i.test(p.url)){ownedPages.add(p.id);pageId=p.id;await call('select_page',{pageId,bringToFront:true},signal);}
   }
  },
  setBusy(value){busy=value;},
  setPaused(value){paused=value;},
  async settle(){await pollDone;await queue;},
  async close(){
   if(closing)return closing;
   paused=true;abort?.abort();
   closing=(async()=>{
    await opening?.catch(()=>{});await pollDone;await queue;
    if(handle&&cue)await removeCue(cue,true).catch(()=>{});
    cue=null;
    const owned=handle;handle=undefined;pageId=undefined;ownedPages.clear();reconnectUrl='';requestedUrl='';taskSnapshot=null;reviewSnapshot=null;
    await mcpScope?.dispose();mcpScope=undefined;
    if(owned)await owned.dispose();
    status={connected:false,pageTitle:'',url:'',error:''};paused=false;
   })().finally(()=>{closing=undefined;});return closing;
  },
  async dispose(){clearInterval(timer);await this.close();},
 };
}
