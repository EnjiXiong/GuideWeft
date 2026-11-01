import {randomUUID} from 'node:crypto';
import {InputError} from './attention.mjs';

export function parseGuide(value={}) {
  if (!value || typeof value!=='object' || Array.isArray(value)) throw new InputError('指南格式无效。');
  const text=typeof value.text==='string'?value.text.trim():'';
  const title=typeof value.title==='string'?value.title.trim():'';
  if(text.length>3000 || title.length>120) throw new InputError('指南片段最多 3000 字，标题最多 120 字。');
  if(text&&!title) throw new InputError('请填写指南标题或版本，便于核对依据。');
  let heading='提供的片段', paragraph=0;
  const evidence=[];
  for(const block of text.split(/\n\s*\n/).filter(Boolean)) {
    const lines=block.split('\n');
    if(/^#{1,6}\s+/.test(lines[0])) {heading=lines.shift().replace(/^#{1,6}\s+/,'').trim(); paragraph=0;}
    const body=lines.join('\n').trim(); if(!body)continue;
    for(let i=0;i<body.length;i+=600) {
      paragraph++;
      evidence.push({id:'d'+evidence.length,label:(title+' · '+heading+' · 段 '+paragraph).slice(0,160),
        text:body.slice(i,i+600),kind:'guide-excerpt',url:'',anchor:''});
    }
  }
  if(evidence.length>16)throw new InputError('指南分段过多，请只提供当前任务适用的片段。');
  return {title,text,evidence};
}

// Task guidance has no form-writing capability. Step completion is always attributed.
export function createTaskFlow({controller,browser,executor,intervalMs=1500}) {
  let active=false, id='', revision=0, guide=parseGuide(), current=null, completed=[], materials=[], busy=false, note='', error='';
  let operationAbort=null,ticking=false;
  let generation=0, seen=null, pageKey='', pendingPage='', timer, cancelled=false, dismissed=false;
  const state=()=>{sync();return structuredClone({active,id,revision,busy,stopped:cancelled,current,completed,materials,note,error,
    guideTitle:guide.title,guideText:guide.text,goal:active?controller.state().goal:'',dismissed});};
  function sync() {
    if(!active)return;
    const g=controller.state().guidance;
    if(cancelled)return;
    if(g===seen)return; seen=g;
    if(!g)return;
    const cited=new Set((g.references||[]).map(r=>r.id));
    const supplied=g.nextStep?.materials||[];
    // Keep a prior documentary requirement only when its evidence is cited again.
    // Page-only requirements expire across steps; edits/reset clear the ledger.
    const retained=materials.filter(m=>m.sourceIds.length&&m.sourceIds.every(id=>id.startsWith('d')&&cited.has(id)));
    const bySource=new Map(retained.map(m=>[[...m.sourceIds].sort().join('|'),m]));
    for(const m of supplied)bySource.set([...m.sourceIds].sort().join('|'),m);
    materials=[...bySource.values()].slice(-5);
    current=g.nextStep?{id:randomUUID(),status:'needs_review',origin:'suggested',
      instruction:g.nextStep.instruction,expectedObservation:g.nextStep.expectedObservation,
      preconditions:g.nextStep.preconditions,materials:structuredClone(materials),
      missing:g.missing,targetId:g.nextStep.targetId||null,pageId:g.pageId,
      references:g.references,sourceIds:g.nextStep.sourceIds}:null;
    dismissed=false; revision++;
    note=g.status==='clarification_needed'?'回答当前问题后继续。':g.status==='insufficient_evidence'?'依据不足，保留当前状态。':'当前建议尚未验证完成。';
  }
  function available() {
    if(busy||executor?.state().busy)throw new InputError('正在处理任务，请稍候或停止。','TASK_BUSY',409);
    if(controller.state().paused)throw new InputError('先恢复指导。','PAUSED',409);
  }
  function checkStep(value) {
    sync();
    if(!active||!current||value.stepId!==current.id)throw new InputError('步骤已经变化，请使用当前任务卡。','STALE_STEP',409);
  }
  async function clearCue(){await browser.clearTaskCue?.().catch(()=>{});}
  async function refresh(question='',automatic=false) {
    available();
    if(!active)throw new InputError('请先开始一个任务。');
    if(controller.state().userState.pending)throw new InputError('请先回答或暂缓当前问题。');
    current=null;seen=controller.state().guidance;busy=true; error='';cancelled=false;operationAbort=new AbortController();const ticket=++generation;
    try{
      await clearCue();await browser.overview();
      if(ticket!==generation)return state();
      const before=await browser.taskPage();pageKey=before.key;pendingPage='';
      await controller.ask({question:question||'请依据当前目标、指南和页面，给出现在需要完成的一步、所需材料，以及可定位的页面目标。',pin:true,currentPage:true});
      if(ticket!==generation)return state();
      const after=await browser.taskPage();
      if(after.key!==pageKey){current=null;seen=controller.state().guidance;pendingPage=after.key;note='页面已变化，正在等待新页面就绪。';return state();}
      sync();
      if(current?.targetId&&!dismissed&&!controller.state().composing)
        await browser.taskCue({pageId:current.pageId,targetId:current.targetId,scroll:false},operationAbort.signal).catch(()=>{});
      return state();
    }catch(e){
      if(ticket===generation){error=e instanceof InputError?e.message:'当前页面暂不可用，请重新查看。';}
      throw e;
    }finally{if(ticket===generation)busy=false;}
  }
  async function tick(){
    if(ticking||!active||busy||cancelled||executor?.state().busy||controller.state().paused||!browser.state().connected)return;
    ticking=true;
    try{
      const page=await browser.taskPage();if(!active||busy||cancelled)return;
      if(page.key!==pageKey){pendingPage=page.key;current=null;await clearCue();note='页面已变化，等待合适时机更新当前步骤。';}
      const c=controller.state();
      if(pendingPage&&!c.composing&&!c.userState.pending&&!c.userState.automaticHeld&&c.phase!=='thinking'){
        // One attempt per page transition; failures require a deliberate refresh.
        pageKey=pendingPage;pendingPage='';await refresh('',true);
      }
    }catch{}finally{ticking=false;}
  }
  if(intervalMs){timer=setInterval(()=>void tick(),intervalMs);timer.unref?.();}
  return {
    state,
    context:()=>({evidence:active?guide.evidence:[],taskProgress:active?{current,completed,materials}:null}),
    async start(value={}) {
      available();
      const goal=typeof value.goal==='string'?value.goal.trim():'';
      if(!goal||goal.length>200)throw new InputError('请填写要完成的任务（最多 200 字）。');
      let url;try{url=new URL(value.url);}catch{throw new InputError('请填写网站地址。');}
      if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw new InputError('只支持普通 HTTP/HTTPS 网页地址。');
      const nextGuide=parseGuide(value.guide);
      this.stop();
      id=randomUUID();active=true;guide=nextGuide;completed=[];materials=[];current=null;seen=null;note='正在打开任务页面。';error='';
      controller.goal(goal);controller.helpMode('steps');controller.automatic(false);controller.compose(false);controller.taskMode?.(true);
      busy=true;const ticket=++generation;cancelled=false;operationAbort=new AbortController();
      try{await browser.open({url:url.href,newTab:true},operationAbort.signal);if(ticket!==generation)return state();}
      catch(e){if(ticket===generation){error='任务页面未打开，请重试。';busy=false;}throw e;}
      if(ticket!==generation)return state();busy=false;
      return refresh();
    },
    refresh,
    async clarify(value){
      available();busy=true;const ticket=++generation;
      try{await controller.clarify(value);if(ticket===generation)sync();return state();}
      finally{if(ticket===generation)busy=false;}
    },
    async locate(value){
      available();checkStep(value);
      if(!current.targetId)throw new InputError('这一步没有可定位的页面目标。');
      operationAbort=new AbortController();
      const result=await browser.taskCue({pageId:current.pageId,targetId:current.targetId,scroll:true},operationAbort.signal);
      dismissed=false;return result;
    },
    async open(value){
      available();checkStep(value);if(!current.targetId)throw new InputError('这一步没有页面入口。');
      busy=true;const ticket=++generation;operationAbort=new AbortController();
      try{await browser.openTaskTarget({pageId:current.pageId,targetId:current.targetId},operationAbort.signal);if(ticket!==generation)return state();}
      finally{if(ticket===generation)busy=false;}
      if(ticket!==generation)return state();return refresh('已打开所选入口。请根据新页面继续当前任务，不把导航当作填写完成。');
    },
    async progress(value){
      available();checkStep(value);
      if(value.status==='completed'){
        completed.push({...current,status:'completed',origin:'user-confirmed'});completed=completed.slice(-12);current=null;revision++;
        return refresh('用户确认上一建议步骤已完成；这是用户陈述，不是系统验证。根据当前页核对可见结果并指导下一步，仍未知的字段保持未知。');
      }
      if(!['blocked','needs_review'].includes(value.status))throw new InputError('步骤状态无效。');
      current={...current,status:value.status,origin:'user'};revision++;await clearCue();return state();
    },
    async dismiss(){dismissed=true;await clearCue();return state();},
    stop(){operationAbort?.abort();generation++;busy=false;cancelled=true;note='已停止提示；任务和指南仍保留，可主动刷新继续。';controller.cancelGuidance?.();void clearCue();return state();},
    invalidate(){this.stop();current=null;completed=[];materials=[];seen=controller.state().guidance;revision++;return state();},
    reset(){this.stop();active=false;guide=parseGuide();current=null;completed=[];materials=[];seen=null;pageKey='';pendingPage='';controller.taskMode?.(false);revision++;return state();},
    close(){clearInterval(timer);this.reset();},
    tick,
  };
}
