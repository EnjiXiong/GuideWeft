// A guide can identify the intended operation. Only this page can name its controls.
export const FORM_GUIDANCE_PROMPT = `For this guide-backed task, resolve each on-page instruction against the current page's p evidence. Interpret the guide in the user's language, including translated labels, renamed or moved features and changed menu hierarchies. Match the operation, role, visible section, surrounding purpose and task goal, not just a similar word. A field in another person's or another transaction's section is a different target. Guide locations, screenshots, old labels, HTML identifiers and prior pages cannot name a current control. Keep documentary requirements and supplied facts as such. A visible option does not establish financial eligibility.
After navigation or a completion report, reason forward from the original goal and the CURRENT controls. A page can replace a menu with a form without changing its URL or using the old guide's page title. Use its field groups and roles to identify the next requirement. Do not send the user back to the old menu or require the old label to reappear. When groups distinguish two identically named fields and one matches the requested object's role, choose that field and state its group. An unverified completion report does not erase the fresh page evidence. Ask about missing user facts or business rules, not a translation that the current form already supports.
For a page step, cite the exact targetId in nextStep.sourceIds and add nextStep.uiAction: "open", "fill", "select", "upload", "read", or "locate". Use a single enabled p target whose ui metadata supports that action. Use the exact page label in its original language; the explanation is Chinese. An accessible name may be spoken by a screen reader without appearing on screen. For a file input use upload as nextStep.uiAction and name the required material in nextStep.materials. This guides the user to select their own file. For a known field value or supplied filename you may add nextStep.valueText. For select, valueText must be an exact current option with a basis in the stated task or guide. If the option is a translation or renamed equivalent of an explicitly stated operation, add nextStep.valueBasis: {"relation":"equivalent_label","sourceId":"a cited d evidence ID or task","quote":"the exact short source phrase"}. Use sourceId task only for a phrase in the supplied goal or user facts. Cite the corresponding d source in nextStep.sourceIds. This is a semantic mapping of the same named operation, not a new fact or financial eligibility decision. Do not use it to choose a different project, person, account, amount or unestablished policy. Explain a real ambiguity or missing rule instead. Otherwise omit valueText. Do not add undocumented positional instructions or send the user to search for a guide-only term. If only a verified parent menu is visible, guide the user to open that parent and observe its contents before naming a child.
Continue the original goal across all remaining steps using fresh page evidence and taskProgress. A completed step is context for choosing the next requirement, not a replacement goal. Native ui.fieldState describes whether the field is empty or invalid and whether a file is selected, without exposing values. If taskProgress.completionReport.observation is empty or invalid, keep its reported step as the next requirement and explain what remains. When it is present, use the original goal, guide and completed history to move to the next relevant unfilled field, material or review action. An unknown observation leaves completion attributed only to the user. Nonempty does not prove semantic correctness. fileSelected does not establish upload success; when files have been selected, check visible upload status or a required upload action before asking the user to review. Avoid re-requesting a value or material already provided in the goal.
Before choosing a route, compare the actual menu branches. A collapsed header (ui.expanded:false) can contain ui.menuItems: navigation labels discovered by inspecting that header's own already-loaded panel without opening it. Use them to check which branch leads to the operation implied by the guide and goal, even when both labels or positions differ. Those children are clues, not currently clickable targets or proof of eligibility. Cite the visible header as the target. When ui.menuItems is nonempty, include nextStep.menuMatch with the exact child label supporting the business operation. If only the parent label is supported, use null. If two branches are plausible and nothing distinguishes them, report the gap. After expansion, use newly visible evidence for the next instruction. Never propose opening an already-selected tab or an already-expanded branch as progress. If the task only asks where to look, use uiAction:"locate".
For preparing materials off-page use uiAction:"prepare", targetId:null, and supported materials. If a control cannot be matched or several interpretations remain, use nextStep:null, status:"insufficient_evidence", and uiGap:"unseen" or "ambiguous". Optionally include guideTerm, a short verbatim term from the supplied guide. Never infer that a feature has been removed from a partial observation. For a question about a rule or an explanation answer it in summary; do not manufacture a page action.`;

const directions = /点击|点开|点选|寻找|查找|去找|打开|进入|定位到|选择|填写|填入|勾选|上传|左上|右上|左下|右下|左侧|右侧|\b(?:click|open|find|select|choose|fill|upload|look for|upper left|upper right)\b/i;

export function formGap(guidance, reason, term = '') {
  const name = term ? '指南中的「' + term + '」' : '指南这一步';
  const summary = reason === 'ambiguous'
    ? '当前页面有多个可能对应' + name + '的控件。请说明要办理的对象或所在分组，我再帮你定位。'
    : reason === 'changed'
    ? '刚才的页面控件已经变化。请点「重新指引」，我会按现在显示的页面继续。'
    : '当前读到的页面还无法确认' + name + '对应哪个控件。打开相关页面或展开菜单后，点「重新指引」再核对。';
  return {...guidance,status:'insufficient_evidence',summary,nextStep:null,clarification:null,uiGap:reason};
}

// The model interprets equivalence; this check verifies the live option and its
// quoted source, not the semantic truth of the mapping. It never authorizes a write.
function equivalentChoice(basis, {value, options, sources, guide, knownText}) {
  if (!basis || basis.relation !== 'equivalent_label' || !value || value.length > 120 ||
      !options.includes(value) || typeof basis.quote !== 'string' ||
      !basis.quote.trim() || basis.quote.length > 120 || typeof basis.sourceId !== 'string') return null;
  const quote = basis.quote.trim();
  const texts = basis.sourceId === 'task' ? knownText
    : sources.includes(basis.sourceId) ? guide.filter(e=>e.id===basis.sourceId).map(e=>e.text) : [];
  if (!texts.some(text=>text.includes(quote))) return null;
  return {relation:'equivalent_label',sourceId:basis.sourceId,quote,option:value};
}

export function groundFormStep(guidance, raw, {selection, guide, knownText, taskTurn}) {
  const step = guidance.nextStep;
  const term = typeof raw.guideTerm === 'string' && raw.guideTerm.length <= 60 && guide.some(e=>e.text.includes(raw.guideTerm)) ? raw.guideTerm : '';
  if (['unseen','ambiguous'].includes(raw.uiGap)) return formGap(guidance,raw.uiGap,term);
  if (!step || guidance.status === 'clarification_needed') {
    // Do not let an actionable opening instruction bypass target checks via summary.
    if (!step && !raw.clarification && directions.test(guidance.summary)) return formGap(guidance,'unseen',term);
    return guidance;
  }
  if (guidance.status === 'insufficient_evidence' && step.targetId) {
    return directions.test(guidance.summary) ? formGap(guidance,'unseen',term) : {...guidance,nextStep:null};
  }
  let action = raw.nextStep?.uiAction;
  if (action === 'prepare' && !step.targetId && step.materials.length) {
    const instruction = '先备好' + step.materials.map(m=>'「' + m.label + '」').join('、') + '。';
    return {...guidance,summary:instruction,nextStep:{...step,instruction}};
  }
  const target = selection.page.evidence.find(e=>e.id === step.targetId);
  if (!target?.ui?.enabled || !step.sourceIds.includes(target.id)) return formGap(guidance,'unseen',term);
  if (target.ui.ambiguous) return formGap(guidance,'ambiguous',term);
  const {section,naming,widget,options,expanded,selected} = target.ui;
  if (action==='open' && (selected || expanded===true)) return formGap(guidance,'unseen',term);
  const items = target.ui.menuItems || [];
  const isBranch = expanded===false && ['open','locate'].includes(action);
  // One listed destination can be reported verbatim without a formatting round trip.
  const statedMatch = raw.nextStep?.menuMatch;
  // A visible destination may redundantly name itself as its menu clue.
  // Its own current target evidence is sufficient once the branch is open.
  const menuMatch = !isBranch && statedMatch === target.label ? null
    : statedMatch ?? (isBranch && items.length===1 ? items[0] : null);
  if (menuMatch && (expanded!==false || !target.ui.menuItems?.includes(menuMatch))) return formGap(guidance,'unseen',term);
  const field = target.kind === 'form-field';
  const choices = ['select-one','select-multiple','checkbox','radio','combobox'].includes(widget);
  if (widget === 'file' && ['fill','select'].includes(action)) action = 'upload';
  const actions = {
    open:['link','control'].includes(target.kind) && '点击',
    fill:field && !target.ui.readOnly && !choices && !['file','password'].includes(widget) && '填写',
    select:field && !target.ui.readOnly && choices && '选择',
    upload:field && !target.ui.readOnly && widget==='file' && '选择文件',
    read:'查看',locate:'找到',
  };
  let verb = Object.hasOwn(actions,action || 'locate') ? actions[action || 'locate'] : null;
  const locateOnly = knownText.some(t=>/(?:只|先)(?:需|要|帮我|请)?定位|只(?:需|要)?指出|(?:不要|请勿)点击(?:网页|页面|控件)|\bonly (?:locate|point out)\b|\bdo not click\b/i.test(t));
  if (typeof verb==='string' && locateOnly) verb='找到';
  if (typeof verb !== 'string') return formGap(guidance,'unseen',term);
  const where = section ? '在「' + section + '」中，' : '';
  const name = '「' + target.label + '」';
  if (verb==='点击' && /submit|提交|送审/i.test(target.label) &&
      [...knownText,...guide.map(e=>e.text)].some(t=>/(?:不要|请勿|禁止|不得|勿|do not|never|stop before|without)[^。！\n]{0,30}(?:submit|提交|送审)|(?:submit|提交|送审)[^。！\n]{0,16}(?:不要点|勿点|禁止)/i.test(t))) {
    return {...guidance,summary:'请在'+name+'前停下，核对已填内容和材料。',nextStep:null};
  }
  const value = typeof raw.nextStep.valueText === 'string' ? raw.nextStep.valueText.trim() : '';
  const known = value && value.length <= 120 && [...knownText,...guide.filter(e=>step.sourceIds.includes(e.id)).map(e=>e.text)].some(t=>t.includes(value));
  const choiceMapping = action === 'select' && verb === '选择' && !known
    ? equivalentChoice(raw.nextStep.valueBasis,{value,options,sources:step.sourceIds,guide,knownText}) : null;
  let instruction;
  if (expanded===false && naming==='visible' && ['open','locate'].includes(action)) {
    instruction = where + (locateOnly || action==='locate'?'要展开的栏目是':'展开栏目') + name + '。';
    if (menuMatch) instruction += '栏目内列有「' + menuMatch + '」。';
  } else if (action === 'upload' && !locateOnly) {
    const suppliedText = [...knownText,...guide.filter(e=>step.sourceIds.includes(e.id)).map(e=>e.text)];
    const labels = step.materials.map(m=>m.label).filter(label=>
      !/\.[a-z0-9]{1,8}(?:$|\s|[」”])/i.test(label) || suppliedText.some(text=>text.includes(label)));
    const material = known ? value : labels.join('、');
    const fieldName = naming === 'accessible' ? '框中的文件控件（辅助名称为' + name + '）' : name;
    instruction = where + '在' + fieldName + '中选择' + (material ? '「' + material + '」' : '本步骤要求的文件') + '。选择后核对页面的上传状态。';
  } else if (naming === 'accessible') {
    const control = '框中的' + (field?'字段':'控件') + '（辅助名称为' + name + '）';
    instruction = where + (verb==='选择' && options.length
      ? ((known || choiceMapping) && options.includes(value) ? '在' + control + '中选择「' + value + '」。' : '打开' + control + '，查看当前可选项。')
      : verb==='填写' && known ? '在' + control + '中填写「' + value + '」。'
      : '用「定位」找到' + control + '，然后' + verb + '该项。');
  } else if (verb === '填写' && known) {
    instruction = where + '在' + name + '中填写「' + value + '」。';
  } else if (verb === '选择' && options.length) {
    instruction = where + ((known || choiceMapping) && options.includes(value) ? '在' + name + '中选择「' + value + '」。' : '打开' + name + '，查看当前可选项。');
  } else {
    instruction = where + verb + name + '。';
  }
  // Preserve a separate explanatory answer when it adds no competing directions.
  const keepAnswer=taskTurn==='follow_up' && !directions.test(guidance.summary);
  return {...guidance,summary:keepAnswer?guidance.summary:instruction,nextStep:{...step,instruction,...(choiceMapping?{choiceMapping}:{}),
    pageControl:{label:target.label,section,widget,naming,...(expanded!==undefined?{expanded}:{}),...(selected!==undefined?{selected}:{}),...(menuMatch?{menuMatch}:{})}}};
}
