export const PAGE_TARGETS = 'tr,h1,h2,h3,h4,[role=heading],.panel.window > .panel-header > .panel-title,pre,a,label,button,summary,[aria-expanded][aria-controls],.accordion .accordion-header,[role="button"],[role="tab"],[role="menuitem"],[role="link"],[role="combobox"],[role="textbox"],[role="checkbox"],[role="radio"],[role="option"],[role="treeitem"],.tree-node > .tree-title,div,span,input:not([type="hidden"]),textarea,select';

// Inspect the destinations of a rendered disclosure without changing its state.
// Only navigation labels inside its own controlled panel are route evidence.
export function navigationEvidence(node, explore = false) {
  if(node.matches('.datagrid-body tr.datagrid-row > td[field] > .datagrid-cell'))
    return {selected:node.closest('tr.datagrid-row').classList.contains('datagrid-row-selected')};

  if(node.matches('.tree-node > .tree-title') && node.closest('ul.tree,[role=tree]'))
    return {selected:node.parentElement.classList.contains('tree-node-selected')};
  if(node.matches('[role=treeitem][aria-selected]'))
    return {selected:node.getAttribute('aria-selected')==='true'};
  // Choice disclosure state is useful even for owns-only widgets. Choice
  // options are read separately; never turn listbox content into menu routes.
  if (node.matches('[role="combobox"]')) {
    const value = node.getAttribute('aria-expanded');
    return /^(true|false)$/.test(value) ? {expanded:value === 'true'} : {};
  }
  let panel, expanded;
  if (node.matches('details > summary') && node.parentElement.querySelector('summary') === node) {
    panel = node.parentElement;
    expanded = panel.open;
  } else if (node.hasAttribute('aria-controls') && /^(true|false)$/.test(node.getAttribute('aria-expanded'))) {
    const ids = node.getAttribute('aria-controls').trim().split(/\s+/);
    if (ids.length === 1) panel = node.ownerDocument.getElementById(ids[0]);
    expanded = node.getAttribute('aria-expanded') === 'true';
  } else if (node.matches('.accordion .accordion-header') && node.nextElementSibling?.matches('.panel-body')) {
    panel = node.nextElementSibling;
    expanded = panel.checkVisibility({visibilityProperty:true, opacityProperty:true});
  }
  if (!panel || panel === node || (panel.contains(node) && !node.matches('details > summary'))) {
    if (node.matches('[role="tab"][aria-selected]')) return {selected:node.getAttribute('aria-selected') === 'true'};
    if (node.matches('li > a.tabs-inner')) return {selected:node.parentElement.classList.contains('tabs-selected')};
    return {};
  }
  if (expanded || !explore) return {expanded};
  const items = new Set(), itemSelector = 'a,[role="menuitem"],[role="treeitem"],.tree-title';
  const view = panel.ownerDocument.defaultView;
  function availableInsidePanel(el) {
    for (let parent = el; parent && parent !== panel; parent = parent.parentElement) {
      if (parent.matches('[hidden],[inert],[aria-hidden="true"],[aria-disabled="true"],form,table,[role="grid"],details:not([open])')) return false;
      const style = view.getComputedStyle(parent);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') return false;
    }
    return true;
  }
  for (const item of panel.querySelectorAll(itemSelector)) {
    if (node.contains(item) || item.querySelector(itemSelector) || !availableInsidePanel(item)) continue;
    if (!item.closest('nav,ul,ol,[role="navigation"],[role="menu"],[role="tree"]') &&
        !item.matches('[role="menuitem"],[role="treeitem"],.tree-title')) continue;
    const words = [], walker = panel.ownerDocument.createTreeWalker(item, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const el = walker.currentNode.parentElement;
      if (!el.closest('script,style,input,select,textarea,[contenteditable="true"]') && availableInsidePanel(el)) words.push(walker.currentNode.textContent);
    }
    const label = words.join(' ').replace(/\s+/g,' ').trim();
    if (label && label.length <= 80) items.add(label);
    if (items.size >= 12) break;
  }
  return {expanded, menuItems:[...items]};
}

// Fixed browser reader shared by the observation and later target checks.
export function describePageTarget(node) {
  const clean = text => (text || '').replace(/\s+/g, ' ').trim().slice(0, 160);
  const visible = el => el?.checkVisibility({visibilityProperty:true, opacityProperty:true});
  // Returned summaries often contain ordinary table rows rather than inputs.
  // Prove column alignment from semantic headers; export captions/presence
  // only, never the record values. A row is a read target, not a click target
  // or a claim that the server has saved/approved its contents.
  if (node.matches('tr')) {
    const table=node.closest('table'), rows=table&&[...table.rows].filter(r=>r.closest('table')===table);
    const position=rows?.indexOf(node), cells=[...node.cells];
    const editable='input:not([type=hidden],[type=button],[type=submit],[type=reset],[type=checkbox],[type=radio]),textarea,select,[contenteditable]:not([contenteditable=false]),[role=textbox],[role=combobox],[role=spinbutton]';
    const dynamic='input,textarea,select,button,a,output,[contenteditable],[aria-live],[role=status],[role=note],[role=tooltip]';
    if(!table||!visible(node)||node.closest('[contenteditable]:not([contenteditable=false])')||
       cells.length<2||cells.some(c=>c.colSpan!==1||c.rowSpan!==1)||node.querySelector(editable)||node.querySelector('table'))return null;
    const headers=rows.slice(0,position).filter(r=>{
      const hs=[...r.cells];
      return visible(r)&&hs.length===cells.length&&hs.every(h=>h.colSpan===1&&h.rowSpan===1)&&
        hs.filter(h=>h.matches('th:not([scope=row]),[role=columnheader]')).length>=2&&
        hs.every(h=>!h.innerText.trim()||h.matches('th:not([scope=row]),[role=columnheader]'));
    });
    const header=headers.at(-1);if(!header||node.querySelector('th,[role=columnheader]'))return null;
    if(rows.slice(rows.indexOf(header),position+1).some(r=>[...r.cells].some(c=>c.rowSpan!==1)))return null;
    const columns=[],values=[];
    for(let i=0;i<cells.length;i++){
      const head=header.cells[i],cell=cells[i],label=(head.innerText||'').replace(/\s+/g,' ').trim();
      if(!label)continue;
      // A semantic header row can contain an Add/Edit action column. Ignore
      // that entire column; it does not make the other aligned headers data.
      if(head.querySelector('a,button,input[type=button],input[type=submit],[role=button]'))continue;
      if(!visible(head)||!visible(cell)||label.length>64||head.matches(dynamic)||head.querySelector(dynamic)||
         /^[\d\s.,/+-]+$/.test(label))return null;
      // Buttons, selection checkboxes and links identify actions, not stored
      // values. Their column remains unknown instead of appearing populated.
      const controls=cell.querySelector('button,a,input,[role=button],[role=checkbox],[role=radio]');
      const value=controls?'':(cell.innerText||'').trim();
      columns.push({label,presence:controls?'unknown':value?'present':'empty'});values.push(value);
    }
    if(columns.length<2||columns.length>24||new Set(columns.map(c=>c.label)).size!==columns.length||!columns.some(c=>c.presence==='present'))return null;
    const ordinal=rows.slice(rows.indexOf(header)+1,position+1).filter(r=>visible(r)&&r.cells.length===cells.length&&[...r.cells].every(c=>c.colSpan===1&&c.rowSpan===1)&&!r.querySelector('th,[role=columnheader]')).length;
    const section=clean(table.caption?.innerText||table.getAttribute('aria-label'));
    // Values stay inside this document. Preserve the revision through a
    // framework rerender of the SAME visible row; changed contents or layout
    // identity get a new random revision. DOM identity is checked separately
    // for cues. Neither revision nor row ordinal proves server persistence.
    const records=node.ownerDocument.defaultView.__sageRecordEvidenceV2||=new Map();
    const place=JSON.stringify([[...node.ownerDocument.querySelectorAll('table')].indexOf(table),rows.indexOf(header),ordinal,section]);
    const signature=JSON.stringify([columns,values]);let remembered=records.get(place);
    if(!remembered||remembered.signature!==signature){remembered={signature,revision:node.ownerDocument.defaultView.crypto.randomUUID()};records.set(place,remembered);}
    return {label:'表格第 '+ordinal+' 条记录（'+columns.slice(0,4).map(c=>c.label).join('、')+'）',kind:'control',link:false,naming:'structural',section,widget:'record-row',enabled:true,readOnly:true,recordColumns:columns,recordRevision:remembered.revision};
  }
  const nativeTarget='h1,h2,h3,h4,[role=heading],.panel.window > .panel-header > .panel-title,pre,a,label,button,summary,[aria-expanded][aria-controls],.accordion .accordion-header,[role=button],[role=tab],[role=menuitem],[role=link],[role=combobox],[role=textbox],[role=checkbox],[role=radio],[role=option],[role=treeitem],input,textarea,select';
  const treeCaption=node.matches('.tree-node > .tree-title') && !!node.closest('ul.tree,[role=tree]') &&
    node.parentElement.querySelectorAll(':scope > .tree-title').length===1 &&
    !node.querySelector('input,textarea,select,button,a,[contenteditable]');
  // A picker may present choices as framework data-grid rows. Read only a
  // name/title column proven by its matching header, not the rest of the row.
  // The chooser title and direct cell structure keep ordinary records excluded.
  let pickerRow=false;
  if(node.matches('.datagrid-body tr.datagrid-row > td[field] > .datagrid-cell')){
    const dialog=node.closest('dialog,[role=dialog],.panel.window');
    const heading=dialog?.querySelector(':scope > .panel-header > .panel-title,:scope > h1,:scope > h2');
    const title=(heading?.innerText||'').trim();
    const grid=node.closest('.datagrid-view'),cell=node.parentElement,row=cell.parentElement;
    const headers=grid?[...grid.querySelectorAll('.datagrid-header td[field]')].filter(h=>
      h.getAttribute('field')===cell.getAttribute('field')&&visible(h)):[];
    const header=headers.length===1?(headers[0].innerText||'').trim():'';
    const label=(node.innerText||'').trim();
    pickerRow=!!dialog&&visible(dialog)&&/(?:选择|挑选|\b(?:select|choose|pick)\b)/i.test(title)&&
      /^(?:姓名|名字|名称|项目名称|物品名称|类别名称|name|title|item name|project name|category name)$/i.test(header)&&
      !!label&&label.length<=120&&!/[\r\n@]/.test(label)&&
      !row.querySelector('input,textarea,select,button,a,[contenteditable],[role=button]')&&
      !node.closest('[contenteditable],[aria-live],[role=status],[aria-disabled=true]');
  }
  let choiceCard=false;
  if(!node.matches(nativeTarget) && !treeCaption && !pickerRow) {
    // A short, individually pointer-styled card in a dialog can be located
    // for a manual choice. No site-specific classes, handlers or values are used.
    const view=node.ownerDocument.defaultView,dialog=node.closest('dialog,[role=dialog],.panel.window');
    const excluded='table,[role=grid],[role=table],input,textarea,select,output,label,button,a,[role=button],[role=option],[role=status],[aria-live],[contenteditable],.tree-node,.tree-title';
    if(!node.matches('div,span') || !dialog || !visible(dialog) || node.closest(excluded) ||
       node.querySelector('div,input,textarea,select,button,a,output,label,[contenteditable],[role=button],[role=option],[role=status],[aria-live]') ||
       view.getComputedStyle(node).cursor!=='pointer' || view.getComputedStyle(node.parentElement).cursor==='pointer')
      return null;
    const text=(node.innerText||'').replace(/\s+/g,' ').trim();
    if(!text || text.length>120 || /^[\d\s*•-]{7,}$/.test(text))return null;
    choiceCard=true;
  }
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
  // Some server-rendered forms use an adjacent caption instead of a label.
  // Only accept a short static prefix in a single-control container or the
  // immediately preceding table cell. Never use options, values or help after
  // the control as its name. Keep this reader self-contained for cue checks.
  function adjacentCaption(el) {
    const controls = 'input:not([type=hidden]),textarea,select,button,[contenteditable]:not([contenteditable=false]),[role=combobox],[role=textbox],[role=checkbox],[role=radio]';
    const inline = 'span,b,strong,em,i,abbr,sup';
    function staticText(part) {
      if (part.nodeType === 3) return part.textContent;
      if (part.nodeType !== 1 || !visible(part)) return '';
      if (!part.matches(inline) || part.matches('[role=note],[role=tooltip],[aria-live]') ||
          part.querySelector(controls) || [...part.querySelectorAll('*')].some(child => !child.matches(inline))) return null;
      const pieces = [...part.childNodes].map(staticText);
      return pieces.includes(null) ? null : pieces.join('');
    }
    function shortCaption(text, requireColon = false) {
      text = (text || '').replace(/\s+/g, ' ').trim().replace(/[＊*]\s*$/, '').trim();
      if (!text || /^[\d\s.,()/+-]+$/.test(text) || text.length > 80 || text.split(/\s+/).length > 10 ||
          /[。！？?!;；\n]/.test(text) || (requireColon && !/[:：]$/.test(text))) return '';
      return text.replace(/[:：]\s*$/, '').replace(/[＊*]\s*$/, '').trim();
    }
    const singleControl = container => {
      const candidates = [...container.querySelectorAll(controls)].filter(visible);
      return candidates.length === 1 && candidates[0] === el;
    };
    const cell = el.closest('td,th');
    // Grid labels must be backed by a real column-header structure. Legacy
    // grids may use an isolated first TBODY instead of THEAD; require a
    // separate aligned input body, an author-declared header marker and a
    // column action. Three short data cells alone are never header evidence.
    // Never promote a general table's first data row to a header.
    function columnCaption() {
      const row = cell?.parentElement, table = cell?.closest('table');
      if (!row?.matches('tr') || !table || !singleControl(cell) ||
          cell.colSpan !== 1 || cell.rowSpan !== 1) return '';
      const rows = [...table.rows].filter(part => part.closest('table') === table);
      const header = rows[0], cells = header && [...header.cells];
      if (!header || header === row || !cells.length) return '';
      // Merged cells in these row groups can invalidate DOM column indices.
      // Row spans cannot cross TBODY/THEAD/TFOOT boundaries: an unrelated
      // footer or summary group must not suppress a rectangular input grid.
      const related = rows.filter(part => part.parentElement === header.parentElement || part.parentElement === row.parentElement);
      if (related.some(part => [...part.cells].some(item => item.colSpan !== 1 || item.rowSpan !== 1))) return '';
      function headerCaption(head) {
        const excluded = controls+',a,output,script,style,[contenteditable],[role=note],[role=tooltip],[aria-live],[role=spinbutton],[role=slider],[role=switch],[role=listbox],[role=option]';
        if (!visible(head) || head.matches(excluded) || head.closest('[contenteditable]:not([contenteditable=false])') || head.querySelector(excluded)) return '';
        const role = (head.getAttribute('role') || '').trim().toLowerCase();
        if (role && !['columnheader','presentation','none'].includes(role)) return '';
        // Word/document exports wrap genuine column headings in paragraphs.
        // Permit inert formatting only here, after proving the header relation;
        // keep the ordinary adjacent-caption reader deliberately narrower.
        function headerText(part) {
          if (part.nodeType === 3) return part.textContent;
          if (part.nodeType !== 1 || !visible(part)) return '';
          // Office HTML inserts empty paragraph markers into otherwise static
          // headings. Ignore only a whitespace-only leaf; never treat custom
          // marker contents or interactive/dynamic markup as a field caption.
          if (part.tagName.toLowerCase() === 'o:p') {
            return !part.childElementCount && !part.textContent.trim() &&
              !(part.getAttribute('role') || '').trim() && !part.hasAttribute('tabindex') &&
              ![...part.attributes].some(attribute => /^(?:on|aria-)/i.test(attribute.name)) ? '' : null;
          }
          if (!part.matches(inline+',p,div,br')) return null;
          const role = (part.getAttribute('role') || '').trim().toLowerCase();
          if (role && !['presentation','none'].includes(role)) return null;
          const pieces = [...part.childNodes].map(headerText);
          if (pieces.includes(null)) return null;
          return pieces.join('')+(part.matches('p,div,br')?' ':'');
        }
        const parts = [...head.childNodes].map(headerText);
        return parts.includes(null) ? '' : shortCaption(parts.join(''));
      }
      const index = [...row.cells].indexOf(cell);
      if (cells.length !== row.cells.length || index < 0) return '';
      const semantic = header.parentElement.tagName === 'THEAD' ||
        cells.every(part => part.matches('th,[role=columnheader]'));
      if (!semantic) {
        const headBody = header.parentElement, body = row.parentElement;
        if (!headBody.matches('tbody') || !body.matches('tbody') || headBody === body ||
            headBody.rows.length !== 1 || headBody.nextElementSibling !== body ||
            cells.some(part => part.tagName !== 'TD')) return '';
        const authorTokens = [header.id,header.className,headBody.id,headBody.className].join(' ')
          .replace(/([a-z0-9])([A-Z])/g,'$1 $2').toLowerCase().split(/[^a-z]+/);
        const declaredHeader = authorTokens.some(token => ['head','header','heading','title','column','columns'].includes(token));
        const columnAction = [...cells[0].querySelectorAll('button,input[type=button],[role=button],a[href],a[onclick]')].some(visible);
        if (!declaredHeader || !columnAction) return '';
        // An index/action cell may accompany the grid. Every actual field
        // column must have exactly one native field and one static caption.
        const aligned = [...row.cells].filter(part => part.querySelector('input:not([type=hidden],[type=button],[type=submit],[type=reset],[type=checkbox],[type=radio]),textarea,select'));
        if (aligned.length < 3 || aligned.includes(row.cells[0]) || aligned.some(part => {
          const peers = [...part.querySelectorAll(controls)].filter(visible);
          const position = [...row.cells].indexOf(part), head = cells[position];
          return peers.length !== 1 || !peers[0].matches('input:not([type=hidden],[type=button],[type=submit],[type=reset],[type=checkbox],[type=radio]),textarea,select') ||
            !headerCaption(head);
        })) return '';
      }
      return headerCaption(cells[index]);
    }
    const column = columnCaption();
    if (column) return column;
    const previous = cell?.previousElementSibling;
    const firstTextField = previous?.matches('th') &&
      el.matches('input:not([type=hidden],[type=checkbox],[type=radio],[type=file],[type=button],[type=submit],[type=reset],[type=image]),textarea') &&
      [...cell.querySelectorAll(controls)].filter(visible)[0] === el;
    if (cell && (singleControl(cell) || firstTextField)) {
      // A row header may name the first text field, but never later auxiliaries.
      if (previous?.matches('td,th') && visible(previous) && previous.colSpan === 1 && previous.rowSpan === 1 &&
          !previous.querySelector(controls)) {
        const parts = [...previous.childNodes].map(staticText);
        if (!parts.includes(null)) {
          const label = shortCaption(parts.join(''));
          if (label) return label;
        }
      }
    }
    for (let branch = el, container = el.parentElement, depth = 0;
         container && depth < 3 && container.matches('p,div,span,li,td,th,label');
         branch = container, container = container.parentElement, depth++) {
      if (!singleControl(container)) {
        // A readonly picker has a local wrapper even when the surrounding
        // row also contains a separate project search. Only a static prefix
        // directly before this one-field/one-picker wrapper names it.
        const picker = el.readOnly && branch === el.parentElement && branch.matches('span') &&
          singleControl(branch) && [...branch.querySelectorAll('a,button,[role=button]')].filter(visible).length === 1;
        if (picker) {
          const pieces=[];
          for (const part of container.childNodes) {if(part===branch)break;pieces.push(staticText(part));}
          if (!pieces.includes(null)) {
            const prefix=shortCaption(pieces.join(''),true);if(prefix)return prefix;
          }
        }
        break;
      }
      // A caption can be its own short block immediately before the field.
      // Keep paragraph instructions and separated explanatory blocks unknown.
      let previous = branch.previousSibling;
      while (previous && (previous.nodeType === 8 || (previous.nodeType === 3 && !previous.textContent.trim()))) previous = previous.previousSibling;
      if (previous?.nodeType === 1 && previous.matches('p,div') && visible(previous) &&
          !previous.matches('[role=note],[role=tooltip],[aria-live]') && !previous.querySelector(controls)) {
        const pieces = [...previous.childNodes].map(staticText);
        const text = pieces.includes(null) ? '' : pieces.join('').replace(/\s+/g, ' ').trim();
        if (text.length <= 40 && text.split(/\s+/).length <= 6 && !/[，,。.]/.test(text) &&
            !/^(?:please\b|note\b|tip\b|instructions?\b|说明|提示|请)/i.test(text)) {
          const blockLabel = shortCaption(text, true);
          if (blockLabel) return blockLabel;
        }
      }
      const parts = [];
      for (const part of container.childNodes) {
        if (part === branch) break;
        parts.push(staticText(part));
      }
      if (parts.includes(null)) break;
      const prefix = parts.join('');
      if (prefix.trim()) return shortCaption(prefix, true);
    }
    return '';
  }
  const field = node.matches('input:not([type=button],[type=submit],[type=reset]),textarea,select,[role=combobox],[role=textbox],[role=checkbox],[role=radio]');
  const dialogTitle=node.matches('.panel.window > .panel-header > .panel-title') &&
    visible(node.parentElement.parentElement.querySelector(':scope > .window-body'));
  if(node.matches('.panel.window > .panel-header > .panel-title') && !dialogTitle)return null;
  function tableChoiceCaption(el) {
    if(!el.matches('input[type=radio],input[type=checkbox]') ||
       !el.closest('form,dialog,[role=dialog],.panel.window')) return '';
    const cell=el.closest('td'),row=cell?.parentElement,table=cell?.closest('table');
    if(!row?.matches('tr')||!table) return '';
    const rows=[...table.rows].filter(r=>r.closest('table')===table),header=rows[0];
    if(!header||header===row||header.cells.length!==row.cells.length||
       ![...header.cells].every(c=>c.matches('th,[role=columnheader]'))) return '';
    if([...header.cells,...row.cells].some(c=>c.colSpan!==1||c.rowSpan!==1))return '';
    const fields=[...row.querySelectorAll('input:not([type=hidden]),textarea,select,button,a,[contenteditable],[role=button]')];
    if(fields.length!==1||fields[0]!==el)return '';
    const parts=[];
    for(let i=0;i<header.cells.length;i++){
      const head=header.cells[i],data=row.cells[i];
      if(!visible(head)||!visible(data))continue;
      const heading=(head.innerText||'').trim();
      if(!/^(?:姓名|名字|名称|项目名称|物品名称|类别名称|预算科目|科目|name|title|item name|project name|category name|budget subject|subject)$/i.test(heading))continue;
      if(head.querySelector('input,textarea,select,button,a,[contenteditable],[aria-live]')||
         data.querySelector('input,textarea,select,button,a,[contenteditable],[aria-live],output,[role=status]'))return '';
      const value=(data.innerText||'').trim();
      if(!value||value.length>100||/[\r\n@]/.test(value))return '';
      parts.push(value);
    }
    const value=parts.join(' / ');
    return parts.length>0&&parts.length<=2&&value.length<=150?value:'';
  }
  const nativeButton = node.matches('input[type=button],input[type=submit],input[type=reset]');
  let label = field ? Array.from(node.labels || []).map(caption).find(Boolean) : nativeButton ? clean(node.getAttribute('value')) : caption(node);
  label ||= labelledBy(node);
  let naming = 'visible';
  if (!label) {
    label = clean(node.getAttribute('aria-label') || node.getAttribute('title'));
    naming = 'accessible';
  }
  if (!label && field) {
    label = adjacentCaption(node);
    naming = 'visible';
  }
  // A placeholder remains the field's auxiliary name after typing hides it.
  // Never use the entered value; explicit labels and adjacent captions win.
  if (!label && field) {
    label=tableChoiceCaption(node);
    if(label)naming='visible';
  }
  if (!label && field && node.matches('input,textarea')) {
    label = clean(node.getAttribute('placeholder'));
    naming = 'accessible';
  }
  // A framework close icon often has no text or accessible name. Recognize
  // only the single visible tool in the direct header of a real window body.
  // This supplies a structural description, never a site-written label or
  // permission to activate it. Other icons/classes do not imply an action.
  let dialogExit = false;
  if (!label && node.matches('a.panel-tool-close,button.panel-tool-close')) {
    const tools = node.parentElement, header = tools?.parentElement, panel = header?.parentElement;
    const siblings = tools && [...tools.querySelectorAll(':scope > .panel-tool-close')].filter(visible);
    if (tools?.matches('.panel-tool') && header?.matches('.panel-header') &&
        panel?.matches('.panel.window') && visible(panel.querySelector(':scope > .window-body')) &&
        siblings?.length === 1 && siblings[0] === node &&
        ![...node.classList].some(name => name.startsWith('panel-tool-') && name !== 'panel-tool-close')) {
      label = '关闭对话框图标'; naming = 'structural'; dialogExit = true;
    }
  }
  if (!label) return null; // Arbitrary HTML name/id are implementation details.
  const link = node.tagName === 'A' && /^https?:$/.test(node.protocol) && node.hasAttribute('href');
  const kind = field ? 'form-field' : (/^H[1-4]$/.test(node.tagName) || node.matches('[role=heading]') || dialogTitle) ? 'heading' : link ? 'link' : node.tagName === 'PRE' ? 'code' : 'control';
  const groupSelector = 'fieldset,section,form,nav,article,[role=group],[role=region],[role=dialog]';
  const rowHeader = node.closest('td')?.previousElementSibling;
  const rowText = rowHeader?.matches('th') && !rowHeader.querySelector('input,textarea,select,button,a,[contenteditable],[role=button]')
    ? caption(rowHeader).replace(/[:：]\s*$/, '').trim() : '';
  // A short row header scopes repeated picker buttons without reading data cells.
  let section = rowText.length <= 80 && rowText.split(/\s+/).length <= 10 ? rowText : '';
  if (!section && node.matches('a,button,[role=button]') && node.parentElement?.matches('span')) {
    const wrapper=node.parentElement;
    const fields=[...wrapper.querySelectorAll('input:not([type=hidden]),textarea,select')].filter(visible);
    const pickers=[...wrapper.querySelectorAll('a,button,[role=button]')].filter(visible);
    if(fields.length===1 && fields[0].readOnly && pickers.length===1 && pickers[0]===node)
      section=adjacentCaption(fields[0]);
  }
  for (let group = node.closest(groupSelector); group && !section; group = group.parentElement?.closest(groupSelector)) {
    const heading = group.querySelector(':scope > legend,:scope > h1,:scope > h2,:scope > h3,:scope > h4,:scope > header > :is(h1,h2,h3,h4)');
    section = labelledBy(group) || caption(heading);
  }
  if (section === label) section = '';
  const widget = pickerRow?'picker-row':treeCaption?'treeitem':choiceCard?'choice-card':dialogExit ? 'dialog-close' : clean(node.getAttribute('role') || (field && node.type) || node.tagName.toLowerCase()).slice(0,60);
  return {label,kind,link,naming,section,widget,enabled:!node.matches(':disabled,[aria-disabled=true]'),readOnly:!!node.readOnly||node.getAttribute('aria-readonly')==='true'};
}
