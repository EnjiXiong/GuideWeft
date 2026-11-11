import {createWorkflowProgress,previewRequest} from './workflow-progress.mjs';
import {needsRuleConfirmation} from './rule-handoff.mjs';
import {GOAL_MAX,QUESTION_MAX} from './input-limits.mjs';
import {GUIDANCE_CODES} from './guidance-diagnostics.mjs';
import {userFactSources} from './user-facts.mjs';
import {randomUUID,createHash} from 'node:crypto';
import {InputError,validateQuestion,validateGoal} from './attention.mjs';
import {validateTaskIntent,isExplicitStop} from './task-intent.mjs';
import {localTaskIntent} from './task-router.mjs';
import {createTaskReview,isReviewRequest} from './task-review.mjs';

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
export function createTaskFlow({controller,browser,executor,interpret,intervalMs=1500,intentTimeoutMs=0,
  localRouting=true,refreshReuseMs=30000,now=Date.now,modelStats=()=>null,modelDiagnostics=()=>[],guidanceDiagnostics=()=>[],speechState=()=>({})}) {
  let active=false, id='', revision=0, guide=parseGuide(), current=null, completed=[], materials=[], busy=false, note='', error='', clarificationChecks=[],continuationHold=null;
  const workflow=createWorkflowProgress();
  const businessGaps=new Map(),businessResolutions=new Map();let businessFactsRevision=0;
  const factHash=text=>createHash('sha256').update(text).digest('hex');
  const userFacts=()=>[{id:'task',text:controller.state().goal||''},...userFactSources(controller.state().userState.facts||[]),...(guidanceUserMessage?[{id:'message',text:guidanceUserMessage}]:[])];
  const isRuleGap=needsRuleConfirmation;
  function clearBusinessGaps(){businessGaps.clear();businessResolutions.clear();businessFactsRevision=0;clarificationChecks=[];}
  function resolveBusinessGap(field,basis,extra={}){
    const gap=businessGaps.get(field);if(!gap)return;
    businessGaps.delete(field);businessResolutions.set(field,{gap,basis,...extra});businessFactsRevision++;
  }
  function invalidateFactResolutions(){
    const facts=userFacts();
    for(const[field,proof]of businessResolutions){
      if(proof.basis!=='user-stated')continue;
      const fact=facts.find(f=>f.id===proof.factId);
      if(!fact||factHash(fact.text)!==proof.factHash){businessGaps.set(field,proof.gap);businessResolutions.delete(field);businessFactsRevision++;}
    }
  }
  let guidanceUserMessage='';
  let operationAbort=null,ticking=false;
  let turn={phase:'idle',action:null,question:'',notice:''}, pendingChange=null, guidanceTurn=null;
  let reusable=null, guidancePrevious=null, completionReport=null, pendingCompletion=null, guidanceReplan=null, guidanceNavigation=null;
  const turnHeld=()=>['interpreting','needs_clarification','error'].includes(turn.phase);
  const review=createTaskReview({now});let reviewWork=null;
  let generation=0, seen=null, pageKey='', pendingPage='', timer, cancelled=false, dismissed=false;
  const resolvedBusinessRules=()=>[...businessResolutions].filter(([,p])=>p.gap.kind==='rule_discrepancy').map(([field,p])=>({
    field,basis:p.basis,factId:p.factId,quote:p.quote,confirmation:p.confirmation,status:'user-reported-confirmation'
  }));
  const state=()=>{sync();return structuredClone({active,id,revision,busy,stopped:cancelled,turn,current,completed,materials,note,error,clarificationChecks,businessGaps:[...businessGaps.values()],resolvedBusinessRules:resolvedBusinessRules(),businessFactsRevision,workflow:workflow.state(),
    continuationHold,factCheckDiagnostics:modelDiagnostics(),guidanceDiagnostics:guidanceDiagnostics(),guideTitle:guide.title,guideText:guide.text,goal:active?controller.state().goal:'',dismissed,modelCalls:modelStats(),
    review:active&&!cancelled&&!continuationHold&&!turnHeld()&&!controller.state().paused&&!controller.state().userState.pending?review.state():null});};
  function fingerprint() {
    const c=controller.state(),a=c.attention;
    return createHash('sha256').update(JSON.stringify({page:a?.page,region:a?.region,goal:c.goal,
      userRevision:c.userState.revision,question:c.userState.pending?.id,guide:guide.text,mode:c.intention.mode,
      completed:completed.map(s=>s.id),businessFactsRevision})).digest('hex');
  }
  function sync() {
    if(!active)return;
    invalidateFactResolutions();
    const g=controller.state().guidance;
    if(cancelled||turnHeld())return;
    if(g===seen)return; seen=g;
    if(!g)return;
    if(g.factCheck)clarificationChecks=[...clarificationChecks,{...g.factCheck,documentKeyHash:factHash(pageKey)}].slice(-12);
    if(current)void clearCue();
    for(const item of (guidanceTurn==='answer_only'?[]:g.missing||[]).filter(item=>item.blocking)){
      if(businessGaps.has(item.field)&&(businessGaps.get(item.field).kind==='rule_discrepancy'||item.kind!=='rule_discrepancy'))continue;
      const fields=(controller.state().attention?.page?.evidence||[]).filter(entry=>entry.kind==='form-field'&&
        (entry.label===item.field||(entry.ui?.section+' · '+entry.label)===item.field));
      const entry=fields.length===1?fields[0]:null;
      businessGaps.set(item.field,{field:item.field,blocking:true,...(item.kind==='rule_discrepancy'?{kind:item.kind,discrepancy:structuredClone(item.discrepancy)}:{}),...(entry?{control:{label:entry.label,section:entry.ui?.section||'',widget:entry.ui?.widget,pageKey}}:{})});
      businessResolutions.delete(item.field);businessFactsRevision++;
    }
    for(const item of guidanceTurn==='answer_only'?[]:g.resolvedFacts||[]){
      const fact=userFacts().find(f=>f.id===item.factId);
      if(fact&&fact.text.includes(item.quote))resolveBusinessGap(item.field,fact.id==='message'?'user-message':'user-stated',{factId:fact.id,factHash:factHash(fact.text),quote:item.quote,...(item.confirmation?{confirmation:item.confirmation}:{})});
    }
    workflow.apply(g.workflow);
    const byMaterial=new Map(materials.map(m=>[JSON.stringify([m.label,[...m.sourceIds].sort()]),m]));
    for(const m of g.nextStep?.materials||[])byMaterial.set(JSON.stringify([m.label,[...m.sourceIds].sort()]),m);
    materials=[...byMaterial.values()];
    current=g.nextStep&&guidanceTurn!=='answer_only'?{id:randomUUID(),status:'needs_review',origin:'suggested',
      instruction:g.nextStep.instruction,expectedObservation:g.nextStep.expectedObservation,
      preconditions:g.nextStep.preconditions,materials:structuredClone(g.nextStep.materials||[]),workflowKey:g.nextStep.workflowKey,
      missing:g.missing,targetId:g.nextStep.targetId||null,pageId:g.pageId,pageKey,businessFactsRevision,
      ...(g.nextStep.uiAction?{uiAction:g.nextStep.uiAction}:{}),
      ...(g.nextStep.reviewItems?{reviewItems:g.nextStep.reviewItems}:{}),
      ...(g.nextStep.stopBeforeSubmit?{stopBeforeSubmit:true}:{}),
      ...(g.nextStep.pageControl?{pageControl:g.nextStep.pageControl}:{}),
      references:g.references,sourceIds:g.nextStep.sourceIds}:null;
    if(current)workflow.bind(current,controller.state().attention?.page);
    dismissed=false; revision++;
    note=g.preparationBoundary?'本次准备停在当前页面，尚未提交；内容仍需本人确认。':g.status==='clarification_needed'?'回答当前问题后继续。':g.status==='insufficient_evidence'?'需要核对当前页面或补充信息。':'当前建议尚未验证完成。';
  }
  function available() {
    if(busy||executor?.state().busy)throw new InputError('正在处理任务，请稍候或停止。','TASK_BUSY',409);
    if(controller.state().paused)throw new InputError('先恢复指导。','PAUSED',409);
  }
  function checkStep(value) {
    sync();
    if(!active||!current||value.stepId!==current.id)throw new InputError('步骤已经变化，请使用当前任务卡。','STALE_STEP',409);
  }
  async function clearCue(kind){await browser.clearTaskCue?.(kind).catch(()=>{});}
  async function checkReview(explicit=false){
    if(!browser.reviewPage)return state();
    if(reviewWork){await reviewWork;if(!explicit)return state();}
    if(!active||cancelled||continuationHold||turnHeld()||controller.state().paused)return state();
    const before=controller.state();
    if(explicit){available();if(before.userState.pending)throw new InputError('请先处理当前问题，再检查表单。');}
    const ticket=generation,old=review.state().notice?.id;
    reviewWork=(async()=>{
      try{
        const snapshot=await browser.reviewPage({targetId:current?.targetId,pageId:current?.pageId});
        if(ticket!==generation||!active||cancelled)return;
        review.update(snapshot);
        const c=controller.state(),s=speechState();
        const quiet=busy||executor?.state().busy||(c.composing&&!explicit)||c.userState.pending||c.phase==='thinking'
          ||s.busy||s.recording||['playing','synthesizing'].includes(s.tts?.phase);
        const notice=review.select({explicit,quiet,requirements:materials});
        if(old&&old!==review.state().notice?.id)await clearCue('review');
        if(notice){
          if(explicit){turn={phase:'resolved',action:'review',question:'',notice:'',route:'local_review'};revision++;}
          const target=review.target(notice.id);
          if(target&&!quiet&&ticket===generation)await browser.reviewCue(target,false,operationAbort?.signal).catch(()=>{});
        }
      }catch(e){if(ticket!==generation)return;review.invalidate();await clearCue('review');if(explicit)throw new InputError('当前页面无法检查，请稍后重试。','REVIEW_UNAVAILABLE',409);}
    })();
    try{await reviewWork;}finally{reviewWork=null;}
    return state();
  }
  function canExploreMenus(question) {
    const c=controller.state();
    const text=[c.goal,guide.text,...c.userState.facts.map(f=>f.text),question].join('\n')
      .replace(/(?:submit|提交|保存|送审)(?:[ /／、]*(?:submit|提交|保存|送审))*(?:按钮|控件|操作)?(?:都|均|一律)?(?:不要|请勿|禁止|不得)(?:再|自动|自行|替我)?(?:点击|点开|展开|打开)/gi,'');
    return !/(?:只|仅)(?:需|要|帮我|请)?(?:定位|指出)|(?:不要|请勿|禁止|不得|先别)(?:再|自动|自行|替我)?(?:点击|点开|展开|打开)(?!(?:提交|保存|送审))|\bonly (?:locate|point out)\b|\b(?:do not|don't|never) (?:click|open|expand)(?!\s+(?:submit|save)\b)\b/i.test(text);
  }
  function recordCompletion(step,pageChanged=false) {
    const c=controller.state(),control=step.pageControl;
    const label=control?.label||step.references.find(r=>r.id===step.targetId)?.label;
    const matches=c.attention?.page?.evidence?.filter(e=>e.label===label&&
      (!control||e.ui?.section===control.section&&e.ui?.widget===control.widget))||[];
    const field=!pageChanged&&step.pageId===c.attention?.page?.id&&matches.length===1?matches[0].ui?.fieldState:null;
    const expectedChoice=typeof control?.desiredChecked==='boolean'&&typeof field?.checked==='boolean';
    const observation=field?.invalid?'invalid':expectedChoice
      ?field.checked===control.desiredChecked?'present':'invalid'
      :field?.empty?'empty':field?'present':'unknown';
    const targetCurrent=!pageChanged&&step.pageKey===pageKey&&step.pageId===c.attention?.page?.id&&matches.length===1&&
      matches[0].ui?.enabled===true&&!matches[0].ui.ambiguous&&
      (!control?.recordRevision||control.recordRevision===matches[0].ui.recordRevision);
    const inspectAction=['read','locate'].includes(step.uiAction);
    const nativeBlocked=observation==='empty'||observation==='invalid';
    const choiceDisclosure=step.uiAction==='open' && control?.choiceDisclosure===true;
    const actionStatus=choiceDisclosure?(targetCurrent&&!matches[0].ui.readOnly&&matches[0].ui.expanded===true?'user-confirmed':'expansion-not-observed'):
      inspectAction?(targetCurrent?'user-confirmed':'target-not-current'):
      step.uiAction==='open'||!nativeBlocked?'user-confirmed':'native-contradiction';
    const nativeState=field?structuredClone(field):null;
    completionReport={step,actionStatus,observation,nativeState,targetCurrent,targetPresent:matches.length===1,pageChanged:pageChanged||step.pageId!==c.attention?.page?.id};
    // Reading or locating an empty entry can be completed by this user while
    // the native value remains empty/invalid. Never turn that report into a fill.
    workflow.complete(step,completionReport,c.attention,pageKey);
    if(actionStatus!=='user-confirmed')return;
    if(!pageChanged&&step.pageId===c.attention?.page?.id&&matches.length===1){
      // Presence plus this user's matching step report establishes readiness,
      // never the correctness of a private value that the reader does not expose.
      for(const[fieldName,gap]of businessGaps){
        const identity=gap.control;
        if(['fill','select','upload','read'].includes(step.uiAction)&&!isRuleGap(gap)&&observation==='present'&&identity&&identity.pageKey===step.pageKey&&
          identity.label===label&&identity.section===(control?.section||'')&&identity.widget===control?.widget)
          resolveBusinessGap(fieldName,'user-confirmed-present');
      }
      if(step.uiAction==='read')for(const item of step.reviewItems||[]){
        const source=c.attention.page.evidence.find(entry=>entry.id===item.sourceId);
        const gap=businessGaps.get(item.resolvesField),identity=gap?.control;
        const gapFields=identity?.pageKey===pageKey?c.attention.page.evidence.filter(entry=>
          entry.label===identity.label&&entry.ui?.section===identity.section&&entry.ui?.widget===identity.widget):[];
        const unready=entry=>entry?.ui?.fieldState?.empty||entry?.ui?.fieldState?.invalid;
        // A review may concern a different source than its cue target. Neither
        // that source nor the matching native gap may be cleared while unready.
        if(item.resolvesField&&gap?.kind!=='rule_discrepancy'&&step.sourceIds.includes(item.sourceId)&&source&&!unready(source)&&!gapFields.some(unready)&&
          [source.label,source.text].some(text=>text?.includes(item.quote)))resolveBusinessGap(item.resolvesField,'user-reviewed');
      }
    }
    if(!completed.some(item=>item.id===step.id))completed.push({...step,status:'completed',origin:'user-confirmed',nativeObservation:observation,nativeState});
    completed=completed.slice(-12);
  }
  async function refresh(question='',automatic=false,userTurn=null,reportedStep=null,navigation=null) {
    available();
    if(turnHeld())throw new InputError('请先说明这次要如何调整目标，或停止后继续原任务。','TASK_INTENT_PENDING',409);
    if(!active)throw new InputError('请先开始一个任务。');
    if(controller.state().userState.pending&&userTurn!=='answer_only')throw new InputError('请先回答或暂缓当前问题。');
    const reportToCheck=reportedStep||(!question&&!userTurn?pendingCompletion:null),previousPageKey=pageKey;
    if(reportToCheck)userTurn='completion_report';
    review.invalidate();const previous=current||reportToCheck,wasStopped=cancelled,completedBefore=completed.slice();
    const workflowBefore=workflow.checkpoint();
    const gapsBefore=structuredClone([...businessGaps]),resolutionsBefore=structuredClone([...businessResolutions]),factsRevisionBefore=businessFactsRevision;
    current=null;seen=controller.state().guidance;busy=true;note='正在核对已完成事项，准备下一步…'; error='';continuationHold=null;cancelled=false;operationAbort=new AbortController();const ticket=++generation;
    try{
      const allowMenus=userTurn!=='answer_only'&&canExploreMenus(question), expanded=new Set(),replans=new Set();
      let report=reportToCheck,replanQuestion='',inspectedMenus=false;
      for (;;) {
        await clearCue();
        if(ticket!==generation||cancelled)return state();
        await browser.overview({inspectMenus:guide.evidence.length>0||allowMenus,exploreMenus:allowMenus&&!inspectedMenus,signal:operationAbort.signal});
        if(ticket!==generation)return state();
        inspectedMenus=true;
        const before=await browser.taskPage();
        if(ticket!==generation)return state();
        pageKey=before.key;pendingPage='';
        workflow.observe(controller.state().attention.page);
        const key=fingerprint();
        if(!expanded.size&&!question&&!userTurn&&!wasStopped&&previous&&reusable?.key===key&&reusable.guidance===controller.state().guidance
            &&now()-reusable.at<refreshReuseMs) {
          current={...previous,id:randomUUID()};revision++;dismissed=false;
          turn={phase:'resolved',action:'follow_up',question:'',notice:'页面和任务信息未变化，沿用当前指导。',route:'fresh_evidence_reuse'};
          if(current.targetId&&!controller.state().composing)
            await browser.taskCue({pageId:current.pageId,targetId:current.targetId,pageControl:current.pageControl,scroll:false},operationAbort.signal).catch(()=>{});
          return state();
        }
        guidanceTurn=userTurn;guidanceUserMessage=['follow_up','answer_only'].includes(userTurn)?question:'';
        guidancePrevious=previous||reportToCheck;
        guidanceNavigation=navigation || (reportToCheck?.uiAction==='open' && reportToCheck.pageControl
          ? {source:'user-reported',label:reportToCheck.pageControl.label,section:reportToCheck.pageControl.section||'',widget:reportToCheck.pageControl.widget}
          : null);
        if(report){recordCompletion(report,before.key!==previousPageKey);report=null;}
        const request=question||'请按当前网页实际显示的名称指导下一步，结合指南核对办理意图、事实和材料。';
        const followup=replanQuestion?[request,replanQuestion].join('\n'):request;
        await controller.ask({question:replanQuestion&&followup.length>QUESTION_MAX?replanQuestion+'\n保留 taskProgress.replan.request 中的用户说明并继续处理。':followup,
          pin:true,currentPage:true,preserveQuestion:userTurn==='answer_only'});
        if(ticket!==generation)return state();
        const after=await browser.taskPage();
        if(ticket!==generation)return state();
        if(after.key!==pageKey){current=null;seen=controller.state().guidance;pendingPage=after.key;note='页面已变化，正在等待新页面就绪。';return state();}
        sync();
        const c=controller.state();let replan=c.guidance?.replan;
        const repeat=current&&workflow.suggest(current,c.attention.page,{afterReport:!!reportToCheck});
        if(repeat){
          current=null;reusable=null;
          replan={reason:'workflow_progress',targetIds:[],validation:{issue:repeat}};
          note='正在核对已记录的进度，避免重复操作。';
        }
        if(userTurn!=='answer_only'&&['already_satisfied','unfinished_fields','incomplete_observation','insufficient_step_detail','unconfirmed_review','unresolved_facts','clarification_fact_check','unsupported_action','workflow_progress'].includes(replan?.reason)){
          // Retry a rejected suggestion against fresh evidence; an identical rejection is a gap,
          // not task completion. Changed evidence or remaining targets may legitimately need another pass.
          const checkedTargets=(c.attention?.page?.evidence||[]).filter(entry=>replan.targetIds?.includes(entry.id)).map(entry=>
            [entry.kind,entry.label,entry.ui?.section,entry.ui?.widget,entry.ui?.enabled,entry.ui?.ambiguous,entry.ui?.fieldState]);
          // A clock or unrelated field changing is not progress on this factual
          // question. Only its own target, document and source version can retry.
          const rejection=JSON.stringify(['clarification_fact_check','unsupported_action'].includes(replan.reason)
            ?[pageKey,replan.reason,replan.validation?.issue,replan.validation?.matchKey,checkedTargets]
            :[pageKey,replan.reason,replan.validation?.issue||null,[...(replan.targetIds||[])].sort(),c.attention?.page?.evidence,c.attention?.page?.coverage]);
          if(!replans.has(rejection)){
            replans.add(rejection);reusable=null;
            replanQuestion=replan.reason==='workflow_progress'
              ?'根据 taskProgress.workflow 继续原任务。用户提前填写的项目若当前已非空/勾选，可在相应 requirement 中用当前 targetId 和引用该 p 的 sourceIds 更新观察；不要让已填项被 pending 误挡住。不要重做已记录的填写、保存或附件操作。若 validation.requirementKeys 指定前置项，先用其中那项的 currentKey 和当前结果做具体 read 核对；不能另起 key 或改掉依赖关系绕过。reported 应对保存结果作具体 read 核对；observed/checked 保留并继续独立未完成事项。deferred 只在用户明确预览时略过，不能当真实完成。预览时仍需处理 requirementKeys 指出的非略过事项；如果在材料弹窗，先用已观察的返回入口接续外层页面，不要停在附件页。若 check 只是核对被略过的材料，更新其 verifies 为真正受检的材料 keys；不要把仅仅排在材料之后的日期、验收或总体核对误归为材料检查。所有非略过项目处理后，预览已到最后可见入口时用 previewBoundary:true 结束预览并列出真实待办，不可用 preparationBoundary。相同证据下仍无法推进时，明确说明卡在哪个结果/入口，不要在两个操作间循环。'
              :replan.reason==='clarification_fact_check'
              ?(replan.validation?.issue==='review_existing_entry'?'保留原目标。拟提出的问题索取的是当前已有字段内容，值未提供给SAGE且无需再次透露。请对该具体字段给出与原始材料核对的read，不能把非空当语义正确或规则资格证明。':'保留原目标。问前核对发现已提供的用户原话可回答刚才的问题。请使用taskProgress.providedFactMatches中的当前有效来源，重新给出有页面依据的一步，不要再次索取该事实；若确有不同对象或实际歧义，应明确区分，不能猜值。')
              :replan.reason==='unsupported_action'
              ?'保留原目标。上一项动作与其目标控件类型不匹配，未执行任何操作。重新读取当前每个p证据的kind和ui.widget：fill只能对应可写form-field；搜索按钮、普通按钮、链接与直接树项/卡片点击使用open。若要输入搜索词，选择当前实际输入框的targetId并给出已有来源的值，不要把输入指令指向搜索按钮。不得猜测不存在的字段、篡改控件类型或把被拒绝的动作当作完成。'
              :replan.reason==='already_satisfied'
              ?'刚才建议的选项已经符合当前页面状态。保留原目标，重新核对当前页面并选择下一项仍需填写、上传或核对的要求；不要再操作已满足的选项。'
              :replan.reason==='unfinished_fields'
              ?'当前页面仍有必填或无效项。保留原目标，根据刚刚读取的页面，直接定位下一项并说明需要填写或上传什么；不要宣告任务完成。'
              :replan.reason==='unconfirmed_review'
              ?'保留原目标。当前还没有用户确认的最终核对；零输入框的摘要页不代表准备完成。先继续其它可达的未完成要求；确已到最终核对页时，给出有当前页面依据的read、具体reviewItems和stopBeforeSubmit，让用户核对后确认，之后才能结束本次准备。'
              :replan.reason==='unresolved_facts'
              ?'保留原目标。仍有已知必要业务事实未确认，请针对该事实给出具体核对动作或只问一个必要问题；最终read确认不能替代这些缺口，不要结束准备。'
              :replan.reason==='insufficient_step_detail'
              ?'保留原目标。上一项缺少可执行的具体内容：填写时给出已有来源的值，描述类字段可用 valueParts 引用用户原话组成待确认建议；核对时用 reviewItems 指明当前资料及对照依据。未知必要值只追问一个问题。不要重复裸字段名或使用“上述文字”。'
              :'当前页面的观察范围仍不完整。保留原目标，结合 coverage 和已经观察到的控件，从有证据的资料区入口继续核对并说明需要填写或上传什么；若缺少必要事实，只追问一个问题。不要虚构目标或宣告任务完成。';
            const reviewRepairs={choice_value_not_grounded:'请在valueText中使用当前options中的完整选项，并给出已有用户事实或适用指南的依据；若依据真正缺失或有歧义再提必要问题，不要重复打开已展开的列表。',choice_options_not_observed:'当前combobox没有明确可用的选项观察。不要重复展开已展开控件，也不要借expectedObservation命名未观察到的选项；只依据当前可见控件继续核对或说明具体观察缺口。',review_only_caption:'最终reviewItems应引用具体字段或资料内容，不能只引用栏目标题或按钮名称；仍有独立可达要求时继续处理。',missing_review_items:'请提供具体reviewItems，逐项引用当前p证据中的短原文；最终read也必须有这些核对项。',too_many_review_items:'一次核对最多4项，每项必须有当前页面依据。',uncited_review_source:'reviewItems的sourceId必须是当前p证据且列入nextStep.sourceIds。',review_quote_not_observed:'原引用不在对应当前p证据中。请从该证据的reviewFragments选择fragmentId并省略quote，由系统逐字使用已观察原文；不要改写标点、数字或拼接来源。',unknown_review_fragment:'fragmentId必须来自当前对应sourceId的reviewFragments，不能复用旧页面或其它来源的ID。',conflicting_review_quote:'fragmentId和quote不一致。选择当前reviewFragments中的ID并省略自由quote，不要改写已观察内容。',unknown_business_gap:'resolvesField必须逐字对应taskProgress.businessGaps中仍待确认的field。',rule_review_without_source:'规则或资格缺口必须有已引用指南中的具体规则作为expectedText，不能用泛泛核对或字段非空替代。',review_expected_not_supplied:'reviewItems.expectedText必须逐字来自用户已提供事实或已引用指南；未知时省略它，明确请用户对照原始材料，不能猜值。'};
            reviewRepairs.rule_consultation_required='这是网页与指南的业务规则出入；字段非空或对照旧指南不能解决。请保留待确认状态，用相关人员确认后用户提供的原话作为依据，再核对当前页面继续。';
            reviewRepairs.material_names_only='材料标签只说明文件和适用条件，不包含上传到某页签等页面操作。按实际票据类型选用的不同凭证合为一项并写明按类型选用；共同导师等条件性材料保留“如适用”。实际上传入口另用当前已观察p控件定位，不让用户寻找仅在旧指南出现的名称。';
            const repair=reviewRepairs[replan.validation?.issue];if(repair)replanQuestion+=' '+repair;
            guidanceReplan={request:question,instruction:replanQuestion,...(replan.validation?{validation:replan.validation}:{})};
            continue;
          }
        }
        if(replan?.reason==='workflow_progress'&&!current){note=c.guidance?.summary||'当前进度需要核对；已保留完成记录，请查看任务进度。';continuationHold={kind:'progress_reconciliation',message:note};await clearCue();return state();}
        if(allowMenus&&current?.pageControl?.expanded===false&&current.pageControl.widget!=='combobox'&&browser.expandTaskTarget){
          const branch=JSON.stringify([current.pageId,current.pageControl.label,current.pageControl.section]);
          if(!expanded.has(branch)){
            expanded.add(branch);
            const expansion=await browser.expandTaskTarget({pageId:current.pageId,targetId:current.targetId,pageControl:current.pageControl},operationAbort.signal);
            if(ticket!==generation)return state();
            if(!(expansion?.manual===true && expansion.activated===false && expansion.expanded===false)){
              if(expansion?.expanded!==true)throw new InputError('栏目展开结果尚未确认，请重新查看页面。','STALE_TARGET',409);
              current=null;seen=controller.state().guidance;
              continue;
            }
            // Keep the grounded visible step and its ordinary cue when this
            // disclosure is supported only for the user to open manually.
          }
        }
        if(reportToCheck)pendingCompletion=null;
        reusable=current?{key:fingerprint(),at:now(),guidance:controller.state().guidance}:null;
        if(current?.targetId&&!dismissed&&!controller.state().composing)
          await browser.taskCue({pageId:current.pageId,targetId:current.targetId,pageControl:current.pageControl,scroll:false},operationAbort.signal).catch(()=>{});
        return state();
      }
    }catch(e){
      if(ticket===generation){
        error=e instanceof InputError?e.message:'当前页面暂不可用，请重新查看。';
        if(e.code==='PAGE_LOADING'){
          current=null;controller.retirePageControl(controller.state().guidance);
          pendingPage=pageKey||'loading';note='页面正在加载，内容就绪后继续指导。';
        }else current ||= previous;
        completed=completedBefore;workflow.restore(workflowBefore);
        businessGaps.clear();for(const[field,gap]of gapsBefore)businessGaps.set(field,gap);
        businessResolutions.clear();for(const[field,proof]of resolutionsBefore)businessResolutions.set(field,proof);
        businessFactsRevision=factsRevisionBefore;
        pendingCompletion=reportToCheck||pendingCompletion;
        seen=controller.state().guidance;reusable=null;
        if(e instanceof InputError&&(e.code==='FACT_CHECK_UNAVAILABLE'||e.code==='MODEL_ERROR'||GUIDANCE_CODES.includes(e.code))){
          // Never publish unchecked guidance or sync its suggested facts.
          // The normal rollback above keeps the report retryable on fresh input.
          current=null;continuationHold={code:e.code==='FACT_CHECK_UNAVAILABLE'?e.code:'GUIDANCE_UNAVAILABLE'};
          if(e.code!=='FACT_CHECK_UNAVAILABLE')error='指导暂时中断，原目标、资料和完成报告仍保留；请说“继续”重新指导。';
          note=error;revision++;
          await clearCue();
          if(ticket!==generation)return state();
          busy=false;
          return state();
        }
      }
      throw e;
    }finally{if(ticket===generation){busy=false;guidanceTurn=null;guidanceUserMessage='';guidancePrevious=null;completionReport=null;guidanceReplan=null;guidanceNavigation=null;}}
  }
  async function tick(){
    if(ticking||!active||busy||cancelled||continuationHold||turnHeld()||executor?.state().busy||controller.state().paused||!browser.state().connected)return;
    ticking=true;const ticket=generation;
    try{
      const watched=current,guidance=controller.state().guidance;
      const page=await browser.taskPage(watched);if(ticket!==generation||!active||busy||cancelled||watched!==current)return;
      if(page.ready===false){
        reusable=null;review.invalidate();
        if(current){controller.retirePageControl(guidance);current=null;seen=controller.state().guidance;await clearCue();}
        if(ticket!==generation||cancelled)return;
        pendingPage=page.key;note='页面正在加载，内容就绪后继续指导。';
        return;
      }
      if(page.key===pageKey && page.targetCurrent===false && watched?.pageControl){
        reusable=null;review.invalidate();controller.retirePageControl(guidance);sync();
        await clearCue();
        if(ticket!==generation||cancelled)return;
        if (!page.disclosureOpened) return;
        pendingPage=page.key; // Re-observe the newly visible menu without marking business progress.
      }
      if(page.key!==pageKey){
        review.reset({keepCoverage:true});void browser.clearHeatmap?.();pendingPage=page.key;current=null;
        await clearCue();
        if(ticket!==generation||cancelled)return;
        note='页面已变化，等待合适时机更新当前步骤。';
      }
      const c=controller.state();
      if(pendingPage&&!c.composing&&!c.userState.pending&&!c.userState.automaticHeld&&c.phase!=='thinking'){
        // One attempt per page transition; failures require a deliberate refresh.
        pageKey=pendingPage;pendingPage='';await refresh('',true);
      }
      if(!pendingPage&&!busy&&!turnHeld())await checkReview();
    }catch{}finally{ticking=false;}
  }
  if(intervalMs){timer=setInterval(()=>void tick(),intervalMs);timer.unref?.();}
  return {
    state,
    context:()=>({evidence:active?guide.evidence:[],taskProgress:active?{pageKey,workflow:workflow.state(),...(guidanceUserMessage?{userMessage:guidanceUserMessage}:{}),businessGaps:[...businessGaps.values()],resolvedBusinessRules:resolvedBusinessRules(),businessFactsRevision,current:current||guidancePrevious,completed,materials,userTurn:guidanceTurn,completionReport,...(guidanceNavigation?{navigation:guidanceNavigation}:{}),...(guidanceReplan?{replan:guidanceReplan}:{})}:null}),
    async start(value={}) {
      available();
      const goal=validateGoal(value?.goal);
      if(!goal)throw new InputError('请填写要完成的任务（最多 '+GOAL_MAX+' 字）。');
      let url;try{url=new URL(value.url);}catch{throw new InputError('请填写网站地址。');}
      if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw new InputError('只支持普通 HTTP/HTTPS 网页地址。');
      const nextGuide=parseGuide(value.guide);
      this.stop();review.reset();
      id=randomUUID();active=true;guide=nextGuide;workflow.reset();clearBusinessGaps();completed=[];materials=[];current=null;seen=null;note='正在打开任务页面。';error='';
      controller.goal(goal);controller.helpMode('steps');controller.automatic(false);controller.compose(false);controller.taskMode?.(true);
      busy=true;const ticket=++generation;cancelled=false;operationAbort=new AbortController();
      try{await browser.open({url:url.href,newTab:true,reuseExisting:true},operationAbort.signal);if(ticket!==generation)return state();}
      catch(e){if(ticket===generation){error=e instanceof InputError?e.message:'任务页面未打开，请重试。';busy=false;}throw e;}
      if(ticket!==generation)return state();busy=false;
      return refresh();
    },
    refresh,
    async shortcut(value={},beforeDispatch=()=>{}) {
      sync();available();
      if(!['next','refresh'].includes(value.action))throw new InputError('快捷操作无效。');
      if(!active||value.taskId!==id||value.revision!==revision||value.stepId!==(current?.id??null)
          ||value.stopped!==cancelled)throw new InputError('任务已变化，请查看当前步骤后重试。','STALE_TASK',409);
      const c=controller.state(),s=speechState();
      if(turnHeld()||c.userState.pending||c.phase==='thinking'||executor?.state().pending||s.busy||s.recording)
        throw new InputError('请先处理当前问题或操作。','TASK_HELD',409);
      if(value.action==='next'&&(!current||cancelled||review.state().notice))
        throw new InputError('请先查看当前步骤或核对提醒。','TASK_HELD',409);
      // Identity and interruption guards run before stopping TTS or changing progress.
      beforeDispatch();
      return value.action==='next'?this.progress({stepId:current.id,status:'completed'}):refresh();
    },
    async message(value={}) {
      sync();
      if(!active||value.taskId!==id||value.revision!==revision)
        throw new InputError('任务已变化，请查看当前任务后重新发送。','STALE_TASK',409);
      if(typeof value.text!=='string'||!value.text.trim())throw new InputError('请填写这次的目标或问题。');
      const text=validateQuestion(value.text);
      if(isExplicitStop(text)) {this.stop();turn.action='stop';turn.notice='已停止指导，任务仍保留。';return state();}
      available();
      const pending=controller.state().userState.pending;
      if((value.questionId??null)!==(pending?.id??null))throw new InputError('当前问题已变化，请重新查看。','STALE_CLARIFICATION',409);
      const previewAction=previewRequest(text);
      if(previewAction&&!pending){
        if(previewAction==='resume')workflow.resume();
        else if(!current||!workflow.defer(current.workflowKey,{allMaterials:/(?:附件|材料).*(?:都|全部)|(?:都|全部).*(?:附件|材料)/.test(text)}))throw new InputError('请先查看要略过的当前步骤。');
        return refresh(text,false,'follow_up');
      }
      if(!pendingChange&&isReviewRequest(text))return checkReview(true);
      review.invalidate();
      const userBefore=controller.state().userState,facts=userBefore.facts;
      const input={text,goal:controller.state().goal,pendingQuestion:pending,pendingChange,facts};
      const local=localRouting?localTaskIntent(input):null;
      if(local?.acknowledge) {
        turn={phase:'resolved',action:'follow_up',question:'',route:local.route,notice:'正在核对这一步并查看下一项。'};
        if(current)return this.progress({stepId:current.id,status:'completed'});
        if(pendingCompletion)return refresh('',false,'completion_report',pendingCompletion);
        return refresh('用户说「'+text+'」。请根据当前页面核对进度，继续原目标并指出下一项需要填写或上传的内容。',false,'completion_report');
      }
      // A transient failure retains the user's report. An ordinary continuation
      // re-observes that report, rather than silently leaving it behind while
      // planning a new step. It never treats an unreported step as completed.
      if(local?.route==='explicit_continue' && pendingCompletion){
        turn={phase:'resolved',action:'follow_up',question:'',route:local.route,notice:'正在重新核对已报告的步骤并继续原任务。'};
        return refresh('',false,'completion_report',pendingCompletion);
      }
      if(!local&&!interpret)throw new InputError('意图判断暂不可用，可用开始新任务明确设置目标。','TASK_INTENT_UNAVAILABLE',503);
      const priorStep=current;
      current=null;seen=controller.state().guidance;revision++;
      controller.cancelGuidance?.();busy=true;cancelled=false;error='';
      const ticket=++generation, abort=new AbortController();operationAbort=abort;
      turn={phase:'interpreting',action:null,question:'',notice:'正在判断这次请求…'};
      let onAbort,plan;
      const timer=intentTimeoutMs>0?setTimeout(()=>abort.abort(),intentTimeoutMs):null;
      try {
        await clearCue();
        if(ticket!==generation)return state();
        if(abort.signal.aborted)throw new InputError('意图判断超时，目标尚未更改。请重试。','TASK_INTENT_ABORTED',408);
        const result=await Promise.race([
          local?Promise.resolve(local):interpret(input,abort.signal),
          new Promise((_,reject)=>{onAbort=()=>reject(new InputError('意图判断超时或已取消，目标尚未更改。请重试。','TASK_INTENT_ABORTED',408));
            if(abort.signal.aborted)onAbort();else abort.signal.addEventListener('abort',onAbort,{once:true});})
        ]);
        if(ticket!==generation)return state();
        if(abort.signal.aborted)throw new InputError('意图判断已取消，目标尚未更改。','TASK_INTENT_ABORTED',408);
        plan=validateTaskIntent(result.raw,text,facts);
        turn={phase:plan.action==='clarify'?'needs_clarification':'resolved',action:plan.action,
          question:plan.question||'',notice:'',model:result.model||'',route:result.route||'model'};
      } catch(e) {
        if(ticket!==generation)return state();
        error=e instanceof InputError?e.message:'意图判断失败，目标尚未更改。请重试或停止后继续原任务。';
        turn={phase:'error',action:null,question:'',notice:error};note=error;
        throw new InputError(error,e instanceof InputError?e.code:'TASK_INTENT_MODEL',e instanceof InputError?e.status:502);
      } finally {
        clearTimeout(timer);if(onAbort)abort.signal.removeEventListener('abort',onAbort);
        if(ticket===generation)busy=false;
      }
      if(ticket!==generation)return state();
      if(plan.action==='clarify') {pendingChange={text,question:plan.question};note=plan.question;return state();}
      pendingChange=null;
      if(plan.action==='stop') {this.stop();turn.action='stop';turn.notice='已停止指导，任务仍保留。';return state();}
      if(plan.action==='replace_goal') {
        review.reset();
        // The interpreter may select only literal user text. Invalidate all old
        // task identities, answers and derived progress before fresh guidance.
        id=randomUUID();workflow.reset();clearBusinessGaps();completed=[];materials=[];current=null;seen=null;pendingCompletion=null;pendingPage='';revision++;
        controller.goal(plan.goal);controller.helpMode('steps');
        turn.notice='目标已更新，旧任务信息和进度已清除；指南保留供核对。';
        return refresh(text,false,'replace_goal');
      }
      if(['edit_fact','delete_fact'].includes(plan.action)) {
        review.reset();
        const user=controller.state().userState;
        if(user.revision!==userBefore.revision||!user.facts.some(f=>f.id===plan.factId))
          throw new InputError('任务信息已经变化，请重新发送。','STALE_PROGRESS',409);
        const updated=user.facts.flatMap(f=>{
          if(f.id!==plan.factId)return [f.text];
          if(plan.action==='delete_fact')return [];
          return [f.origin==='clarification-answer'&&typeof f.question==='string'
            ?{id:f.id,answer:plan.factQuote}:plan.factQuote];
        });
        controller.progress({action:'update',revision:user.revision,facts:updated,topics:[]});
        invalidateFactResolutions();workflow.invalidateFacts([plan.factId,'task']);clarificationChecks=[];
        completed=[];materials=[];current=null;seen=null;reusable=null;pendingCompletion=null;pendingPage='';revision++;
        turn.notice=plan.action==='delete_fact'?'已删除这条任务信息，并清除旧对话和相关进度。':'已更新这条任务信息，并清除旧对话和相关进度。';
        // Do not send deleted text back to guidance as a new user message.
        return refresh('用户已修改任务信息。仅依据现在保留的信息重新指导；已删除内容保持未知。',false,plan.action);
      }
      if(plan.action==='add_fact'&&pending)return this.clarify({id:pending.id,answer:text});
      if(plan.action==='add_fact'){
        controller.rememberTaskFact(plan.factQuote);
        invalidateFactResolutions();reusable=null;
        current=priorStep;
        turn.notice='补充信息已记下，正在核对当前页面并继续原任务。';
        return refresh(text,false,'follow_up');
      }
      if(plan.action==='answer_only')return refresh(text,false,'answer_only');
      if(pending)return this.clarify({id:pending.id,answer:text});
      current=priorStep;
      return refresh(text,false,'follow_up');
    },
    async clarify(value){
      if(turnHeld())throw new InputError('请先说明这次目标调整，旧问题已暂缓。','TASK_INTENT_PENDING',409);
      available();busy=true;const ticket=++generation;
      try{
        await controller.clarify(value,{deferGuidance:true});
        if(ticket!==generation)return state();
        sync();
      }finally{if(ticket===generation)busy=false;}
      if(ticket!==generation || value.skip===true || !controller.state().guidance)return state();
      return refresh('',false,'follow_up');
    },
    async locate(value){
      available();checkStep(value);
      if(!current.targetId)throw new InputError('这一步没有可定位的页面目标。');
      operationAbort=new AbortController();
      const result=await browser.taskCue({pageId:current.pageId,targetId:current.targetId,pageControl:current.pageControl,scroll:true},operationAbort.signal);
      dismissed=false;return result;
    },
    async open(value){
      available();checkStep(value);if(!current.targetId)throw new InputError('这一步没有页面入口。');
      const opening=current;
      busy=true;const ticket=++generation;operationAbort=new AbortController();
      try{await browser.openTaskTarget({pageId:opening.pageId,targetId:opening.targetId,pageControl:opening.pageControl},operationAbort.signal);if(ticket!==generation)return state();}
      finally{if(ticket===generation)busy=false;}
      if(ticket!==generation)return state();return refresh('已打开所选入口。请根据新页面继续当前任务，不把导航当作填写完成。',false,null,null,
        {source:'browser-opened',label:opening.pageControl?.label||'',section:opening.pageControl?.section||'',widget:opening.pageControl?.widget||''});
    },
    async progress(value){
      available();checkStep(value);
      if(value.status==='completed'){
        const reported=current;
        revision++;
        return refresh('用户报告上一项动作已完成。先核对当前页面和 completionReport：read/locate/open 的 actionStatus=user-confirmed 只确认阅读、定位或导航动作，不代表已填写或勾选；保留 nativeState/observation 中的空值、无效和未勾状态，继续相应填写/选择等剩余要求，不因空值重发已完成的阅读/定位。fill/select/upload 的 native-contradiction 仍需继续原输入要求；target-not-current 先核对当前目标；expansion-not-observed 表示尚未观察到选择框展开，不能当作已选值。按原目标说明下一项内容并定位控件，不能据动作确认结束全表。',false,'completion_report',reported);
      }
      if(!['blocked','needs_review'].includes(value.status))throw new InputError('步骤状态无效。');
      current={...current,status:value.status,origin:'user'};revision++;await clearCue();return state();
    },
    async dismiss(){dismissed=true;await clearCue();return state();},
    review:()=>checkReview(true),
    async reviewLocate(value){available();const target=review.target(value.id);if(!target||cancelled)throw new InputError('检查结果已变化，请重新检查。','STALE_REVIEW',409);return browser.reviewCue(target,true,operationAbort?.signal);},
    async reviewDismiss(value){review.dismiss(value.id);await clearCue('review');return state();},
    async heatmap(){
      available();if(!active||cancelled||turnHeld())throw new InputError('先开始或继续一个任务。');
      const ticket=generation;
      const snapshot=await browser.reviewPage({targetId:current?.targetId,pageId:current?.pageId});
      if(ticket!==generation||cancelled)throw new InputError('任务已改变。');
      review.update(snapshot);const regions=review.state().attention.regions;
      if(!regions.length)throw new InputError('当前页面尚无可绘制的表单区域。');
      return browser.reviewHeatmap(regions,()=>ticket===generation&&!cancelled&&!controller.state().paused);
    },
    async observeCoverage(target,point,capturedAt,stillCurrent=()=>true){
      const ticket=generation;
      const snapshot=await browser.reviewPage({targetId:current?.targetId,pageId:current?.pageId});
      if(ticket!==generation||cancelled||!active||turnHeld())return false;
      review.update(snapshot);
      const frame=await browser.reviewGaze?.(target);
      if(ticket!==generation||cancelled||!frame||!stillCurrent())return false;
      return review.coverage({...frame,point,capturedAt});
    },
    clearCoverage:()=>review.clearCoverage(),
    reviewActive:()=>active&&!cancelled&&!continuationHold&&!turnHeld(),
    async observeGaze(target,point,radius,capturedAt){const ticket=generation;const frame=await browser.reviewGaze?.(target);if(ticket!==generation||!frame||cancelled)return false;return review.gaze({...frame,point,radius,capturedAt});},
    reviewSignalLost:()=>review.signalLost(),
    stop(){continuationHold=null;void browser.clearHeatmap?.();review.invalidate();review.signalLost();reusable=null;guidanceTurn=null;guidanceUserMessage='';guidancePrevious=null;completionReport=null;pendingCompletion=null;guidanceReplan=null;guidanceNavigation=null;operationAbort?.abort();generation++;busy=false;cancelled=true;pendingChange=null;turn={phase:'cancelled',action:null,question:'',notice:''};note='已停止提示；任务和指南仍保留，可主动刷新继续。';controller.cancelGuidance?.();void clearCue();return state();},
    invalidate(){this.stop();workflow.invalidateFacts(['task',...userFacts().map(f=>f.id)]);invalidateFactResolutions();clarificationChecks=[];current=null;completed=[];materials=[];seen=controller.state().guidance;revision++;return state();},
    reset(){this.stop();review.reset();clearBusinessGaps();active=false;workflow.reset();guide=parseGuide();current=null;completed=[];materials=[];seen=null;pageKey='';pendingPage='';error='';note='';controller.taskMode?.(false);revision++;return state();},
    close(){clearInterval(timer);this.reset();},
    tick,
  };
}
