export const PAGE_TARGETS = 'h1,h2,h3,h4,pre,a,label,button,summary,[role="button"],[role="tab"],[role="menuitem"],[role="link"],[role="combobox"],[role="textbox"],[role="checkbox"],[role="radio"],[role="option"],input:not([type="hidden"]),textarea,select';

// Fixed browser reader shared by the observation and later target checks.
export function describePageTarget(node) {
  const clean = text => (text || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  const visible = el => el?.checkVisibility({visibilityProperty:true, opacityProperty:true});
  // Exclude text from controls inside wrapping labels (e.g. select options).
  function caption(el) {
    if (!visible(el)) return '';
    if (!el.querySelector('input,select,textarea,[contenteditable=true]')) return clean(el.innerText);
    const walker = el.ownerDocument.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const words = [];
    while (walker.nextNode()) {
      const parent = walker.currentNode.parentElement;
      if (visible(parent) && !parent.closest('input,select,textarea,script,style,[contenteditable=true]')) words.push(walker.currentNode.textContent);
    }
    return clean(words.join(' '));
  }
  function labelledBy(el) {
    const ids = (el.getAttribute('aria-labelledby') || '').trim().split(/\s+/).filter(Boolean);
    return clean(ids.map(id => caption(el.ownerDocument.getElementById(id))).filter(Boolean).join(' '));
  }
  const field = node.matches('input:not([type=button],[type=submit],[type=reset]),textarea,select,[role=combobox],[role=textbox],[role=checkbox],[role=radio]');
  const nativeButton = node.matches('input[type=button],input[type=submit],input[type=reset]');
  let label = field ? Array.from(node.labels || []).map(caption).find(Boolean) : nativeButton ? clean(node.getAttribute('value')) : caption(node);
  label ||= labelledBy(node);
  if (!label && field && node.matches(':placeholder-shown')) label = clean(node.getAttribute('placeholder'));
  let naming = 'visible';
  if (!label) {
    label = clean(node.getAttribute('aria-label') || node.getAttribute('title'));
    naming = 'accessible';
  }
  if (!label) return null; // HTML name/id are implementation details.
  const link = node.tagName === 'A' && /^https?:$/.test(node.protocol) && node.hasAttribute('href');
  const kind = field ? 'form-field' : /^H[1-4]$/.test(node.tagName) ? 'heading' : link ? 'link' : node.tagName === 'PRE' ? 'code' : 'control';
  const groupSelector = 'fieldset,section,form,nav,article,[role=group],[role=region],[role=dialog]';
  let section = '';
  for (let group = node.closest(groupSelector); group && !section; group = group.parentElement?.closest(groupSelector)) {
    const heading = group.querySelector(':scope > legend,:scope > h1,:scope > h2,:scope > h3,:scope > h4,:scope > header > :is(h1,h2,h3,h4)');
    section = labelledBy(group) || caption(heading);
  }
  if (section === label) section = '';
  const widget = clean(node.getAttribute('role') || (field && node.type) || node.tagName.toLowerCase()).slice(0,60);
  return {label,kind,link,naming,section,widget,enabled:!node.matches(':disabled,[aria-disabled=true]'),readOnly:!!node.readOnly||node.getAttribute('aria-readonly')==='true'};
}
