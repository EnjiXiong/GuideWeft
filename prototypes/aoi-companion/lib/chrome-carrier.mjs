import {readFile} from 'node:fs/promises';
import { randomUUID, createHash } from 'node:crypto';
import { PAGE_STATE, POINTER_OBSERVER, PAGE_OVERVIEW, PAGE_EVIDENCE } from './chrome-observer.mjs';
import { InputError } from './attention.mjs';

const PREFIX='mcp__chrome-devtools-mcp__';
const ALLOWED=new Set(['new_page','list_pages','select_page','navigate_page','take_snapshot','evaluate_script','click','fill','press_key']);
export function evaluation(text) {
 const body=text.match(/```json\s*\n([\s\S]*?)\n```/)?.[1];
 if(!body)throw new Error('Chrome 未返回可验证的页面状态。');
 return JSON.parse(body);
}
export function pagesIn(text) {
 return [...text.matchAll(/^(\d+): (.+)$/gm)].map(m=>({id:Number(m[1]),selected:m[2].endsWith('[selected]')}));
}

// A model-free carrier keeps the official browser provider alive across guidance and tasks.
// Browser calls still pass through Harness's scoped tool pipeline and its cancellation policies.
export function createChromeCarrier(ctx,root,controller,{NativeToolExecutor,McpClient,createScope}) {
 let mcpScope,handle,opening,closing,abort,queue=Promise.resolve(),pageId,busy=false,paused=false,polling=false,pollDone=Promise.resolve(),timer;
 let status={connected:false,pageTitle:'',url:'',error:''};
 const permits=new Set(),ownedPages=new Set();
 const attached=process.env.SAGE_BROWSER_ATTACHED==='1';
 const initialUrl=process.env.SAGE_BROWSER_START_URL||'https://www.bing.com/';
 let beforeActionPages=new Set();
 async function ensure() {
  if(closing)throw new Error('工作浏览器正在关闭。');
  if(handle)return;
  if(opening)return opening;
  abort=new AbortController();
  opening=ctx.agents.create({sessionId:'sage-browser-'+randomUUID(),meta:{cwd:root},signal:abort.signal,
   agentOptions:ctx.agentDefaultModel.currentSelection(),
   setup(agentCtx,agent){
    agentCtx.tools.restrict({allow:[]});
    agentCtx.tools.setExecutor(new NativeToolExecutor(agentCtx,()=>1));
    agentCtx.tools.guard(exec=>exec.agent!==agent||!permits.has(exec.callId)||!ALLOWED.has(exec.name.slice(PREFIX.length))||!exec.name.startsWith(PREFIX)?'SAGE browser carrier accepts only its own fixed adapter calls.':undefined);
   },
  }).then(async h=>{
   try{if(attached){
    const config=JSON.parse(await readFile(process.env.SAGE_CHROME_CONFIG,'utf8'));
    const endpoint=new URL(config.endpoint);if(!['ws:','wss:'].includes(endpoint.protocol)||!['localhost','127.0.0.1'].includes(endpoint.hostname))throw new Error('SAGE requires a local Chrome endpoint.');
    mcpScope=createScope(ctx,h.agent);
    await mcpScope.ctx.plugin(McpClient,McpClient.Config({transport:'stdio',serverName:'chrome-devtools-mcp',command:process.execPath,args:[config.cli,'--ws-endpoint',config.endpoint,'--no-usage-statistics','--no-performance-crux'],cwd:root,toolCallTimeoutMs:30000,failOnStartupError:true,reconnect:{enabled:false}}));
   }handle=h;status={...status,connected:true,error:''};}
   catch(e){await mcpScope?.dispose();mcpScope=undefined;await h.dispose();throw e;}
  }).finally(()=>{opening=undefined;});
  return opening;
 }
 async function dispatch(name,args,signal) {
  await ensure();
  const combined=signal?AbortSignal.any([signal,abort.signal]):abort.signal;
  combined.throwIfAborted();
  if(!ALLOWED.has(name))throw new Error('Unsupported SAGE browser operation.');
  const id=randomUUID();permits.add(id);
  try {
   const batch=await ctx.tools.execute({agent:handle.agent,signal:combined,calls:[{type:'tool-call',id,name:PREFIX+name,arguments:JSON.stringify(args)}]});
   const result=batch.results[0]?.result;
   if(!result||result.isError)throw new Error('Chrome 操作未完成；请检查工作浏览器后重试。');
   combined.throwIfAborted();
   return result.content.filter(b=>b.type==='text').map(b=>b.text).join('\n');
  } finally {permits.delete(id);}
 }
 function call(name,args={},signal) {
  const work=queue.then(()=>dispatch(name,args,signal));queue=work.catch(()=>{});return work;
 }
 async function selected(signal,followFocus=false) {
  const all=pagesIn(await call('list_pages',{},signal));
  const pages=attached?all.filter(p=>ownedPages.has(p.id)):all;
  if(!pages.length)throw new Error('工作浏览器已关闭，请重新打开。');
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
   page:{id:digest(meta.url+'|'+meta.epoch),title:meta.title,outline:meta.outline,evidence:meta.evidence||[]},
   region:{id:digest(meta.label+'|'+meta.text),label:meta.label,excerpt:meta.text,...(meta.rect?{rect:meta.rect}:{})}};
 }
 async function poll(){
  if(polling||!handle||busy||paused||controller.state().paused)return;
  polling=true;
  try {
   const id=await selected(undefined,true);
   const meta=evaluation(await call('evaluate_script',{pageId:id,function:POINTER_OBSERVER,waitForStableDom:false}));
   if(busy||paused||controller.state().paused)return;
   if(meta){meta.evidence=evaluation(await call('evaluate_script',{pageId:id,function:PAGE_EVIDENCE,waitForStableDom:false}));status={...status,pageTitle:meta.title,url:meta.url,error:''};controller.attention(attention(meta));}
   else controller.clear({adapter:'chrome-cdp'});
  } catch(error){status.error='网页关注暂不可用；可重新打开工作浏览器。';controller.clear({adapter:'chrome-cdp'});}
  finally {polling=false;}
 }
 timer=setInterval(()=>{if(!polling)pollDone=poll();},1000);timer.unref?.();
 return {
  call,selected,
  state:()=>({...status}),
  async open(value={}){
   if(busy)throw new InputError('正在操作网页，请先停止任务。','EXECUTION_BUSY',409);
   if(closing)await closing;
   let id;
   if(attached && (!pageId||value.newTab)){
    const url=new URL(value.url||initialUrl);
    if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw new InputError('请输入 HTTP/HTTPS 网页地址。');
    const before=new Set(pagesIn(await call('list_pages')).map(p=>p.id));
    const pages=pagesIn(await call('new_page',{url:url.href}));
    const created=pages.filter(p=>!before.has(p.id));
    if(created.length!==1)throw new InputError('无法唯一识别新建测试标签页。');
    id=pageId=created[0].id;ownedPages.add(id);
   }else{
    const wasOpen=!!handle;id=await selected();
    if(!wasOpen||value.url){
     const url=new URL(value.url||initialUrl);
     if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw new InputError('请输入 HTTP/HTTPS 网页地址。');
     await call('navigate_page',{pageId:id,type:'url',url:url.href});
    }
   }
   await call('select_page',{pageId:id,bringToFront:true});
   const meta=evaluation(await call('evaluate_script',{pageId:id,function:PAGE_STATE,waitForStableDom:false}));
   status={connected:true,pageTitle:meta.title,url:meta.url,error:''};return this.state();
  },
  async overview(){
   if(busy)throw new InputError('先停止网页任务，再查看页面。');
   if(!handle)throw new InputError('请先打开工作浏览器。');
   const id=await selected();
   const meta=evaluation(await call('evaluate_script',{pageId:id,function:PAGE_OVERVIEW,waitForStableDom:false}));
   meta.evidence=evaluation(await call('evaluate_script',{pageId:id,function:PAGE_EVIDENCE,waitForStableDom:false}));
   if(meta.evidence.length)meta.text += '\n'+meta.evidence.map(e=>e.label).join('\n');
   meta.text=meta.text.slice(0,2400);
   if(!meta.text)throw new InputError('当前页没有可读取的文字。');
   controller.attention(attention(meta,'manual'));return controller.state();
  },
  async beforeAction(signal){beforeActionPages=new Set(pagesIn(await call('list_pages',{},signal)).map(p=>p.id));},
  async afterAction(signal){
   if(!attached)return;
   const raw=await call('list_pages',{},signal);
   const candidates=pagesIn(raw).filter(p=>!beforeActionPages.has(p.id));
   // Only a single newly opened institutional tab from this explicit action can be adopted.
   if(candidates.length===1){
    const p=candidates[0],line=raw.split('\n').find(l=>l.startsWith(p.id+':'))||'';
    if(/https:\/\/([a-z0-9-]+\.)*hkust-gz\.edu\.cn[/:]/i.test(line)){ownedPages.add(p.id);pageId=p.id;await call('select_page',{pageId,bringToFront:true},signal);}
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
    const owned=handle;handle=undefined;pageId=undefined;ownedPages.clear();
    await mcpScope?.dispose();mcpScope=undefined;
    if(owned)await owned.dispose();
    status={connected:false,pageTitle:'',url:'',error:''};paused=false;
   })().finally(()=>{closing=undefined;});return closing;
  },
  async dispose(){clearInterval(timer);await this.close();},
 };
}
