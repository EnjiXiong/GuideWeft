import {createHash} from 'node:crypto';
import {InputError} from './attention.mjs';
import {concreteReview} from './review-evidence.mjs';

const hash=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0,20);
const clone=value=>structuredClone(value);
const kinds=new Set(['field','material','check','confirmation','navigation']);
const ready=node=>['observed','checked'].includes(node.status);
const identity=(entry,page)=>({document:(entry.url||page.url||page.id||'').split('#')[0],label:entry.label,section:entry.ui?.section||'',widget:entry.ui?.widget||''});
const matches=(binding,entry,page)=>binding&&JSON.stringify(binding)===JSON.stringify(identity(entry,page));

export const WORKFLOW_PROMPT = `Maintain taskProgress.workflow, a durable graph of BUSINESS requirements, separate from the short completed-action history. Return an optional root workflow object {requirements:[{key,label,kind,sourceIds,dependsOn,targetId?,checked?,instance?,verifies?}],currentKey}. Declare the applicable requirements known from the goal/guide at the start, and add newly discovered requirements incrementally. On later turns normally return requirements:[] with the existing currentKey, or ONLY the requirements being added/updated. Existing node sources and target bindings are historical; never copy an old p ID into a current sourceIds or targetId without finding it in the current evidence; do not delete requirements merely because a modal closed or a source was not cited this turn. kind is field, material, check, confirmation, or navigation. navigation covers procedural control operations: open, Save and return, close, return, Next, or opening a summary. It records the user's operation only. A saved-data requirement belongs to the fields plus a separate concrete check of the returned summary. confirmation is ONLY a substantive declaration, consent, approval or signature outcome; NEVER use confirmation just for clicking Save, returning from a dialog, or moving to the next page. Give each separately filled field its own key; combine fields only through dependencies, not a single field node. key is a stable short identifier: REUSE the same key across wording changes and reopening its dialog. Different records/items need distinct keys and instance:{sourceId,quote}, an exact source span identifying that object; never merge two items with the same field label. sourceIds may cite current region, p, d, or task (the actual user's goal). dependsOn lists other requirement keys; encode genuine prerequisites, not a forced order between independent branches. For a check node, verifies lists the requirement keys whose contents/results that check actually inspects. This is distinct from dependsOn (order/prerequisites). A receipt-content check verifies the receipt; a later safety or acceptance check does not verify it merely because it occurs afterwards. A whole-form review verifies all relevant fields/materials, not only the preceding upload. Declare/update verifies for material-result checks so preview can defer only those checks. currentKey binds this one grounded nextStep to its requirement. Omit workflow only for explanation-only turns or if no applicable requirement can be established. When a field/confirmation requirement already has a visible native control, include its current targetId and cite that p ID in sourceIds. The host reconciles nonempty/valid fields and checked boxes even when the user filled them ahead of you. checked defaults to true for checkbox/radio readiness; use false only for a requested clearing. This establishes native readiness, never correctness or an uploaded file. Use kind check for a content comparison that still requires a concrete user read. Do not create a separate task merely for the prohibition on Submit: that is a boundary, not unfinished work. Never return a status: the host derives states from actions, fresh observations and attributed user checks.
A concrete field read should use the existing check node that verifies that field, when one is declared; do not attach it only to the field and leave the same comparison pending under another key. Do not invent a new comparison prerequisite after that same concrete comparison has been confirmed. Read workflow.nodes before choosing the next action. observed means native input readiness only; checked means this user confirmed a concrete current comparison, never independent semantic certification. reported means the user reported an action whose saved/result state is not yet established. Do not ask the user to re-enter reported or observed data after Save/Return: seek the current summary/result and give a concrete read under the SAME requirement key, then continue. Open/locate never complete a business requirement. After a save/confirmation button and a return to the summary, the confirmation node is reported: give a concrete read of the saved summary with that SAME currentKey, or with a check node whose verifies includes the save-result key as well as the saved fields, before a dependent step. Inspection can precede confirmation: a concrete read may inspect a reported prerequisite or the requirements it verifies. After the user confirms the concrete read, the host records its explicitly verified requirements. Do not solve unmet_dependencies by changing the dependency graph, adding a different key, or replaying Save. taskProgress.replan.validation.requirementKeys names the requirements to reconcile first. A material needs a visible result plus the user's concrete check; fileSelected alone is not uploaded or content-checked. Keep separate requirements for mutually necessary documents, but group mutually exclusive routes into one conditional requirement.
workflow.preview means the user explicitly requested a hypothetical continuation. Deferred requirements remain UNFINISHED; continue independent accessible later requirements and show the actual next control, without re-requesting the deferred uploads. Do not fabricate inaccessible pages or actions, or certify readiness. Do not end preview while a non-deferred later field or review remains. In a material dialog, use its observed return/close control as a navigation node to reach later work; the deferred upload node does not forbid leaving that dialog. If the real site gates access on actual uploads, report that concrete block rather than claiming the later workflow was previewed. After all accessible non-deferred requirements and concrete checks are complete, at the preview endpoint return previewBoundary:true, nextStep:null and explain what is still real outstanding work. The user can say 返回实际进度 to leave preview. Outside preview, a pending/reported requirement must be resolved before preparationBoundary. Repeated identical instructions without changed requirement evidence are rejected as workflow_repeat: choose a different remaining requirement or a concrete result check, not another upload/open loop. A current page or absence of its fields is not the whole workflow.`;

// Plans may propose requirements, never grant completion or browser authority.
export function validateWorkflow(raw,{selection,guide=[],goal='',workflow={nodes:[]}}){
 if(raw==null)return null;
 const fail=(issue='requirement_shape')=>{const error=new InputError('任务进度的依据或依赖关系未通过检查。','GUIDANCE_WORKFLOW',502);error.workflowIssue=issue;throw error;};
 if(!raw||!Array.isArray(raw.requirements)||raw.requirements.length>32)fail('requirements_array');
 const sources=new Map([...selection.page.evidence,...guide,{id:'region',label:selection.region?.label||'',text:selection.region?.excerpt||'',kind:'current-region'},{id:'task',text:goal,label:goal}].map(e=>[e.id,e]));
 const old=new Map((workflow.nodes||[]).map(n=>[n.key,n])),items=[];
 for(const item of raw.requirements){
  if(!item||typeof item.key!=='string'||!/^[-\p{L}\p{N}_:.]{1,80}$/u.test(item.key)||
   typeof item.label!=='string'||!item.label.trim()||item.label.length>120||!kinds.has(item.kind)||
   !Array.isArray(item.sourceIds)||!item.sourceIds.length||item.sourceIds.length>4||!item.sourceIds.every(id=>sources.has(id))||
   !Array.isArray(item.dependsOn)||item.dependsOn.length>16||!item.dependsOn.every(k=>typeof k==='string')||items.some(n=>n.key===item.key))fail();
  const verifies=item.verifies??old.get(item.key)?.verifies??[];if(!Array.isArray(verifies)||verifies.length>16||verifies.some(k=>typeof k!=='string')||(verifies.length&&item.kind!=='check'))fail('requirement_shape');
  let instance=null;
  if(item.instance!=null){const s=sources.get(item.instance.sourceId),q=item.instance.quote;
   if(!s||typeof q!=='string'||!q.trim()||q.length>160||![s.label,s.text].some(t=>t?.includes(q)))fail('instance_quote');
   instance={sourceId:item.instance.sourceId,quote:q};
  }
  const previous=old.get(item.key);
  // A key's business object/type is immutable. A second invoice or row must
  // get a new key even when the field captions happen to be identical.
  if(previous&&(previous.kind!==item.kind||previous.instance?.quote!==instance?.quote))fail('immutable_identity');
  let nativeBinding=null,nativeReady=false;
  if(item.targetId!=null){
   const e=selection.page.evidence.find(e=>e.id===item.targetId);
   if(!e||!item.sourceIds.includes(item.targetId)||e.ui?.ambiguous)fail('current_target');
   if(e.kind==='form-field'&&['field','confirmation'].includes(item.kind)&&e.ui?.enabled&&e.ui.widget!=='file'){
    const f=e.ui.fieldState;nativeBinding=identity(e,selection.page);
    nativeReady=!!f&&!f.invalid&&(['checkbox','radio'].includes(e.ui.widget)?f.checked===(item.checked??true):f.empty===false);
   }
  }
  items.push({key:item.key,label:item.label.trim(),kind:item.kind,instance,dependsOn:[...new Set(item.dependsOn)].sort(),verifies:[...new Set(verifies)].sort(),nativeBinding,nativeReady,
   sources:item.sourceIds.map(id=>({id,text:sources.get(id).text||sources.get(id).label||'',kind:sources.get(id).kind||'task'}))});
 }
 const all=new Map([...old,...items.map(n=>[n.key,n])]),visiting=new Set(),done=new Set();
 function visit(key){if(done.has(key))return;if(visiting.has(key)||!all.has(key))fail('dependency_graph');visiting.add(key);for(const dep of all.get(key).dependsOn||[])visit(dep);visiting.delete(key);done.add(key);}
 for(const key of all.keys())visit(key);
 for(const n of all.values())if((n.verifies||[]).some(k=>k===n.key||!all.has(k)))fail('dependency_graph');
 if(raw.currentKey!=null&&(!all.has(raw.currentKey)||typeof raw.currentKey!=='string'))fail('current_key');
 return {requirements:items,currentKey:raw.currentKey||null};
}

// A check whose entire subject is deferred material cannot be performed in
// preview. Keep it unfinished too; do not defer later fields or confirmations.
export function previewNodes(input,preview){
 const nodes=clone(input);if(!preview)return nodes;
 let changed=true;
 while(changed){changed=false;const deferred=new Set(nodes.filter(n=>n.status==='deferred').map(n=>n.key));
  for(const n of nodes)if(n.kind==='check'&&!ready(n)&&n.status!=='deferred'&&n.verifies?.some(k=>deferred.has(k))&&n.verifies.every(k=>deferred.has(k)||nodes.find(subject=>subject.key===k)?.status==='checked')){
   n.status='deferred';n.deferredBy=n.verifies.filter(k=>deferred.has(k));n.reason='可核对部分已记录；略过材料相关部分仍待实际核对';changed=true;
  }
 }
 return nodes;
}

export function createWorkflowProgress(){
 let nodes=new Map(),events=[],sequence=0,epoch=0,progressEpoch=0,attempts=new Set(),preview=false,lastSuggestion=null;
 const event=(key,type,detail={})=>{events.push({sequence:++sequence,key,type,...clone(detail)});};
 const change=(node,status,reason)=>{if(node.status===status)return;node.status=status;node.reason=reason;epoch++;if(node.kind!=='navigation'&&status!=='in_progress')progressEpoch++;event(node.key,status,{reason});};
 const state=()=>({nodes:previewNodes([...nodes.values()],preview),events:clone(events.slice(-24)),eventCount:events.length,epoch,progressEpoch,preview});
 function invalidate(key,reason,visited=new Set()){
  if(visited.has(key))return;visited.add(key);const node=nodes.get(key);if(!node)return;
  change(node,'pending',reason);delete node.proof;
  for(const child of nodes.values())if(child.dependsOn.includes(key)||child.proof?.via===key)invalidate(child.key,'前置内容变化，需要重新核对',visited);
 }
 return {
  state,
  checkpoint:()=>clone({nodes:[...nodes],events,sequence,epoch,progressEpoch,attempts:[...attempts],preview,lastSuggestion}),
  restore(snapshot){({events,sequence,epoch,progressEpoch,preview,lastSuggestion}=clone(snapshot));nodes=new Map(clone(snapshot.nodes));attempts=new Set(snapshot.attempts);},
  reset(){nodes.clear();events=[];sequence=epoch=progressEpoch=0;attempts.clear();preview=false;lastSuggestion=null;},
  apply(plan){for(const item of plan?.requirements||[]){let n=nodes.get(item.key);
   if(n){if(JSON.stringify(n.dependsOn)!==JSON.stringify(item.dependsOn))invalidate(n.key,'前置要求变化，需要重新核对');n.label=item.label;n.sources=item.sources;n.dependsOn=item.dependsOn;n.verifies=item.verifies;}
   else{n={...clone(item),status:'pending'};nodes.set(item.key,n);event(item.key,'discovered');epoch++;}
   delete n.nativeReady;delete n.nativeBinding;
   if(item.nativeBinding){n.bindings||=[];if(!n.bindings.some(b=>JSON.stringify(b.identity)===JSON.stringify(item.nativeBinding)))n.bindings.push({identity:item.nativeBinding});}
   if(item.nativeReady&&!ready(n)&&n.status!=='deferred')change(n,'observed','当前页面已显示填写状态；内容仍需本人核对');
  }},
  bind(step,page){
   let key=step.workflowKey;
   const entry=page?.evidence?.find(e=>e.id===step.targetId),binding=entry?identity(entry,page):null;
   if(!key){key='observed-'+hash(binding||step.materials?.map(m=>m.label)||step.instruction);
    if(!nodes.has(key)){nodes.set(key,{key,label:binding?[binding.section,binding.label].filter(Boolean).join(' · '):step.instruction,kind:step.uiAction==='upload'||step.uiAction==='prepare'?'material':entry?.kind==='form-field'?'field':step.uiAction==='read'?'check':step.uiAction==='open'||step.uiAction==='locate'?'navigation':'field',instance:null,dependsOn:[],sources:clone(step.references||[]),status:'pending',discovered:true});event(key,'discovered');epoch++;}}
   const node=nodes.get(key);if(!node)return null;
   if(binding){node.binding=binding;node.lastPage=page.id;
    node.bindings||=[];let remembered=node.bindings.find(b=>JSON.stringify(b.identity)===JSON.stringify(binding));
    if(!remembered){remembered={identity:binding};node.bindings.push(remembered);}
    remembered.observation=hash([entry.text,entry.ui?.fieldState,entry.ui?.selected,entry.ui?.recordRevision]);
   }
   step.workflowKey=key;
   if(node.status==='pending')change(node,'in_progress','当前正在处理');
   return key;
  },
  observe(page){
   for(const node of nodes.values()){
    if(node.instance&&!page.evidence.some(e=>[e.label,e.text].some(t=>t?.includes(node.instance.quote))))continue;
    for(const remembered of node.bindings||[]){
     const candidates=page.evidence.filter(e=>matches(remembered.identity,e,page));
     // Absence after Save/Return is UNKNOWN, never evidence of an empty field.
     if(candidates.length!==1)continue;
     const entry=candidates[0],field=entry.ui?.fieldState;
     const digest=hash([entry.text,field,entry.ui?.selected,entry.ui?.recordRevision]);
     if(remembered.observation&&remembered.observation!==digest&&ready(node))invalidate(node.key,'页面内容已变化，需要重新核对');
     remembered.observation=digest;
     if(field&&(field.invalid||field.required&&field.empty)&&ready(node))invalidate(node.key,'当前页面仍为空或未通过检查');
    }
   }
  },
  complete(step,report,selection,pageKey){
   const node=nodes.get(step.workflowKey);if(!node)return;
   event(node.key,'action_report',{action:step.uiAction,result:report.actionStatus,observation:report.observation});
   if(report.actionStatus!=='user-confirmed')return;
   if(preview&&state().nodes.find(n=>n.key===node.key)?.status==='deferred')return;
   if(step.uiAction==='open'&&node.kind==='confirmation'){change(node,'reported','用户已操作确认入口；需要核对返回后的实际结果');return;}
   if(step.uiAction==='open'&&node.kind==='navigation'){change(node,'reported','用户报告已操作入口；按当前页面继续');return;}
   if(['open','locate'].includes(step.uiAction))return;
   const concrete=step.uiAction==='read'&&step.reviewItems?.length&&step.reviewItems.every(item=>{
    const entry=selection.page.evidence.find(e=>e.id===item.sourceId);
    return entry&&!entry.ui?.fieldState?.empty&&!entry.ui?.fieldState?.invalid&&concreteReview(item,entry,selection,pageKey)&&
      (node.kind!=='material'&&node.kind!=='confirmation'||entry.kind!=='form-field');
   });
   if(step.uiAction==='read'&&['empty','invalid'].includes(report.observation))return;
   if(step.pageControl?.stateComparison&&report.observation==='present'&&report.targetCurrent&&node.kind==='field')change(node,'checked','用户已对照现有填写内容核对');
   else if(concrete&&!report.pageChanged&&report.targetCurrent){
    change(node,'checked','用户已对照当前具体内容核对');node.proof={action:'read',items:clone(step.reviewItems),page:selection.page.id};
    for(const key of node.verifies||[]){const subject=nodes.get(key);if(!subject||preview&&state().nodes.find(n=>n.key===key)?.status==='deferred')continue;
     const fresh=selection.page.evidence.filter(e=>(subject.bindings||[]).some(b=>matches(b.identity,e,selection.page)));
     if(fresh.some(e=>e.ui?.fieldState?.empty||e.ui?.fieldState?.invalid))continue;
     if(['material','confirmation'].includes(subject.kind)&&!step.reviewItems.some(item=>selection.page.evidence.find(e=>e.id===item.sourceId)?.kind!=='form-field'))continue;
     change(subject,'checked','用户已核对该项的当前结果');subject.proof={...clone(node.proof),via:node.key};
    }
   }
   else if(['fill','select'].includes(step.uiAction)&&report.observation==='present'&&node.kind==='field')change(node,'observed','页面已显示填写状态，内容仍需本人确认');
   else if(step.uiAction==='upload')change(node,'reported','用户报告已操作；上传结果与内容仍待核对');
   else if(!ready(node))change(node,'reported','用户报告已操作；保存结果仍待核对');
  },
  suggest(step,page,{afterReport=false}={}){
   const node=nodes.get(step.workflowKey);if(!node||!step.uiAction)return null;
   const entry=page.evidence.find(e=>e.id===step.targetId);
   const signature=hash([node.key,step.uiAction,entry?identity(entry,page):null,entry?.ui?.fieldState,entry?.text,progressEpoch]);
   if(preview&&state().nodes.find(n=>n.key===node.key)?.status==='deferred')return 'deferred';
   if(ready(node)&&!(node.status==='observed'&&step.pageControl?.stateComparison)&&['fill','select','upload','prepare'].includes(step.uiAction))return 'already_recorded';
   if(node.status==='reported'&&!step.pageControl?.stateComparison&&['fill','select','upload','prepare'].includes(step.uiAction))return 'check_result';
   if(entry?.ui?.fieldState&&(entry.ui.fieldState.invalid||entry.ui.fieldState.empty)&&['fill','select'].includes(step.uiAction))return null;
   if(attempts.has(signature)&&!(lastSuggestion===signature&&!afterReport))return 'repeated';
   lastSuggestion=signature;attempts.add(signature);return null;
  },
  defer(key,{allMaterials=false}={}){
   if(!nodes.has(key))return false;
   const targets=allMaterials?[...nodes.values()].filter(n=>n.kind==='material'):[nodes.get(key)];
   for(const node of targets)if(!ready(node))change(node,'deferred','用户要求先预览后续，实际尚未完成');
   preview=true;event(key,'preview_requested');return true;
  },
  resume(){preview=false;for(const node of nodes.values())if(node.status==='deferred')change(node,'pending','已返回实际进度');attempts.clear();},
  invalidateFacts(ids){for(const node of nodes.values())if(node.sources.some(s=>ids.includes(s.id)))invalidate(node.key,'依据已修改，需要重新核对');attempts.clear();},
  invalidate,
 };
}

export function workflowRemaining(workflow,{except=null,preview=false}={}){
 return previewNodes(workflow?.nodes||[],workflow?.preview||preview).filter(n=>n.key!==except&&n.kind!=='navigation'&&!ready(n)&&!(preview&&n.status==='deferred'));
}
export function previewRequest(text){
 const t=text.trim();
 if(/^(?:请)?(?:返回|回到|退出预览[，,]?回到)实际进度[。！!]?$/u.test(t))return 'resume';
 if(/(?:不要|别|不想|不能|并未|没有)/u.test(t))return null;
 return /^(?:请|我们|先|现在|你|就|暂时|直接|这些|这个|附件|材料|都|已经|我|，|,|\s)*(?:假装|假设|当作).*(?:完成|上传|填好)|^(?:请)?(?:先)?(?:跳过|略过|预览).*(?:后续|下一步)|^pretend\b.*\b(?:done|completed|uploaded)\b/i.test(t)?'preview':null;
}
