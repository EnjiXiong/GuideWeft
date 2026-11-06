import {GAZE_FRAME} from './gaze-observer.mjs';
import {taskTargetScript} from './task-cue.mjs';

// Fixed, read-only DOM code. Values, file names and validation messages never
// leave the page. Do not call checkValidity(): it dispatches invalid events.
function inspectForm(scopeTarget) {
  const key='__sageReviewV1';
  if(!window[key]) {
    const s={ids:new WeakMap(),nodes:new Map(),next:0,edits:new Map(),editedGroups:new Set(),
      lastInputAt:0,boundary:0,leftGroup:'',boundaryAt:0};
    s.id=e=>{if(!s.ids.has(e)){const id='r'+(++s.next);s.ids.set(e,id);s.nodes.set(id,e);}return s.ids.get(e);};
    s.group=e=>e?.closest?.('fieldset,form')||null;
    addEventListener('input',e=>{const g=s.group(e.target);if(!g)return;
      s.lastInputAt=Date.now();const id=s.id(e.target);s.edits.set(id,(s.edits.get(id)||0)+1);s.editedGroups.add(s.id(g));},true);
    addEventListener('change',e=>{const g=s.group(e.target);if(!g)return;
      s.lastInputAt=Date.now();const id=s.id(e.target);s.edits.set(id,(s.edits.get(id)||0)+1);s.editedGroups.add(s.id(g));},true);
    addEventListener('focusout',e=>{const g=s.group(e.target),next=s.group(e.relatedTarget);
      if(g&&g!==next&&s.editedGroups.has(s.id(g))){s.boundary++;s.leftGroup=s.id(g);s.boundaryAt=Date.now();}},true);
    window[key]=s;
  }
  const s=window[key];
  for(const [id,e] of s.nodes)if(!e.isConnected){s.nodes.delete(id);s.edits.delete(id);s.editedGroups.delete(id);}
  const root=document.querySelector('main,article,[role="main"]')||document.body;
  const visible=e=>e.checkVisibility()&&!!e.getClientRects().length;
  const label=e=>(e.labels?.[0]?.innerText||e.getAttribute('aria-label')||e.name||'').trim().slice(0,100);
  const safe=e=>!/(password|passwd|secret|token|api[\s_-]*key|credit[\s_-]*card|cc-number|cc-csc|one-time-code|密码|口令|验证码|密钥|卡号)/i.test([e.type,e.id,e.name,e.autocomplete,label(e)].join(' '));
  let form=null;
  if(scopeTarget?.kind==='form-field') {
    const matches=[...root.querySelectorAll('input,textarea,select')].filter(e=>visible(e)&&label(e)===scopeTarget.label&&(e.id||e.closest('[id]')?.id||'')===(scopeTarget.anchor||''));
    if(matches.length===1)form=matches[0].form;
  }
  const forms=[...(root.matches('form')?[root]:[]),...root.querySelectorAll('form')].filter(visible);
  if(!form&&forms.length===1)form=forms[0];
  const base={items:[],unknown:0,scope:'unknown',scopeId:'',lastInputAt:s.lastInputAt,
    boundary:s.boundary,leftGroup:s.leftGroup,boundaryAt:s.boundaryAt};
  if(!form||!root.contains(form))return {...base,reason:forms.length>1?'ambiguous_forms':'unsupported_form'};
  const scopeId=s.id(form),items=[],radioDone=new Set();let unknown=0;
  const controls=[...form.elements].filter(e=>e.matches('input,textarea,select')&&visible(e)&&e.type!=='hidden');
  for(const e of controls.slice(0,120)) {
    if(!safe(e)||e.matches(':disabled')||e.readOnly||['button','submit','reset','image'].includes(e.type))continue;
    if(!label(e)){unknown++;continue;}
    const type=e.type||e.tagName.toLowerCase();
    let members=[e];
    if(type==='radio'&&e.name){
      if(radioDone.has(e.name))continue;radioDone.add(e.name);
      members=[...form.elements].filter(n=>n.type==='radio'&&n.name===e.name&&!n.matches(':disabled'));
      if(members.some(n=>!safe(n)))continue;
    }
    const required=members.some(n=>n.required||n.getAttribute('aria-required')==='true');
    const id=s.id(e),group=s.id(s.group(e)||form),r=e.getBoundingClientRect();
    const groupNode=s.group(e),gr=groupNode?.getBoundingClientRect();
    const region=gr&&groupNode!==form?gr:r;
    const empty=type==='file'?!e.files?.length:['checkbox','radio'].includes(type)?!members.some(n=>n.checked):!e.value.trim();
    const invalid=members.some(n=>n.getAttribute('aria-invalid')==='true'||(n.willValidate&&!n.validity.valid&&!n.validity.valueMissing));
    const problem=required&&empty?'required_empty':invalid?'invalid':null;
    const candidate=type==='file'&&!empty?'upload_unverified':null;
    const text=type==='radio'?(groupNode?.querySelector(':scope > legend')?.textContent?.trim().slice(0,100)||label(e)):label(e);
    const node=groupNode&&groupNode!==form?groupNode:e;
    const rr=node.getBoundingClientRect(),area=Math.max(1,rr.width*rr.height);
    const clipped={x:Math.max(0,rr.left),y:Math.max(0,rr.top),right:Math.min(innerWidth,rr.right),bottom:Math.min(innerHeight,rr.bottom)};
    const regionLabel=node===e?text:(node.querySelector(':scope > legend')?.textContent?.trim().slice(0,100)||text);
    const item={attentionRegion:{id:s.id(node),label:regionLabel,rect:clipped,
      exposed:rr.bottom>0&&rr.right>0&&rr.top<innerHeight&&rr.left<innerWidth,
      visibleFraction:Math.max(0,clipped.right-clipped.x)*Math.max(0,clipped.bottom-clipped.y)/area},id,label:text,kind:'form-field',group,required,empty,problem,candidate,
      edit:members.reduce((n,e)=>n+(s.edits.get(s.id(e))||0),0),
      target:{label:label(e),kind:'form-field',anchor:e.id||e.closest('[id]')?.id||'',reviewNode:id},
      rect:{x:Math.max(0,region.left),y:Math.max(0,region.top),right:Math.min(innerWidth,region.right),bottom:Math.min(innerHeight,region.bottom)},
      exposed:region.bottom>0&&region.right>0&&region.top<innerHeight&&region.left<innerWidth};
    item.signature=JSON.stringify([item.label,required,empty,problem,candidate,item.edit]);items.push(item);
  }
  unknown+=Math.max(0,controls.length-120);
  unknown+=form.querySelectorAll('[role="combobox"]:not(select),[role="textbox"]:not(input):not(textarea),[role="checkbox"]:not(input),[role="radio"]:not(input),[contenteditable="true"],iframe').length;
  // Structural/content version excludes filled values and edit counts: filling
  // while attending must retain coverage, while changed instructions invalidate it.
  for(const i of items){
    const r=i.attentionRegion,node=s.nodes.get(r.id);
    const prose=[...node.querySelectorAll('legend,label,p,h1,h2,h3,h4')].filter(n=>!n.closest('textarea,[contenteditable]')&&!n.querySelector('textarea,[contenteditable]')).map(n=>n.textContent.slice(0,500));
    const text=JSON.stringify([r.label,items.filter(n=>n.attentionRegion.id===r.id).map(n=>[n.id,n.label,n.required]),prose]);
    let h=2166136261;for(const c of text)h=Math.imul(h^c.charCodeAt(0),16777619);
    r.contentKey=(h>>>0).toString(36);
  }
  return {...base,scope:'form',scopeId,items,unknown};
}

export function reviewSnapshotScript(scopeTarget=null) {
  return `() => {const frame=(${GAZE_FRAME})();const data=(${inspectForm})(${JSON.stringify(scopeTarget)});return {...frame,...data};}`;
}

export function reviewCueScript({url,epoch,scopeTarget,item,scroll=false,owner}) {
  return `() => {
    if(location.href!==${JSON.stringify(url)}||performance.timeOrigin!==${JSON.stringify(epoch)})return {error:'stale_page'};
    const data=(${inspectForm})(${JSON.stringify(scopeTarget)});
    const item=data.items.find(x=>x.id===${JSON.stringify(item.id)});
    if(!item||item.signature!==${JSON.stringify(item.signature)})return {error:'resolved_or_changed'};
    return (${taskTargetScript({url,epoch,target:item.target,scroll,owner})})();
  }`;
}

// Only bounded aggregate numbers and existing region IDs enter this renderer.
// Read-only, click-through, page-local; never a screenshot or recorded gaze trace.
function renderHeatmap(payload) {
  const key='__sageAttentionHeatmapV1';
  if(window[key]){window[key]();if(!payload.clear)return {shown:false};}
  if(payload.clear)return {shown:false};
  if(location.href!==payload.url||performance.timeOrigin!==payload.epoch)return {error:'stale_page'};
  const initial=payload.inspect(payload.scopeTarget);
  if(initial.scopeId!==payload.scopeId)return {error:'stale_scope'};
  const root=document.createElement('div');root.setAttribute('data-sage-heatmap','');root.setAttribute('aria-hidden','true');
  root.style.cssText='position:fixed;inset:0;z-index:2147483645;pointer-events:none;';
  const legend=document.createElement('div');
  const label=payload.regions.some(r=>r.status==='covered')?'关注热图':'区域记录不足';
  legend.textContent=label+' · 浅 → 深 · 虚线：记录不足 · Esc 关闭';
  legend.style.cssText='position:absolute;right:16px;bottom:16px;background:white;color:#111;border:1px solid #111;border-radius:6px;padding:8px 12px;font:14px system-ui;';
  root.append(legend);document.documentElement.append(root);
  let boxes=[];
  const draw=()=>{
    if(location.href!==payload.url||performance.timeOrigin!==payload.epoch){close();return;}
    const fresh=payload.inspect(payload.scopeTarget);
    if(fresh.scopeId!==payload.scopeId){close();return;}
    for(const box of boxes)box.remove();boxes=[];
    for(const r of payload.regions){
      const item=fresh.items.find(i=>i.attentionRegion?.id===r.id),a=item?.attentionRegion;
      if(!a||a.contentKey!==r.contentKey)continue;
      if(!a.exposed)continue;
      const b=a.rect,e=document.createElement('div'),unknown=r.status==='unknown';
      const intensity=Math.max(0,Math.min(1,r.intensity));
      e.style.cssText=`position:absolute;box-sizing:border-box;left:${b.x}px;top:${b.y}px;width:${Math.max(0,b.right-b.x)}px;height:${Math.max(0,b.bottom-b.y)}px;border:1px ${unknown?'dashed':'solid'} #134e4a;border-radius:4px;background:${unknown?'transparent':`rgba(13,148,136,${.04+.24*intensity})`};`;
      root.insertBefore(e,legend);boxes.push(e);
    }
  };
  const escape=e=>{if(e.key==='Escape')close();};
  function close(){clearInterval(timer);clearTimeout(expiry);removeEventListener('keydown',escape,true);root.remove();if(window[key]===close)delete window[key];}
  const timer=setInterval(draw,500),expiry=setTimeout(close,30000);window[key]=close;
  addEventListener('keydown',escape,true);draw();return {shown:true,regions:payload.regions.length};
}
export function heatmapScript({clear=false,url,epoch,scopeTarget,scopeId,regions=[]}={}) {
  const bounded=regions.slice(0,120).map(r=>({id:r.id,contentKey:r.contentKey,label:r.label.slice(0,100),status:r.status,
    dwellMs:Number.isFinite(r.dwellMs)?Math.max(0,r.dwellMs):0,intensity:Number.isFinite(r.intensity)?Math.max(0,Math.min(1,r.intensity)):0}));
  return `() => (${renderHeatmap})({...${JSON.stringify({clear,url,epoch,scopeTarget,scopeId,regions:bounded})},inspect:${inspectForm}})`;
}
