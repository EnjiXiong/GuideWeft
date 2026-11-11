// Fixed DOM reader. A custom picker exposes labels only while its uniquely
// associated listbox is open; neither selected values nor backing inputs are read.
export function choiceOptions(node, surface) {
  const doc = node?.ownerDocument;
  if (!doc || !node.matches('[role="combobox"]') ||
      node.getAttribute('aria-expanded') !== 'true') return [];
  const unavailable = '[hidden],[disabled],[inert],[aria-hidden="true"],[aria-disabled="true"],:disabled';
  const editable = 'input,textarea,select,[contenteditable]:not([contenteditable="false"]),[role="textbox"]';
  const visible = element => {
    if (!element?.isConnected || element.closest(unavailable) ||
        !element.checkVisibility({visibilityProperty:true,opacityProperty:true})) return false;
    const rect = element.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };
  if (!visible(node) || node.closest(editable) || node.querySelector(editable) ||
      !surface?.allows(node)) return [];
  function references(element) {
    return ['aria-controls','aria-owns'].flatMap(name => {
      const text = element.getAttribute(name);
      return text === null ? [] : text.trim().split(/\s+/);
    });
  }
  const refs = references(node);
  if (!refs.length || refs.some(id => !id) || new Set(refs).size !== 1) return [];
  // Repeated IDs inside one ARIA attribute are malformed, even though controls
  // and owns may both name the same single panel.
  for (const name of ['aria-controls','aria-owns']) {
    if (node.hasAttribute(name) && node.getAttribute(name).trim().split(/\s+/).length !== 1) return [];
  }
  const id = refs[0];
  const panels = [...doc.querySelectorAll('[id]')].filter(element => element.id === id);
  if (panels.length !== 1) return [];
  const panel = panels[0];
  if (panel === node || panel.contains(node) || panel.ownerDocument !== doc ||
      !panel.matches('[role="listbox"]') || !visible(panel) || !surface.allows(panel)) return [];
  const dialog = 'dialog,[role="dialog"],[role="alertdialog"],.panel.window';
  if (node.closest(dialog) !== panel.closest(dialog)) return [];
  const consumers = [...doc.querySelectorAll('[role="combobox"]')]
    .filter(element => references(element).includes(id));
  if (consumers.length !== 1 || consumers[0] !== node) return [];
  if (panel.querySelector('[role="listbox"]')) return [];
  const forbidden = 'input,textarea,select,button,a,summary,output,script,style,iframe,canvas,svg,img,video,audio,' +
    '[contenteditable]:not([contenteditable="false"]),[aria-live]:not([aria-live="off"]),' +
    '[role]:not([role="option"]):not([role="none"]):not([role="presentation"])';
  const labels = [];
  for (const option of panel.querySelectorAll('[role="option"]')) {
    if (option.closest('[role="listbox"]') !== panel || !visible(option)) continue;
    if (!surface.allows(option) || option.closest(dialog) !== node.closest(dialog) ||
        option.closest('output,[contenteditable]:not([contenteditable="false"]),[aria-live]:not([aria-live="off"])') ||
        option.matches(forbidden) || option.querySelector(forbidden) || option.querySelector('[role="option"]')) return [];
    // Simple presentational inline markup is safe; arbitrary widgets, dynamic
    // output and a nested native control must not become an option caption.
    if ([...option.querySelectorAll('*')].some(child =>
        !child.matches('span,b,strong,em,i,small,abbr,sup,sub,br') ||
        !visible(child) && child.tagName !== 'BR' ||
        child.hasAttribute('tabindex') ||
        [...child.attributes].some(attribute => /^on/i.test(attribute.name)))) return [];
    const label = (option.innerText || '').replace(/\s+/g, ' ').trim();
    if (!label || label.length > 120) return [];
    labels.push(label);
    if (labels.length > 32) return [];
  }
  // Preserve ambiguity instead of deduplicating two different selectable nodes.
  if (new Set(labels.map(label => label.toLocaleLowerCase())).size !== labels.length) return [];
  return labels;
}
