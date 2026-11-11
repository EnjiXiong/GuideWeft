// Fixed structural reader shared by task observation and cue revalidation.
// It returns DOM references locally, never site text, form values or selectors
// supplied by the model. A modal only scopes the next interaction; it does not
// assert that underlying task branches have been completed.
export function activePageSurface() {
  const visible = node => {
    if (!node?.isConnected || !node.checkVisibility({visibilityProperty:true,opacityProperty:true})) return false;
    const rect = node.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };
  function inDocument(doc) {
    const view = doc.defaultView;
    const candidates = [];
    for (const root of doc.querySelectorAll('dialog[open],[role=dialog][aria-modal=true],[role=alertdialog][aria-modal=true]')) {
      if (!visible(root)) continue;
      const native = root.matches('dialog:modal');
      if (!native && root.getAttribute('aria-modal') !== 'true') continue;
      candidates.push({root,native,z:Number.parseFloat(view.getComputedStyle(root).zIndex)||0});
    }
    // EasyUI exposes modal masks and window panels as siblings. A generic
    // .window alone is not modal: require a visible positioned mask behind it,
    // and a framework body within the same panel.
    for (const mask of doc.querySelectorAll('.window-mask')) {
      if (!visible(mask)) continue;
      const ms = view.getComputedStyle(mask), mr = mask.getBoundingClientRect();
      const mz = Number.parseFloat(ms.zIndex);
      if (!['absolute','fixed'].includes(ms.position) || !Number.isFinite(mz)) continue;
      for (const root of mask.parentElement?.querySelectorAll(':scope > .panel.window') || []) {
        if (!visible(root) || !root.querySelector(':scope > .window-body')) continue;
        const rs = view.getComputedStyle(root), rr = root.getBoundingClientRect(), z = Number.parseFloat(rs.zIndex);
        if (!['absolute','fixed'].includes(rs.position) || !Number.isFinite(z) || z <= mz ||
            Math.min(mr.right,rr.right) <= Math.max(mr.left,rr.left) ||
            Math.min(mr.bottom,rr.bottom) <= Math.max(mr.top,rr.top)) continue;
        candidates.push({root,native:false,z});
      }
    }
    if (!candidates.length) return null;
    candidates.sort((a,b)=>Number(b.native)-Number(a.native)||b.z-a.z);
    const first = candidates[0];
    const peers = candidates.filter(candidate=>candidate.native===first.native && candidate.z===first.z);
    if (peers.length === 1) return first.root;
    // Equal stacking order is common in nested dialogs. Prefer the root at
    // the actual foreground hit; DOM order alone is not a visibility proof.
    for (const candidate of peers.toReversed()) {
      const rect = candidate.root.getBoundingClientRect();
      const x = Math.max(0,Math.min(view.innerWidth-1,rect.left+rect.width/2));
      const y = Math.max(0,Math.min(view.innerHeight-1,rect.top+rect.height/2));
      if (candidate.root.contains(doc.elementFromPoint(x,y))) return candidate.root;
    }
    return first.root;
  }
  const top = inDocument(document), roots = top ? [top] : [];
  if (!top) {
    for (const frame of document.querySelectorAll('iframe')) {
      if (!visible(frame)) continue;
      try {
        const child = frame.contentDocument;
        if (!child?.body) continue;
        const root = inDocument(child);
        if (root) roots.push(root);
      } catch {}
    }
  }
  return {
    active:roots.length>0,
    roots,
    allows(node) {
      if (!roots.length) return true;
      for (const root of roots) {
        if (node.ownerDocument === root.ownerDocument && root.contains(node)) return true;
        const frame = node.ownerDocument?.defaultView?.frameElement;
        if (frame?.ownerDocument === root.ownerDocument && frame.contentDocument === node.ownerDocument && root.contains(frame)) return true;
      }
      return false;
    }
  };
}
