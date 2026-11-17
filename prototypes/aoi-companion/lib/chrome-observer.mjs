// Fixed code only: page content and model arguments are never evaluated as JavaScript.
export const PAGE_STATE = `() => ({url:location.href,title:document.title,epoch:performance.timeOrigin,focused:document.hasFocus(),visible:document.visibilityState==='visible'})`;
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

export const PAGE_OVERVIEW = `() => {
 const excluded='input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"],[role="combobox"]';
 const nodes=[...document.querySelectorAll('h1,h2,h3,p,nav a,button,label')].filter(e=>e.checkVisibility()&&!e.closest(excluded)&&!e.querySelector(excluded));
 const outline=nodes.filter(e=>e.matches('h1,h2,h3,nav a,button')).slice(0,12).map(e=>(e.innerText||e.getAttribute('aria-label')||'').trim().slice(0,120)).filter(Boolean);
 return {url:location.href,epoch:performance.timeOrigin,title:document.title.slice(0,200),label:'当前页面概览',text:nodes.map(e=>(e.innerText||e.getAttribute('aria-label')||'').trim()).filter(Boolean).join('\\n').slice(0,2400),outline};
}`;

// No input values are included in guidance evidence. Same-origin embedded form text is allowed.
export const PAGE_EVIDENCE = `() => {
 const docs=[document];for(const f of document.querySelectorAll('iframe')){try{if(f.checkVisibility()&&f.contentDocument?.body)docs.push(f.contentDocument);}catch{}}
 const result=[],seen=new Set();
 for(const d of docs){
  const scope=d.querySelector('main,article,[role="main"]')||d.body;
  if(!scope)continue;
  for(const e of scope.querySelectorAll('h1,h2,h3,h4,pre,a,label,button,[role="button"],input:not([type="hidden"]),textarea,select')){
   if(!e.checkVisibility())continue;
   const field=e.matches('input,textarea,select');
   const label=((field?(e.labels?.[0]?.innerText||e.name||e.getAttribute('aria-label')):(e.innerText||e.getAttribute('aria-label')||e.closest('[title]')?.title))||'').trim().slice(0,160);
   const identity=(field?'field':e.tagName)+'|'+label;
   if(!label||seen.has(identity))continue;seen.add(identity);
   const heading=/^H[1-4]$/.test(e.tagName),anchor=e.id||e.closest('[id]')?.id||'';
   const link=e.tagName==='A'&&/^https?:$/.test(e.protocol)&&e.hasAttribute('href');
   // Script-backed menu anchors are readable/locatable controls, never URLs
   // the agent may open. Their JavaScript is neither returned nor executed.
   let url=link?e.href:d.location.href;
   try{const u=new URL(url);if(!['http:','https:'].includes(u.protocol))continue;u.search='';u.hash=anchor&&!e.matches('a')?anchor:u.hash;url=u.href;}catch{continue;}
   let section=label;if(heading){let n=e.nextElementSibling;for(let i=0;n&&i<8&&!/^H[1-4]$/.test(n.tagName)&&section.length<700;i++,n=n.nextElementSibling)section+='\\n'+(n.innerText||'');}
   result.push({node:e,label,text:field?('Form field: '+label+(e.tagName==='SELECT'?' Options: '+[...e.options].map(o=>o.text).join(' / '):'')):(heading?section:(e.innerText||label)).slice(0,700),kind:field?'form-field':heading?'heading':link?'link':e.tagName==='PRE'?'code':'control',url,anchor});
  }
 }
 // Prioritize form fields and document headings over site-wide navigation.
 const selected=result.sort((a,b)=>(['form-field','heading','code'].includes(b.kind)?1:0)-(['form-field','heading','code'].includes(a.kind)?1:0)).slice(0,24);
 // Keep DOM identity only in the fixed carrier snapshot, not model evidence or
 // attributes on the site. Identical labels must not make a fresh target ambiguous.
 const registry=window.__sagePageEvidenceV1||={ids:new WeakMap(),nodes:new Map(),sequence:0};
 registry.nodes=new Map();
 return selected.map(({node,...entry})=>{
  if(node.ownerDocument===document){
   if(!registry.ids.has(node))registry.ids.set(node,'n'+(++registry.sequence));
   entry.nodeId=registry.ids.get(node);registry.nodes.set(entry.nodeId,node);
  }
  return entry;
 });
}`;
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
