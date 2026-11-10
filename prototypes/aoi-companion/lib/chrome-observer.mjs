import {PAGE_EVIDENCE_LIMIT,DIALOG_EVIDENCE_LIMIT} from './page-evidence-limits.mjs';
import {describePageTarget,navigationEvidence,PAGE_TARGETS} from './page-label.mjs';
import {activePageSurface} from './page-surface.mjs';
import {choiceOptions} from './choice-options.mjs';
// Fixed code only: page content and model arguments are never evaluated as JavaScript.
export const PAGE_STATE = `() => ({url:location.href,title:document.title,epoch:performance.timeOrigin,focused:document.hasFocus(),visible:document.visibilityState==='visible'})`;
// Track document replacement without observing field values or ordinary DOM edits.
// Weak identities distinguish same-URL reloads and replaced iframe elements.
function taskDocumentState() {
  const registry = window.__sageTaskDocumentsV1 ||= {ids:new WeakMap(), sequence:0};
  function identity(value) {
    if (!registry.ids.has(value)) registry.ids.set(value, ++registry.sequence);
    return registry.ids.get(value);
  }
  const frameDocuments = [];
  let ready = document.readyState !== 'loading';
  for (const frame of document.querySelectorAll('iframe')) {
    const rect = frame.getBoundingClientRect();
    if (!frame.checkVisibility({visibilityProperty:true, opacityProperty:true}) || !rect.width || !rect.height) continue;
    try {
      const child = frame.contentDocument;
      if (!child) continue;
      const url = child.location.href;
      const source = frame.getAttribute('src');
      const awaitingSource = !frame.hasAttribute('srcdoc') && source?.trim() &&
        url === 'about:blank' && new URL(source, document.baseURI).href !== 'about:blank';
      if (child.readyState === 'loading' || awaitingSource) ready = false;
      frameDocuments.push([identity(frame), identity(child), url, child.defaultView.performance.timeOrigin]);
    } catch {}
  }
  return {url:location.href,title:document.title,epoch:performance.timeOrigin,
    focused:document.hasFocus(),visible:document.visibilityState==='visible',frameDocuments,ready};
}
export const TASK_PAGE_STATE = '(' + taskDocumentState.toString() + ')';

export const TARGET_STATE = `(e) => ({tag:e.tagName,type:(e.type||(e.tagName==='TEXTAREA'?'textarea':'')).toLowerCase(),name:e.name||'',role:e.getAttribute('role')||'',label:(e.getAttribute('aria-label')||e.innerText||e.labels?.[0]?.innerText||e.closest('[title]')?.getAttribute('title')||e.name||'').trim(),href:e.tagName==='A'?e.href:'',download:e.hasAttribute('download'),inForm:!!e.closest('form'),expanded:e.getAttribute('aria-expanded'),disabled:!!e.disabled||e.getAttribute('aria-disabled')==='true',readOnly:!!e.readOnly,autocomplete:e.autocomplete||'',formMethod:e.form?.method||'',formAction:e.form?.action||'',value:e.value||'',options:e.tagName==='SELECT'?[...e.options].map(o=>({value:o.value,label:o.text})):[],pageUrl:e.ownerDocument.location.href,focused:e.ownerDocument.activeElement===e})`;

export const POINTER_OBSERVER = `() => {
 const key='__sagePointerObserverV1';
 if(!window[key]){
  const state={x:-1,y:-1,since:0};
  addEventListener('pointermove',e=>{if(Math.hypot(e.clientX-state.x,e.clientY-state.y)>6)state.since=Date.now();state.x=e.clientX;state.y=e.clientY;},{passive:true});
  addEventListener('pointerout',e=>{if(!e.relatedTarget){state.x=-1;state.y=-1;state.since=0;}},{passive:true});
  addEventListener('scroll',()=>{state.since=Date.now();},{passive:true});
  window[key]=state;
 }
 const s=window[key];
 if(!document.hasFocus()||document.visibilityState!=='visible'||s.x<0||Date.now()-s.since<750)return null;
 let e=document.elementFromPoint(s.x,s.y);
 const excluded='input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="combobox"]';
 if(!e||e.closest(excluded))return null;
 e=e.closest('p,li,pre,code,h1,h2,h3,h4,button,a,label,td,th,[role="button"],[role="link"]')||e;
 if(e.matches('html,body')||e.querySelector(excluded))return null;
 const text=(e.innerText||e.getAttribute('aria-label')||'').trim();
 if(!text||text.length>2400)return null;
 const r=e.getBoundingClientRect();
 if(r.width<=0||r.height<=0||s.x<r.left||s.x>r.right||s.y<r.top||s.y>r.bottom)return null;
 const x=Math.max(0,r.left),y=Math.max(0,r.top),right=Math.min(innerWidth,r.right),bottom=Math.min(innerHeight,r.bottom);
 const outline=[...document.querySelectorAll('h1,h2,h3,nav a,nav button')].filter(n=>n.checkVisibility()&&!n.closest(excluded)).slice(0,12).map(n=>(n.innerText||n.getAttribute('aria-label')||'').trim().slice(0,120)).filter(Boolean);
 return {url:location.href,epoch:performance.timeOrigin,title:document.title.slice(0,200),label:(e.getAttribute('aria-label')||text).slice(0,120),text,outline,dwellMs:Math.min(3600000,Date.now()-s.since),rect:{x:x/innerWidth,y:y/innerHeight,width:(right-x)/innerWidth,height:(bottom-y)/innerHeight}};
}`;

// Share the same visible document boundary between summaries and target evidence.
// A zero-size or hidden embedded page must not consume the task's evidence budget.
function visiblePageDocuments() {
  const docs = [document];
  docs.unsupportedFrames = 0;
  const visibleFrame = frame => {
    const rect = frame.getBoundingClientRect();
    return frame.checkVisibility({visibilityProperty:true,opacityProperty:true}) && rect.width > 0 && rect.height > 0;
  };
  for (const frame of document.querySelectorAll('iframe')) {
    const rect = frame.getBoundingClientRect();
    if (!frame.checkVisibility({visibilityProperty:true,opacityProperty:true}) || !rect.width || !rect.height) continue;
    try {
      if (frame.contentDocument?.body) {
        docs.push(frame.contentDocument);
        // Nested frames are outside the reader/cue boundary, even if same-origin.
        docs.unsupportedFrames += [...frame.contentDocument.querySelectorAll('iframe')].filter(visibleFrame).length;
      } else docs.unsupportedFrames++;
    } catch { docs.unsupportedFrames++; }
  }
  return docs;
}

// Unbound labels often render stored data rather than name an actionable field.
function containsBareLabel(node) {
  const labels = node.tagName === 'LABEL' ? [node] : [...node.querySelectorAll('label')];
  return labels.some(label => !label.control && !label.closest('button,a,[role=button],[role=tab],[role=menuitem],[role=link]'));
}

export const PAGE_OVERVIEW = `() => {
 const docs=(${visiblePageDocuments})(), bareLabel=(${containsBareLabel}), surface=(${activePageSurface})();
 const excluded='input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="combobox"]';
 // Embedded summaries contain only UI captions, not arbitrary detail tables.
 const nodes=[...docs.slice(1),document].flatMap(d=>[...d.querySelectorAll(d===document?'h1,h2,h3,[role=heading],.panel.window > .panel-header > .panel-title,p,nav a,button,label':'h1,h2,h3,h4,[role=heading],.panel.window > .panel-header > .panel-title,button,label,[role=button],[role=tab]')]).filter(e=>surface.allows(e)&&e.checkVisibility({visibilityProperty:true,opacityProperty:true})&&!e.closest(excluded)&&!e.querySelector(excluded)&&!bareLabel(e));
 const outline=nodes.filter(e=>e.matches('h1,h2,h3,[role=heading],.panel.window > .panel-header > .panel-title,nav a,button')).slice(0,12).map(e=>(e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,120)).filter(Boolean);
 return {url:location.href,epoch:performance.timeOrigin,title:document.title.slice(0,200),label:'当前页面概览',text:nodes.map(e=>(e.innerText||e.getAttribute('aria-label')||'').trim()).filter(Boolean).join('\\n').slice(0,2400),outline};
}`;

// Return only native field state. Never export entered text, file names, or validation messages.
export function fieldStateFor(node) {
  if (!node.matches('input,textarea,select')) return null;
  const type = (node.type || node.tagName).toLowerCase();
  if (['hidden','button','submit','reset','image'].includes(type)) return null;
  const identity = [type,node.id,node.name,node.autocomplete,node.getAttribute('aria-label')].join(' ');
  if (/password|passwd|secret|token|api[\s_-]*key|cc-number|cc-csc|one-time-code|密码|口令|验证码|密钥|卡号/i.test(identity)) return null;
  let members = [node];
  if (type === 'radio' && node.name) {
    const peers = node.form ? [...node.form.elements] : [...node.getRootNode().querySelectorAll('input[type=radio]')];
    members = peers.filter(other => other.type === 'radio' && other.name === node.name && other.form === node.form && !other.disabled);
  }
  const choice = type === 'checkbox' || type === 'radio';
  const empty = type === 'file' ? node.files.length === 0 : choice ? !members.some(other => other.checked) : !node.value.trim();
  return {
    empty,
    invalid: members.some(other => other.getAttribute('aria-invalid') === 'true' || (other.willValidate && !other.validity.valid)),
    required: members.some(other => {
      if (other.required || other.getAttribute('aria-required') === 'true' ||
          (other.getAttribute('data-val') === 'true' && other.hasAttribute('data-val-required'))) return true;
      const mark = other.nextElementSibling;
      return !!(mark?.matches('em,span,abbr') && mark.checkVisibility({visibilityProperty:true,opacityProperty:true}) &&
        /^[＊*]$/.test((mark.textContent || '').trim()));
    }),
    ...(type === 'file' ? {fileSelected: !empty} : {}),
    ...(choice ? {checked: node.checked} : {}),
  };
}

// No input values are included in guidance evidence. Same-origin embedded form text is allowed.
export function pageEvidenceScript(exploreMenus = false) {
 return `() => {
 const docs=(${visiblePageDocuments})(), surface=(${activePageSurface})();
 const bareLabel=(${containsBareLabel});
 const describe=(${describePageTarget}), navigation=(${navigationEvidence}), fieldState=(${fieldStateFor}), choices=(${choiceOptions});
 const result=[],counts=new Map(),fields=new Map(),controls=new Set(),customGroups=new Set();
 const visible=e=>e.checkVisibility({visibilityProperty:true,opacityProperty:true})&&!e.closest('[data-sage-task-cue]');
 const fieldSelector='input:not([type=hidden],[type=button],[type=submit],[type=reset],[type=image]),textarea,select,[role=combobox],[role=textbox],[role=checkbox],[role=radio],[role=spinbutton],[role=slider],[role=switch],[role=listbox],[contenteditable]:not([contenteditable=false])';
 const knownField='input,textarea,select,[role=combobox],[role=textbox],[role=checkbox],[role=radio]';
 const controlSelector='a,button,input[type=button],input[type=submit],input[type=reset],summary,[role=button],[role=tab],[role=menuitem],[role=link],[aria-expanded][aria-controls],.accordion .accordion-header';
 for(const d of docs){
  for(const node of d.querySelectorAll(fieldSelector)){
   if(!visible(node)||[...node.querySelectorAll(fieldSelector)].some(visible))continue;
   // Unsupported widgets are counted without reading editable text or values.
   fields.set(node,{info:node.matches(knownField)?describe(node):null,state:fieldState(node)});
   controls.add(node);
  }
 }
 // Custom picker rows expose their existence, never backing or displayed values.
 const pickerSelector='button,input[type=button],[role=button]';
 for(const d of docs){
  for(const row of d.querySelectorAll('tr')){
   if(!visible(row)||[...fields.keys()].some(node=>row.contains(node)))continue;
   const own=node=>node.closest('tr')===row;
   const backing=[...row.querySelectorAll('input[type=hidden]')].some(own);
   const picker=[...row.querySelectorAll(pickerSelector)].some(node=>own(node)&&visible(node));
   const display=[...row.querySelectorAll('span,output,[role=status]')].some(node=>own(node)&&visible(node)&&!node.closest(pickerSelector));
   if(backing&&picker&&display)customGroups.add(row);
  }
 }
 for(const d of docs){
  if(!d.body)continue;
  const nodes=d.body.querySelectorAll(${JSON.stringify(PAGE_TARGETS)});
  for(const e of nodes){
   if(!visible(e))continue;
   if(e.matches(controlSelector))controls.add(e);
   if((e.tagName==='LABEL'&&e.control)||bareLabel(e))continue; // Bound captions belong to fields; bare labels may contain stored data.
   const info=fields.has(e)?fields.get(e).info:describe(e);if(!info)continue;
   const {label,kind,link,naming,section:group,widget,enabled,readOnly,recordColumns,recordRevision}=info;
   const state=kind==='form-field'?(fields.get(e)?.state||fieldState(e)):null;
   const field=kind==='form-field',heading=kind==='heading',anchor=(e.id||e.closest('[id]')?.id||'').slice(0,200);
   const identity=JSON.stringify([kind,label,group]);
   if(enabled&&surface.allows(e))counts.set(identity,(counts.get(identity)||0)+1);
   // Script-backed menu anchors are readable/locatable controls, never URLs
   // the agent may open. Their JavaScript is neither returned nor executed.
   let url=link?e.href:d.location.protocol==='about:'&&d!==document?document.location.href:d.location.href;
   try{const u=new URL(url);if(!['http:','https:'].includes(u.protocol))continue;u.search='';u.hash=anchor&&!e.matches('a')?anchor:u.hash;url=u.href;}catch{continue;}
   let section=label;if(heading){let n=e.nextElementSibling;for(let i=0;n&&i<8&&!/^H[1-4]$/.test(n.tagName)&&section.length<700;i++,n=n.nextElementSibling)if(!bareLabel(n))section+='\\n'+(n.innerText||'');}
   const options=e.tagName==='SELECT'?[...e.options].filter(o=>!o.disabled&&!o.hidden&&!o.closest('optgroup[disabled],optgroup[hidden]')).slice(0,32).map(o=>o.label.trim().slice(0,120)).filter(Boolean):choices(e,surface);
   const recordText=recordColumns?.map(c=>c.label+'：'+({present:'已有显示内容，请对照原始材料核对',empty:'当前未显示内容，是否必需取决于任务',unknown:'此列含操作控件，内容状态未知'}[c.presence])).join('\\n');
   result.push({node:e,identity,label,kind,url,anchor,text:(recordText|| (field?'Form field: '+label:heading?section:label)).slice(0,700),
     ui:{naming,section:group,widget,enabled,readOnly,options,...(recordColumns?{recordColumns,recordRevision}:{}),...(state?{fieldState:state}:{}),...navigation(e,${exploreMenus})}});

  }
 }
 // Keep a bounded view of each task document/content region. Site-wide shell
 // navigation must not exhaust the budget before an embedded detail toolbar.
 // List-based entry groups need no ARIA tab state to outrank a flat toolbar.
 // This changes sampling only; it neither infers selection nor permits actions.
 const groupedEntry=e=>e.node.matches('a,button,input[type=button],[role=link],[role=button]')&&e.node.closest('nav,ul,ol,[role=navigation]');
 const rank=e=>['form-field','heading','code'].includes(e.kind)||e.ui.widget==='record-row'?2:(typeof e.ui.selected==='boolean'||groupedEntry(e))?1:0;
 const ranked=result.filter(entry=>surface.allows(entry.node)).sort((a,b)=>rank(b)-rank(a));
 const contentSelector='main,article,[role=main],[role=dialog],[role=tabpanel]';
 const shellSelector='nav,header,aside,[role=navigation],[role=banner],[role=complementary]';
 const embeddedContent=ranked.some(e=>e.node.ownerDocument!==document&&!e.node.closest(shellSelector));
 const shell=[],groups=new Map();
 for(const entry of ranked){
  const node=entry.node, region=node.closest(contentSelector), doc=node.ownerDocument;
  const inShell=!!node.closest(shellSelector)||(embeddedContent&&doc===document&&!region&&entry.kind!=='form-field');
  if(inShell){shell.push(entry);continue;}
  const key=region||doc;
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(entry);
 }
 const budget=surface.active?${DIALOG_EVIDENCE_LIMIT}:${PAGE_EVIDENCE_LIMIT};
 let selected;
 if(ranked.length<=budget||!groups.size){
  const branches=ranked.length>budget?ranked.filter(e=>e.ui.expanded===false).slice(0,6):[];
  selected=[...new Set([...branches,...ranked])].slice(0,budget);
 }else{
  const queues=[...groups.values()].sort((a,b)=>(b[0].node.ownerDocument!==document?1:0)-(a[0].node.ownerDocument!==document?1:0));
  const shellBudget=Math.min(6,shell.length), chosen=[];
  // Round-robin prevents a large first frame or region from hiding every peer.
  for(let index=0;chosen.length<budget-shellBudget;index++){
   let added=false;
   for(const queue of queues){
    if(queue[index]&&chosen.length<budget-shellBudget){chosen.push(queue[index]);added=true;}
   }
   if(!added)break;
  }
  const branches=shell.filter(e=>e.ui.expanded===false);
  selected=[...chosen,...new Set([...branches,...shell])].slice(0,chosen.length+shellBudget);
 }
 // Keep DOM identity only in the fixed carrier snapshot, not model evidence or
 // attributes on the site. Identical labels must not make a fresh target ambiguous.
 const registry=window.__sagePageEvidenceV1||={ids:new WeakMap(),nodes:new Map(),sequence:0};
 registry.nodes=new Map();
 const fieldEntries=[...fields], selectedNodes=new Set(selected.map(entry=>entry.node));
 const namedFields=fieldEntries.filter(([,entry])=>entry.info?.label).length;
 const returnedFields=fieldEntries.filter(([node,entry])=>entry.info?.label&&selectedNodes.has(node)).length;
 // A bounded catalogue can omit surrounding site links even when the actual
 // task region is fully represented. Do not confuse those omissions with fields.
 // Only ordinary links in a separate semantic shell qualify: fields, buttons,
 // tab/disclosure/current-step links and navigation inside task content remain
 // potential task requirements, regardless of how sampling ranked them.
 const taskRegionSelector=contentSelector+',form,fieldset,section,[role=group],[role=region]';
 const separateTaskRegion=ranked.some(entry=>entry.node.closest(taskRegionSelector)&&!entry.node.closest(shellSelector));
 const peripheralLink=entry=>{
  const node=entry.node, shell=node.closest(shellSelector);
  return separateTaskRegion&&entry.kind==='link'&&node.matches('a[href]')&&shell&&
   !node.closest(taskRegionSelector)&&!shell.closest(taskRegionSelector)&&
   !node.matches('[onclick],[download],[aria-controls],[aria-expanded],[aria-selected],[aria-current],[role]')&&
   !node.closest('[role=tablist],[role=menu],[role=tree],details');
 };
 const omitted=result.filter(entry=>!selectedNodes.has(entry.node));
 const omittedFields=namedFields-returnedFields;
 const omittedShellNavigation=omitted.filter(peripheralLink).length;
 const omittedContent=omitted.filter(entry=>entry.kind!=='form-field'&&!peripheralLink(entry)).length;
 const coverage={
  scope:'visible_declared_fields',visibleControls:controls.size,visibleFields:fields.size,
  namedFields,unnamedFields:fields.size-namedFields,
  unsupportedFields:fieldEntries.filter(([,entry])=>!entry.state).length,returnedFields,
  unsupportedFrames:docs.unsupportedFrames,unsupportedGroups:customGroups.size,
  observedRequiredEmpty:fieldEntries.filter(([node,entry])=>!node.matches(':disabled,[aria-disabled=true]')&&!node.readOnly&&entry.state?.required&&entry.state.empty).length,
  observedInvalid:fieldEntries.filter(([node,entry])=>!node.matches(':disabled,[aria-disabled=true]')&&entry.state?.invalid).length,
  omittedFields,omittedContent,omittedShellNavigation,
  ...(surface.active?{activeModal:true,
    backgroundFields:fieldEntries.filter(([node])=>!surface.allows(node)).length,
    backgroundContent:result.filter(entry=>entry.kind!=='form-field'&&!surface.allows(entry.node)).length}:{}),
  evidenceTruncated:omittedFields>0||omittedContent>0||omittedShellNavigation>0,
  truncated:omittedFields>0||omittedContent>0
 };
 // Completeness is limited to declared visible fields, never business completion.
 coverage.complete=coverage.visibleFields>0&&!coverage.unnamedFields&&!coverage.unsupportedFields&&
  !coverage.unsupportedFrames&&!coverage.unsupportedGroups&&!coverage.truncated&&coverage.returnedFields===coverage.visibleFields;
 registry.coverage=coverage;
 return selected.map(({node,identity,...entry})=>{
  entry.ui.ambiguous=counts.get(identity)>1;
  if(!registry.ids.has(node))registry.ids.set(node,'n'+(++registry.sequence));
  entry.nodeId=registry.ids.get(node);registry.nodes.set(entry.nodeId,node);
  return entry;
 });
}`;
}
// Return coverage in the same synchronous read, including when no field is named.
export function pageObservationScript(exploreMenus = false) {
  return `() => {
    const evidence=(${pageEvidenceScript(exploreMenus)})();
    return {evidence,coverage:window.__sagePageEvidenceV1.coverage};
  }`;
}
export const PAGE_EVIDENCE = pageEvidenceScript();
// Local preview deliberately dispatches no input/change/click/blur events.
export function previewFill(value){return `(e) => {
 if(e.disabled||e.readOnly)throw Error('Field is unavailable');
 const value=${JSON.stringify(value)};
 if(e.tagName==='SELECT'&&![...e.options].some(o=>o.value===value))throw Error('Unknown option');
 const proto=e.tagName==='INPUT'?e.ownerDocument.defaultView.HTMLInputElement.prototype:e.tagName==='TEXTAREA'?e.ownerDocument.defaultView.HTMLTextAreaElement.prototype:e.ownerDocument.defaultView.HTMLSelectElement.prototype;
 Object.getOwnPropertyDescriptor(proto,'value').set.call(e,value);
 // No DOM attributes or events are changed; only the native value property.
 return {preview:true,verified:e.value===value,eventsDispatched:0};
}`;}
