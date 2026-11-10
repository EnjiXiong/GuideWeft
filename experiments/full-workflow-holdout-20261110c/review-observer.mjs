// Generic, read-only DOM observation. No task answers or model source IDs.
export function observeReviewDom({expectedHit = null, nativeView} = {}) {
  const frame = document.querySelector('iframe'), doc = frame?.contentDocument;
  const main = doc?.querySelector('main');
  if (!main || doc.readyState !== 'complete' || !nativeView?.ready) return {ready:false};
  const text = node => String(node?.innerText ?? node?.textContent ?? '').trim();
  const visible = node => {
    if (!node || node.closest('[hidden],[aria-hidden="true"]')) return false;
    const style = node.ownerDocument.defaultView.getComputedStyle(node);
    return style.display !== 'none' && style.visibility !== 'hidden' && node.getClientRects().length > 0;
  };
  const stable = node => node?.hasAttribute('data-out') ? 'out:' + node.getAttribute('data-out') :
    node?.hasAttribute('data-eval') ? 'eval:' + node.getAttribute('data-eval') : null;
  function hit(owner,x,y) {
    const node=owner.elementFromPoint(x,y);
    if (node?.tagName === 'IFRAME') {
      const box=node.getBoundingClientRect();
      return node.contentDocument ? hit(node.contentDocument,x-box.x-node.clientLeft,y-box.y-node.clientTop) : null;
    }
    return node?.closest('[data-eval]') || null;
  }
  let cue=null;
  for (const owner of [document,doc]) {
    const box=owner.querySelector('[data-sage-task-cue] div')?.getBoundingClientRect();
    if (box?.width && box.height) { cue=hit(owner,box.x+box.width/2,box.y+box.height/2); if(cue)break; }
  }
  const cueKey=cue?.getAttribute('data-eval') ?? null;
  const objects=[], anchors=new Map(), claimed=[], seen=new Set();
  let issue=null;
  function add(key,observedText,anchor) {
    if (!key || seen.has(key)) { issue='ambiguous-dom-object-key'; return; }
    seen.add(key); objects.push({objectKey:key,observedText}); anchors.set(key,anchor);
  }
  const fields=[...main.querySelectorAll('[data-out],input[data-eval],textarea[data-eval],select[data-eval]')].filter(visible);
  for (const node of fields) {
    const key=stable(node);
    let group=node.closest('p,.field,label,[data-field]');
    if (!group || group.querySelectorAll('[data-out],input,textarea,select').length !== 1) group=node;
    claimed.push(group);
    const value=node.hasAttribute('data-out') ? text(node) :
      node.type === 'checkbox' || node.type === 'radio' ? node.checked : node.value;
    let observed=text(group);
    if (node.matches('input:not([type="checkbox"]):not([type="radio"]),textarea,select') &&
        typeof value==='string' && value && !observed.includes(value)) observed += (observed ? '\n' : '') + value;
    add(key,observed,group);
  }
  const residue=new Map(), unresolvedNodes=new Map(), walker=doc.createTreeWalker(main,4);
  for (let node=walker.nextNode();node;node=walker.nextNode()) {
    const parent=node.parentElement, value=node.nodeValue?.trim();
    if (!value || !visible(parent) || parent.closest('script,style,button,a,select,option,h1,h2,h3,h4,h5,h6') ||
        claimed.some(group=>group.contains(parent))) continue;
    let region=parent;
    while(region!==main && !(stable(region)&&region.matches('section,main,[role="group"],[role="region"],[data-eval]'))) region=region.parentElement;
    const key=stable(region);
    let block=parent.closest('p,li,dt,dd,pre,blockquote');
    if (!block || !region.contains(block)) {
      const div=parent.closest('div');
      if (div && div!==region && region.contains(div)) {
        const interactive='button,a,input,select,textarea,[contenteditable]:not([contenteditable="false"]),[role="button"],[role="link"],[role="textbox"],[role="checkbox"],[role="radio"],[role="combobox"],[role="listbox"],[tabindex],[onclick]';
        if (!/^(?:block|flow-root|flex|grid|table|list-item)$/.test(doc.defaultView.getComputedStyle(div).display) ||
            div.closest(interactive) || div.querySelector(interactive)) {
          unresolvedNodes.set(div,'unsupported-text-block');continue;
        }
        block=div;
      } else block=region;
    }
    if (!key) { unresolvedNodes.set(block,'unstable-dom-region'); continue; }
    if (claimed.some(group=>block.contains(group))) { unresolvedNodes.set(block,'ambiguous-mixed-text-region'); continue; }
    if (!residue.has(key)) residue.set(key,{blocks:new Set()});
    residue.get(key).blocks.add(block);
  }
  for (const [key,{blocks}] of residue) {
    if (blocks.size!==1) {
      for (const block of blocks) unresolvedNodes.set(block,'ambiguous-unmarked-text-blocks');
      continue;
    }
    const block=[...blocks][0];
    add('text:'+key,text(block),block);
  }
  let region=cue?.closest('section,form,main,[role="group"],[role="region"]') || null;
  if (cue?.matches('[data-out],input:not([type="checkbox"]):not([type="radio"]),textarea,select'))
    region=[...anchors.values()].find(anchor=>anchor.contains(cue)) || region;
  const scopeObjectKeys=objects.filter(item=>region && region.contains(anchors.get(item.objectKey))).map(item=>item.objectKey);
  const unresolved=[];
  for (const [node,reason] of unresolvedNodes) {
    // Only the requested visible scope matters. An unresolved ancestor can
    // aggregate a perfectly identified field; do not mistake that aggregation
    // for a second occurrence, or let unrelated text veto every field.
    const block=region?.contains(node)?node:node.contains(region)?region:null;
    if (!block) continue;
    const observedText=text(block),covered=[];
    for (const object of objects) {
      const anchor=anchors.get(object.objectKey);
      if (!block.contains(anchor)) continue;
      const rendered=text(anchor);
      if (!rendered) continue;
      const start=observedText.indexOf(rendered);
      // DOM containment plus a UNIQUE exact rendered span is required. A
      // repeated string or failed mapping is not permission to guess a span.
      if (start<0 || observedText.indexOf(rendered,start+1)>=0) continue;
      covered.push({objectKey:object.objectKey,start,end:start+rendered.length});
    }
    unresolved.push({issue:reason,observedText,covered});
  }
  const nativeValues=Object.entries(nativeView.values || {}).sort(([a],[b])=>a.localeCompare(b));
  const snapshot={nativeStateKey:JSON.stringify([nativeView.shellUrl,nativeView.frameUrl,nativeView.view,
    nativeValues,nativeView.customText,nativeView.menuOpen]),objects};
  return {ready:true,cueKey,expectedHitMatches:cueKey===nativeView.hit && (expectedHit===null || cueKey===expectedHit),
    issue,scopeObjectKeys,unresolved,snapshot};
}

export function bindReviewItems(observation, reviewItems) {
  if (!observation?.ready || observation.issue || !observation.expectedHitMatches)
    return {ok:false,reason:observation?.issue || 'changed-or-unobserved-cue'};
  if (!Array.isArray(reviewItems) || !reviewItems.length) return {ok:false,reason:'missing-review-evidence'};
  const scoped=new Set(observation.scopeObjectKeys), objects=observation.snapshot.objects.filter(item=>scoped.has(item.objectKey));
  const items=[];
  for (const item of reviewItems) {
    if (typeof item?.quote!=='string' || !item.quote.trim()) return {ok:false,reason:'missing-review-evidence'};
    const quote=item.quote.trim(), matches=objects.filter(object=>object.observedText.includes(quote));
    if (matches.length!==1) return {ok:false,reason:matches.length?'ambiguous-observed-quote':'unobserved-quote'};
    for (const region of observation.unresolved || []) {
      let offset=region.observedText.indexOf(quote);
      while (offset>=0) {
        // Only the matched real object can explain this occurrence. Unknown
        // text never creates an object or counts as reviewed evidence.
        const covered=region.covered.some(span=>span.objectKey===matches[0].objectKey &&
          span.start<=offset && span.end>=offset+quote.length);
        if (!covered) return {ok:false,reason:'unresolved-observed-quote'};
        offset=region.observedText.indexOf(quote,offset+1);
      }
    }
    items.push({objectKey:matches[0].objectKey,quote});
  }
  return {ok:true,items};
}

// Run the frozen observer and object extraction synchronously in one browser evaluation.
export function makeReviewObservation(readPage) {
  if (typeof readPage !== 'function') throw new TypeError('An independent native observer is required.');
  return Function('return function readActorPage(args={}) { const view=(' + readPage.toString() +
    ')(); const review=(' + observeReviewDom.toString() +
    ')({...args,nativeView:view}); return {view,review}; }')();
}
