// Fixed DOM operations: the model selects evidence, never code or selectors.
export function taskTargetScript({url,epoch,target,scroll=false,inspect=false,clear=false}) {
  return `() => {
    const key='__sageTaskCueV1';
    const clear=()=>{window[key]?.dispose();delete window[key];};
    if(${JSON.stringify(clear)}){clear();return {cleared:true};}
    if(location.href!==${JSON.stringify(url)}||performance.timeOrigin!==${JSON.stringify(epoch)})return {error:'stale_page'};
    const target=${JSON.stringify(target)};
    const scope=document.querySelector('main,article,[role="main"]')||document.body;
    const observed=target.nodeId?window.__sagePageEvidenceV1?.nodes.get(target.nodeId):null;
    const nodes=target.nodeId?(observed?[observed]:[]):[...scope.querySelectorAll('h1,h2,h3,h4,pre,a,label,button,[role="button"],input:not([type="hidden"]),textarea,select')];
    const candidates=nodes.filter(e=>{
      if(!e.isConnected||e.ownerDocument!==document||!e.checkVisibility()||e.closest('[data-sage-task-cue]'))return false;
      if(target.reviewNode&&window.__sageReviewV1?.nodes.get(target.reviewNode)!==e)return false;
      const field=e.matches('input,textarea,select');
      const label=((field?(e.labels?.[0]?.innerText||e.name||e.getAttribute('aria-label')):(e.innerText||e.getAttribute('aria-label')||e.closest('[title]')?.title))||'').trim().slice(0,160);
      const link=e.tagName==='A'&&/^https?:$/.test(e.protocol)&&e.hasAttribute('href');
      const kind=field?'form-field':/^H[1-4]$/.test(e.tagName)?'heading':link?'link':e.tagName==='PRE'?'code':'control';
      return (target.reviewNode?label.slice(0,100):label)===target.label&&kind===target.kind&&(e.id||e.closest('[id]')?.id||'')===(target.anchor||'');
    });
    if(candidates.length!==1)return {error:'ambiguous_or_missing'};
    const e=candidates[0];
    if(${JSON.stringify(inspect)})return {tag:e.tagName,href:e.tagName==='A'?e.href:'',label:target.label,download:e.hasAttribute('download'),disabled:!!e.disabled,pageUrl:location.href};
    clear();
    if(${JSON.stringify(scroll)})e.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    const r=e.getBoundingClientRect();
    if(r.bottom<=0||r.top>=innerHeight||r.right<=0||r.left>=innerWidth)return {error:'outside_viewport'};
    const host=document.createElement('div');host.dataset.sageTaskCue='1';
    host.style.cssText='position:fixed;pointer-events:none;z-index:2147483646;left:0;top:0;';
    const box=document.createElement('div');
    box.style.cssText='position:fixed;pointer-events:none;border:3px solid #2563eb;border-radius:6px;box-sizing:border-box;box-shadow:0 0 0 3px #ffffffaa;left:'+Math.max(0,r.left-4)+'px;top:'+Math.max(0,r.top-4)+'px;width:'+(Math.min(innerWidth,r.right+4)-Math.max(0,r.left-4))+'px;height:'+(Math.min(innerHeight,r.bottom+4)-Math.max(0,r.top-4))+'px;';
    box.setAttribute('aria-hidden','true');host.append(box);document.documentElement.append(host);
    const events=['scroll','resize','pagehide','input','pointerdown','keydown'];let timeout;
    const dispose=()=>{clearTimeout(timeout);observer.disconnect();for(const name of events)removeEventListener(name,clear,true);host.remove();};
    const observer=new MutationObserver(clear);
    observer.observe(document.body,{childList:true,subtree:true,attributes:true,characterData:true});
    window[key]={dispose};for(const name of events)addEventListener(name,clear,true);
    timeout=setTimeout(clear,12000);
    return {shown:true,label:target.label,expiresInMs:12000};
  }`;
}
