import {describePageTarget,navigationEvidence,PAGE_TARGETS} from './page-label.mjs';
import {taskNavigationFor} from './browser-rules.mjs';
import {activePageSurface} from './page-surface.mjs';
// The carrier supplies a snapshot. The page function accepts no selectors or model code.
function highlight({url, epoch, target, scroll, inspect, clear, owner, requireUnique, menuMatch, activateNavigation}, describe, selectors, navigation, taskNavigation, activeSurface) {
  const key = '__sageTaskCueV1';
  if (clear) {
    const cue = window[key];
    if (cue && (!owner || cue.owner === owner)) cue.dispose();
    return {cleared: true};
  }
  if (location.href !== url || performance.timeOrigin !== epoch) return {error: 'stale_page'};

  function liveDocument(doc) {
    if (doc === document) return true;
    const frame = doc.defaultView?.frameElement;
    return frame?.ownerDocument === document && frame.isConnected && frame.contentDocument === doc && !frame.closest('[inert]') && frame.checkVisibility({visibilityProperty:true,opacityProperty:true});
  }
  function matches(node, checkNavigation = true) {
    if (!node || !node.isConnected || !liveDocument(node.ownerDocument) || !node.checkVisibility({visibilityProperty: true, opacityProperty: true})
        || node.matches(':disabled,[aria-disabled="true"]') || node.closest('[inert],[data-sage-task-cue]')) return false;
    if (!activeSurface().allows(node)) return false;
    if (target.reviewNode && window.__sageReviewV1?.nodes.get(target.reviewNode) !== node) return false;
    if (target.ui) {
      const current = describe(node);
      if (current?.label !== target.label || current.kind !== target.kind || current.section !== target.ui.section ||
          current.naming !== target.ui.naming || current.widget !== target.ui.widget || current.readOnly !== target.ui.readOnly || !current.enabled ||
          current.recordRevision !== target.ui.recordRevision) return false;
      if (!checkNavigation) return true;
      const nav = navigation(node, !!menuMatch);
      return nav.expanded === target.ui.expanded && nav.selected === target.ui.selected && (!menuMatch || nav.menuItems?.includes(menuMatch));
    }
    const field = node.matches('input,textarea,select');
    const name = field ? node.labels?.[0]?.innerText || node.name || node.getAttribute('aria-label')
      : node.innerText || node.getAttribute('aria-label') || node.closest('[title]')?.title;
    const label = (name || '').trim().slice(0, target.reviewNode ? 100 : 160);
    const link = node.tagName === 'A' && /^https?:$/.test(node.protocol) && node.hasAttribute('href');
    const kind = field ? 'form-field' : /^H[1-4]$/.test(node.tagName) ? 'heading'
      : link ? 'link' : node.tagName === 'PRE' ? 'code' : 'control';
    return label === target.label && kind === target.kind && (node.id || node.closest('[id]')?.id || '') === (target.anchor || '');
  }

  const scope = document.querySelector('main,article,[role="main"]') || document.body;
  const candidates = target.nodeId ? [window.__sagePageEvidenceV1?.nodes.get(target.nodeId)]
    : target.reviewNode ? [window.__sageReviewV1?.nodes.get(target.reviewNode)]
    : Array.from(scope.querySelectorAll('h1,h2,h3,h4,pre,a,label,button,[role="button"],input:not([type="hidden"]),textarea,select'));
  const found = candidates.filter(node=>matches(node));
  if (inspect && !found.length && target.nodeId && target.ui?.expanded===false && matches(candidates[0],false) && navigation(candidates[0]).expanded===true)
    return {error:'disclosure_opened'};
  if (found.length !== 1) return {error: 'ambiguous_or_missing'};
  const node = found[0], doc = node.ownerDocument, view = doc.defaultView;
  if (requireUnique) {
    const documents=[document, ...Array.from(document.querySelectorAll('iframe'), f=>f.contentDocument).filter(d=>d && liveDocument(d))];
    let count=0;
    for (const d of documents) {
      const nodes=d.querySelectorAll(selectors);
      for (const candidate of nodes) {
        if (candidate.tagName==='LABEL' && candidate.control) continue;
        if (matches(candidate) && ++count>1) return {error:'ambiguous_or_missing'};
      }
    }
    if (count!==1) return {error:'ambiguous_or_missing'};
  }
  if(activateNavigation){
    const current=taskNavigation(node);
    if(!current||current.proof!==activateNavigation.proof)return {error:'navigation_changed'};
    node.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
    if(!matches(node)||taskNavigation(node)?.proof!==current.proof)return {error:'navigation_changed'};
    const rect=node.getBoundingClientRect(),x=rect.left+rect.width/2,y=rect.top+rect.height/2;
    const hit=doc.elementFromPoint(x,y);
    if(!hit||!node.contains(hit))return {error:'obscured_target'};
    if(doc!==document){const frame=view.frameElement,r=frame.getBoundingClientRect();if(document.elementFromPoint(r.left+x,r.top+y)!==frame)return {error:'obscured_target'};}
    const container=current.kind==='get-form'?doc.getElementById(current.containerId):null;
    const popup=current.kind==='get-form'?doc.getElementById(current.popupId):null;
    const panel=current.kind==='tab'?(current.panelId?doc.getElementById(current.panelId):[...node.closest('.tabs-container').children].find(child=>child.classList.contains('tabs-panels')).children[current.panelIndex]):null;
    node.click(); // Genuine application activation; never reconstruct its modal.
    const initial=container?[...container.childNodes]:[],start=Date.now();
    const shown=el=>el?.isConnected&&el.checkVisibility({visibilityProperty:true,opacityProperty:true});
    return new Promise(resolve=>{
      const check=()=>{
        if(!liveDocument(doc)||!node.isConnected)return resolve({activated:true,ready:false,kind:current.kind});
        const changed=container&&([...container.childNodes].length!==initial.length||[...container.childNodes].some((child,i)=>child!==initial[i]));
        const ready=current.kind==='get-form'?shown(popup)&&changed:shown(panel);
        if(ready||Date.now()-start>=15000)return resolve({activated:true,ready:!!ready,kind:current.kind});
        setTimeout(check,50);
      };check();
    });
  }
  if (inspect) return {tag: node.tagName, href: node.tagName === 'A' ? node.href : '', label: target.label,
    download: node.hasAttribute('download'), disabled: !!node.disabled, pageUrl: location.href,navigation:taskNavigation(node)};

  if (scroll) node.scrollIntoView({block: 'center', inline: 'nearest', behavior: 'instant'});
  let clips = [];
  function readClips() {
    clips = [];
    for (let parent = node.parentElement; parent && parent !== doc.documentElement; parent = parent.parentElement) {
      const style = getComputedStyle(parent);
      if (style.overflowX !== 'visible' || style.overflowY !== 'visible') {
        clips.push({parent, x: style.overflowX !== 'visible', y: style.overflowY !== 'visible'});
      }
    }
  }
  function bounds() {
    const rect = node.getBoundingClientRect();
    let left = Math.max(0, rect.left - 4), right = Math.min(view.innerWidth, rect.right + 4);
    let top = Math.max(0, rect.top - 4), bottom = Math.min(view.innerHeight, rect.bottom + 4);
    for (const {parent, x, y} of clips) {
      const clip = parent.getBoundingClientRect();
      if (x) {left = Math.max(left, clip.left + parent.clientLeft); right = Math.min(right, clip.left + parent.clientLeft + parent.clientWidth);}
      if (y) {top = Math.max(top, clip.top + parent.clientTop); bottom = Math.min(bottom, clip.top + parent.clientTop + parent.clientHeight);}
    }
    return rect.width && rect.height && right > left && bottom > top ? [left, top, right - left, bottom - top] : null;
  }
  readClips();
  const initial = bounds();
  if (!initial) return {error: 'outside_viewport'};
  window[key]?.dispose();
  const host = doc.createElement('div');
  host.dataset.sageTaskCue = '1';
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = 'position:fixed;pointer-events:none;z-index:2147483646;left:0;top:0;';
  const box = doc.createElement('div');
  box.style.cssText = 'position:fixed;pointer-events:none;border:3px solid #2563eb;border-radius:6px;box-sizing:border-box;box-shadow:0 0 0 3px #ffffffaa;';
  host.append(box);
  doc.documentElement.append(host);

  let previous, frame, dirty = false, lastScopeCheck = 0;
  function paint(rect) {
    const shape = rect?.join(',') || '';
    if (shape === previous) return;
    previous = shape;
    box.style.display = rect ? 'block' : 'none';
    if (rect) ['left', 'top', 'width', 'height'].forEach((name, i) => { box.style[name] = rect[i] + 'px'; });
  }
  function follow() {
    if (url !== location.href || !liveDocument(doc) || !node.isConnected || !host.isConnected) return dispose();
    // Modal visibility can change through CSS or a newly loaded frame without
    // a mutation in the original target document. Recheck scope, not cue age.
    if (Date.now() - lastScopeCheck >= 100) {
      lastScopeCheck = Date.now();
      if (!activeSurface().allows(node)) return dispose();
    }
    if (dirty) {
      if (!matches(node)) return dispose();
      readClips();
      dirty = false;
    }
    // Layout may move without a DOM mutation (e.g. fonts and CSS transitions).
    paint(bounds());
    frame = requestAnimationFrame(follow);
  }
  const observer = new MutationObserver(records => {
    if (records.some(record => !host.contains(record.target))) {
      // A newly opened parent modal invalidates an iframe cue immediately;
      // a covered frame need not receive another animation frame to clear it.
      if (!activeSurface().allows(node)) return dispose();
      dirty = true;
    }
  });
  function activated(event) {
    if (event.composedPath().includes(node) || Array.from(node.labels || []).some(label => label.contains(event.target))) dispose();
  }
  function dispose() {
    observer.disconnect();
    cancelAnimationFrame(frame);
    for (const name of ['click', 'input', 'change']) view.removeEventListener(name, activated, true);
    for (const name of ['pagehide', 'popstate', 'hashchange']) removeEventListener(name, dispose, true);
    if (window[key]?.dispose === dispose) delete window[key];
    host.remove();
  }
  window[key] = {dispose, owner};
  observer.observe(doc.documentElement, {subtree: true, childList: true, characterData: true, attributes: true});
  // A parent-page modal can cover a cued iframe without mutating that frame.
  if (doc !== document) observer.observe(document.documentElement, {subtree:true,childList:true,attributes:true});
  for (const frame of document.querySelectorAll('iframe')) {
    try {
      const child = frame.contentDocument;
      if (child?.documentElement && child !== doc && liveDocument(child))
        observer.observe(child.documentElement, {subtree:true,childList:true,attributes:true});
    } catch {}
  }
  for (const name of ['click', 'input', 'change']) view.addEventListener(name, activated, true);
  for (const name of ['pagehide', 'popstate', 'hashchange']) addEventListener(name, dispose, true);
  paint(initial);
  frame = requestAnimationFrame(follow);
  return {shown: true, label: target.label};
}

export function taskTargetScript(options) {
  return `() => (${highlight})(${JSON.stringify(options)},${describePageTarget},${JSON.stringify(PAGE_TARGETS)},${navigationEvidence},${taskNavigationFor},${activePageSurface})`;
}
