// A guide can identify the intended operation. Only this page can name its controls.
export const FORM_GUIDANCE_PROMPT = `For this guide-backed task, resolve each on-page instruction against the current page's p evidence. Interpret the guide in the user's language, including translated labels, renamed or moved features and changed menu hierarchies. Match the operation, role, visible section, surrounding purpose and task goal, not just a similar word. A field in another person's or another transaction's section is a different target. Guide locations, screenshots, old labels, HTML identifiers and prior pages cannot name a current control. Keep documentary requirements and supplied facts as such. A visible option does not establish financial eligibility.
After navigation or a completion report, reason forward from the original goal and the CURRENT controls. A page can replace a menu with a form without changing its URL or using the old guide's page title. Use its field groups and roles to identify the next requirement. Do not send the user back to the old menu or require the old label to reappear. When groups distinguish two identically named fields and one matches the requested object's role, choose that field and state its group. An unverified completion report does not erase the fresh page evidence. Ask about missing user facts or business rules, not a translation that the current form already supports.
For a page step, cite the exact targetId in nextStep.sourceIds and add nextStep.uiAction: "open", "fill", "select", "upload", "read", or "locate". Use a single enabled p target whose ui metadata supports that action. Use the exact page label in its original language; the explanation is Chinese. An accessible name may be spoken by a screen reader without appearing on screen. For a file input use upload as nextStep.uiAction and name the required material in nextStep.materials. This guides the user to select their own file. For a known field value or supplied filename you may add nextStep.valueText. For select, valueText must be an exact current option with a basis in the stated task or guide. If the option is a translation or renamed equivalent of an explicitly stated operation, add nextStep.valueBasis: {"relation":"equivalent_label","sourceId":"a cited d evidence ID or task","quote":"the exact short source phrase"}. Use sourceId task only for a phrase in the supplied goal or user facts. Cite the corresponding d source in nextStep.sourceIds. This is a semantic mapping of the same named operation, not a new fact or financial eligibility decision. Do not use it to choose a different project, person, account, amount or unestablished policy. Explain a real ambiguity or missing rule instead. Otherwise omit valueText. Do not add undocumented positional instructions or send the user to search for a guide-only term. If only a verified parent menu is visible, guide the user to open that parent and observe its contents before naming a child.
Continue the original goal across all remaining steps using fresh page evidence and taskProgress. A completed step is context for choosing the next requirement, not a replacement goal. Native ui.fieldState describes whether the field is empty or invalid and whether a file is selected, without exposing values. If taskProgress.completionReport.observation is empty or invalid, keep its reported step as the next requirement and explain what remains. When it is present, use the original goal, guide and completed history to move to the next relevant unfilled field, material or review action. An unknown observation leaves completion attributed only to the user. Nonempty does not prove semantic correctness. fileSelected does not establish upload success; when files have been selected, check visible upload status or a required upload action before asking the user to review. Avoid re-requesting a value or material already provided in the goal.
For a checkbox selection, set nextStep.checked to true for selecting it or false for clearing it, according to the stated goal or applicable guide. Compare this intended state with ui.fieldState.checked. The caption of a checkbox does not by itself require selecting it.\nInspect all current field states before choosing a step, including fields the user completed ahead of your instructions. For checked=true, invalid=false checkbox/radio fields, do not ask the user to select them again. Preserve them and choose the next unmet requirement unless the user explicitly requests a change. For nonempty text/select fields, retain the existing entry and request a comparison with the supplied value only when relevant; do not require re-entry. Read/locate requests about an existing entry remain valid. A selected file needs its visible upload result checked and does not imply a completed upload.\nBefore choosing a route, compare the actual menu branches. A collapsed header (ui.expanded:false) can contain ui.menuItems: navigation labels discovered by inspecting that header's own already-loaded panel without opening it. Use them to check which branch leads to the operation implied by the guide and goal, even when both labels or positions differ. Those children are clues, not currently clickable targets or proof of eligibility. Cite the visible header as the target. When ui.menuItems is nonempty, include nextStep.menuMatch with the exact child label supporting the business operation. If only the parent label is supported, use null. If two branches are plausible and nothing distinguishes them, report the gap. After expansion, use newly visible evidence for the next instruction. Never propose opening an already-selected tab or an already-expanded branch as progress. If the task only asks where to look, use uiAction:"locate".
The page coverage describes visible declared fields only, never the whole business process. Missing coverage, unnamed fields, truncation, unsupported fields or frames, and unsupportedGroups (custom data sections whose contents cannot yet be checked) leave completion unknown. Use a specific observed field or section control to continue checking, or ask the single missing fact needed for that step. Never conclude the entire form, information or materials are complete merely because the guide ended, observed fields are nonempty, a choice is selected, or a file was selected. Even complete visible coverage cannot prove entered values are correct or hidden business sections are finished.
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

function replan(guidance, reason, targets, summary) {
  return {...guidance,status:'insufficient_evidence',summary,nextStep:null,clarification:null,
    replan:{reason,targetIds:targets.map(target=>target.id)}};
}

// A complete observation of visible native fields still cannot certify task
// completion, value correctness, hidden steps or uploads. Prevent such claims
// from being presented as an observed result.
function claimsFormCompletion(text, explanationOnly = false) {
  if (explanationOnly) {
    // A cited example is not a claim about this form. Remove only its quoted
    // contents; an actual assertion before or after it is still checked.
    text=text.replace(/[“「"][^”」"\n]*[”」"]/g,(quote,offset,whole)=>{
      const before=whole.slice(Math.max(0,offset-40),offset),after=whole.slice(offset+quote.length,offset+quote.length+24);
      const reported=/(?:示例(?:写着|中|为)?|例句(?:写着|中|为)?|(?:你|用户)(?:说|提到|报告)(?:了|的是)?|你的想法是)[：:\s]*$/.test(before);
      const explained=/^(?:只是|仅是|仅为|是)?(?:示例|例子|例句|措辞|说法|字样|术语|引用)|^(?:是指|表示|的意思是)/.test(after);
      const endorsed=/^\s*(?:这个说法|该说法)?(?:是|为)?(?:正确|对的|属实|准确|事实|已被证实)/.test(after);
      return !endorsed&&(reported||explained)?'':quote;
    });
  }
  // Negation belongs to its clause. An unfinished item must not hide a later
  // positive assertion such as 'but you can submit'.
  const clauses = text.split(/[。！!\n，,；;]|但是|然而|不过|但|\b(?:but|however)\b/i);
  return clauses.some(sentence => {
    if (explanationOnly && /^\s*(?:如果|假如|假设|若)/.test(sentence)) return false;
    if (/(?:尚未|还未|无法|不能|是否|能否|尚不|并未|没有|并非|不是|不一定|未必)(?:.{0,14})(?:完成|填完|齐全|就绪|提交)/i.test(sentence) ||
        /\b(?:not|never|cannot|can't|isn't|aren't|hasn't|haven't)\b.{0,60}\b(?:complete|completed|filled|ready|submit|submission)\b/i.test(sentence)) return false;
    if (/^\s*(?:done|finished|complete|completed|已完成|完成了|填好了|填完了)\s*[.!！]?\s*$/i.test(sentence)) return true;
    if (/(?:^|[，,；;])\s*(?:所需)?(?:信息|内容|材料|必填项)(?:已经|已|都|均|全部)*(?:准备)?(?:齐全|就绪|填写完成|填写完毕|填好|填完|完成)/.test(sentence)) return true;
    return /(?:全部|所有|整个|整张)[^。！？\n]{0,16}(?:填写完成|填写完毕|已填|填完|填好|完成|齐全|准备好|就绪)|(?:表单|表格|申请|草稿)[^。！？\n]{0,8}(?:已|均|都)[^。！？\n]{0,6}(?:完成|填完|填好|齐全|就绪)|(?:已经|已)(?:经|全部|都)?(?:填完|填好|填写完毕)(?=[，,。！？!\s]|$)|(?:可以|能够|可直接|可立即)(?:直接|立即|现在)?(?:提交|送审)|\b(?:all|everything|entire form|whole form)\b.{0,45}\b(?:complete|completed|filled|ready)\b|\b(?:form|application|draft)\s+(?:is|has been)\s+(?:fully\s+)?(?:complete|completed|ready)\b|\b(?:ready for submission|you can (?:now )?submit)\b/i.test(sentence);
  });
}

export function guardFormCompletion(guidance, {selection,explanationOnly=false}) {
  if (!claimsFormCompletion(guidance.summary+' '+(guidance.nextStep?.instruction||''),explanationOnly)) return guidance;
  if (guidance.clarification) return {...guidance,summary:guidance.clarification.question,nextStep:null};
  const fields=(selection.page.evidence||[]).filter(entry=>entry.kind==='form-field' && entry.ui?.enabled && !entry.ui.readOnly);
  const actionTarget=fields.find(entry=>entry.id===guidance.nextStep?.targetId);
  if (actionTarget && !claimsFormCompletion(guidance.nextStep.instruction)) {
    return {...guidance,summary:guidance.nextStep.instruction};
  }
  const remaining=fields.filter(entry=>entry.ui.fieldState?.invalid ||
    entry.ui.fieldState?.required && entry.ui.fieldState?.empty);
  if (remaining.length) {
    const labels=remaining.slice(0,3).map(entry=>'「'+(entry.ui.section?entry.ui.section+' · ':'')+entry.label+'」');
    return replan(guidance,'unfinished_fields',remaining,labels.join('、')+'仍需填写或修正。');
  }
  const coverage=selection.page.coverage;
  if (!coverage?.complete || coverage.observedRequiredEmpty || coverage.observedInvalid || coverage.unsupportedGroups) {
    const gaps=[];
    if (coverage?.observedRequiredEmpty) gaps.push('仍有'+coverage.observedRequiredEmpty+'个必填项为空');
    if (coverage?.observedInvalid) gaps.push('仍有'+coverage.observedInvalid+'个字段未通过页面检查');
    if (coverage?.unnamedFields) gaps.push('有'+coverage.unnamedFields+'个可见字段尚未识别名称');
    if (coverage?.truncated) gaps.push('还有字段未纳入本次观察');
    if (coverage?.unsupportedGroups) gaps.push('还有'+coverage.unsupportedGroups+'个资料区的内容尚未核对');
    if (coverage?.unsupportedFields || coverage?.unsupportedFrames) gaps.push('还有尚未读取的控件或内嵌页面');
    const summary=(gaps.length?gaps.join('，'):'当前观察范围尚不完整')+'，需要继续核对。';
    return replan(guidance,'incomplete_observation',[],summary);
  }
  return {...guidance,summary:'请核对当前字段内容和所需材料是否符合办理要求。',nextStep:null,clarification:null};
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
  const fieldState=target.ui.fieldState;
  const locateOnly = knownText.some(t=>/(?:只|先)(?:需|要|帮我|请)?定位|只(?:需|要)?指出|(?:不要|请勿)点击(?:网页|页面|控件)|\bonly (?:locate|point out)\b|\bdo not click\b/i.test(t));
  const explicitClear=/取消勾选|取消选择|取消选中|不要勾选|去掉勾选|\buncheck\b|\bdeselect\b/i;
  const negativeChoice=/^(?:false|no|off|否|不勾选|取消勾选)$/i.test(raw.nextStep?.valueText||'');
  // A change to another field (or the model's own wording) is not a request
  // to revisit this checked choice. Bind the user's change to this exact label.
  const targetName=target.label.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const named='[「“"]?'+targetName+'[」”"]?';
  const beforeName=new RegExp('(?:更改|修改|改成|改为|换成|\\bchange\\b)\\s*'+named,'i');
  const afterName=new RegExp(named+'(?:的)?(?:(?:勾选|选中|选择)?状态)?\\s*(?:需要|要|请)?\\s*(?:更改|修改|改成|改为|换成|\\bchange\\b)','i');
  const requestedChange=knownText.some(text=>text.split(/[，,。；;！？\n]/).some(clause=>
    !/(?:不要|请勿|禁止|不得|无需|不需|别|\b(?:do not|don't|never)\b)/i.test(clause) &&
    (beforeName.test(clause)||afterName.test(clause))));
  const requestedChecked=widget==='checkbox' && action==='select' && !locateOnly
    ? typeof raw.nextStep?.checked==='boolean' ? raw.nextStep.checked
      : negativeChoice || explicitClear.test(raw.nextStep?.instruction||'') ? false : true
    : undefined;
  const matchesChoice=widget==='checkbox' ? fieldState?.checked===requestedChecked : widget==='radio' && fieldState?.checked===true;
  // Explicit requested state is authoritative. Older responses with no state
  // retain the user's opportunity to inspect or change an existing choice.
  if (action==='select' && !locateOnly && matchesChoice && !fieldState?.invalid &&
      (typeof raw.nextStep?.checked==='boolean' || !requestedChange)) {
    return replan(guidance,'already_satisfied',[target],'「'+target.label+'」已经'+(requestedChecked===false?'取消勾选':'勾选')+'，继续核对剩余项目。');
  }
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
  if (action==='select' && widget==='checkbox' && requestedChecked===false) verb='取消勾选';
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
  } else if (['填写','选择'].includes(verb) && fieldState?.empty===false && !fieldState.invalid &&
      !['checkbox','radio'].includes(widget)) {
    const expected=(known || choiceMapping) && (!options.length || options.includes(value)) ? '是否为「'+value+'」' : '是否符合本次任务';
    instruction=where+name+'已有内容，请核对'+expected+'。相符时保留，需要时再修改。';
  } else if (action === 'upload' && !locateOnly) {
    const suppliedText = [...knownText,...guide.filter(e=>step.sourceIds.includes(e.id)).map(e=>e.text)];
    const labels = step.materials.map(m=>m.label).filter(label=>
      !/\.[a-z0-9]{1,8}(?:$|\s|[」”])/i.test(label) || suppliedText.some(text=>text.includes(label)));
    const material = known ? value : labels.join('、');
    const fieldName = naming === 'accessible' ? '框中的文件控件（辅助名称为' + name + '）' : name;
    instruction = fieldState?.fileSelected
      ? where+fieldName+'已有文件选择记录，请核对'+(material?'是否为「'+material+'」以及':'')+'页面的上传状态，需要时再更换。'
      : where + '在' + fieldName + '中选择' + (material ? '「' + material + '」' : '本步骤要求的文件') + '。选择后核对页面的上传状态。';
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
  return {...guidance,summary:keepAnswer?guidance.summary:instruction,nextStep:{...step,instruction,...(requestedChecked!==undefined?{checked:requestedChecked}:{}),...(choiceMapping?{choiceMapping}:{}),
    pageControl:{label:target.label,section,widget,naming,...(requestedChecked!==undefined?{desiredChecked:requestedChecked}:{}),...(expanded!==undefined?{expanded}:{}),...(selected!==undefined?{selected}:{}),...(menuMatch?{menuMatch}:{})}}};
}
