import {describePageTarget,navigationEvidence} from './page-label.mjs';
import {activePageSurface} from './page-surface.mjs';

// Each evaluation can activate one navigation disclosure. The carrier checks
// cancellation between activations and reacquires the page before guidance.
function expandOne({url, epoch, visited, target}, describe, navigationState, activeSurface) {
  if (location.href !== url || performance.timeOrigin !== epoch) return {error:'stale_page'};
  const visible = node => node?.isConnected && node.checkVisibility({visibilityProperty:true, opacityProperty:true});
  const navigation = 'nav,ul,ol,[role="navigation"],[role="menu"],[role="tree"]';
  const documents = [document];
  for (const frame of document.querySelectorAll('iframe')) {
    try {
      if (visible(frame) && !frame.closest('[inert]') && frame.contentDocument?.body) documents.push(frame.contentDocument);
    } catch {}
  }
  const surface=activeSurface();
  if (target) {
    const node=window.__sagePageEvidenceV1?.nodes.get(target.nodeId);
    const info=node && documents.includes(node.ownerDocument) && visible(node) && !node.closest('[inert]') && surface.allows(node) ? describe(node) : null;
    if (!info?.enabled || !target.ui || info.label!==target.label || info.kind!==target.kind ||
        ['section','widget','naming','readOnly'].some(key=>info[key]!==target.ui[key]) ||
        target.ui.expanded!==false || navigationState(node).expanded!==false)
      return {error:'stale_menu'};
  }
  for (const [documentIndex, doc] of documents.entries()) {
    const nodes = doc.querySelectorAll('summary,[aria-expanded][aria-controls],.accordion .accordion-header');
    for (const [index, node] of [...nodes].entries()) {
      if (target && window.__sagePageEvidenceV1?.nodes.get(target.nodeId) !== node) continue;
      if (!visible(node) || !surface.allows(node) || node.closest('form,[data-sage-task-cue],[inert]') ||
          node.matches(':disabled,[aria-disabled="true"],input,select,textarea,[role="combobox"],[role="tab"]')) continue;
      let panel, expanded;
      if (node.matches('details > summary') && node.parentElement.querySelector('summary') === node) {
        panel = node.parentElement;
        expanded = panel.open;
      } else if (node.hasAttribute('aria-controls') && /^(true|false)$/.test(node.getAttribute('aria-expanded'))) {
        const ids = node.getAttribute('aria-controls').trim().split(/\s+/);
        if (ids.length === 1) panel = doc.getElementById(ids[0]);
        expanded = node.getAttribute('aria-expanded') === 'true';
      } else if (node.matches('.accordion .accordion-header') && node.nextElementSibling?.matches('.panel-body')) {
        panel = node.nextElementSibling;
        expanded = visible(panel);
      }
      if (!panel || expanded || panel === node || (panel.contains(node) && node.tagName !== 'SUMMARY')) continue;
      if (!panel.matches(navigation) && !panel.querySelector(navigation)) continue;
      if (panel.querySelector('form,input,textarea,select,[contenteditable="true"]')) continue;
      if (node.matches('a[href]')) {
        const href = node.getAttribute('href');
        if (href !== '#' && (!href.startsWith('#') || new URL(node.href).origin !== location.origin)) continue;
      }
      const info = describe(node);
      if (target && (info?.label !== target.label || info?.kind !== target.kind ||
          ['section','widget','naming'].some(key => info?.[key] !== target.ui?.[key]) || target.ui?.expanded !== false)) continue;
      if (!info?.enabled || info.kind === 'form-field' || /^(submit|save|delete|pay|confirm|提交|保存|删除|支付|确认)$/i.test(info.label)) continue;
      // Stable descriptors also suppress a disclosure replaced by an equivalent
      // DOM node during an accordion rerender.
      const key = JSON.stringify([documentIndex, panel.id || index, info.label, info.section]);
      if (visited.includes(key)) continue;
      const isExpanded = () => node.isConnected && (node.tagName === 'SUMMARY' ? panel.open
        : node.hasAttribute('aria-expanded') ? node.getAttribute('aria-expanded') === 'true' : visible(panel));
      node.click();
      const record = {key, label:info.label, activated:true};
      if (location.href !== url || performance.timeOrigin !== epoch) return {error:'page_changed_after_disclosure', ...record};
      const ready = () => [...panel.querySelectorAll('a,[role="menuitem"],[role="treeitem"],.tree-title')]
        .some(item => visible(item) && item.textContent.trim());
      if (ready()) return {...record, expanded:isExpanded(), ready:true};
      // This is a DOM observation window, not a deadline on task execution.
      // A still-empty panel remains an evidence gap and can be observed again.
      return new Promise(resolve => {
        let timer;
        const observer = new MutationObserver(() => {
          if (ready() || !node.isConnected || location.href !== url || performance.timeOrigin !== epoch) finish();
        });
        function finish() {
          observer.disconnect();
          clearTimeout(timer);
          resolve(location.href !== url || performance.timeOrigin !== epoch
            ? {error:'page_changed_after_disclosure', ...record}
            : {...record, expanded:isExpanded(), ready:ready()});
        }
        observer.observe(panel, {childList:true, subtree:true, attributes:true, characterData:true});
        timer = setTimeout(finish, 1500);
      });
    }
  }
  // A freshly revalidated target can be a legitimate manual disclosure even
  // when its structure is outside the automatic-navigation allowlist. No click
  // occurred on this path; dispatched or uncertain outcomes never reach it.
  return target ? {unsupported:true,activated:false,expanded:false} : {done:true};
}

export function menuExplorationScript(value) {
  return '() => (' + expandOne.toString() + ')(' + JSON.stringify(value) + ', ' + describePageTarget.toString() + ', ' + navigationEvidence.toString() + ', ' + activePageSurface.toString() + ')';
}
