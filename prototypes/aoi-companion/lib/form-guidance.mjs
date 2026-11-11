import {needsRuleConfirmation,reportedRuleConfirmation} from './rule-handoff.mjs';
import {concreteReview,reviewFragments} from './review-evidence.mjs';
// A guide can identify the intended operation. Only this page can name its controls.
export const FORM_GUIDANCE_PROMPT = `For this guide-backed task, resolve each on-page instruction against the current page's p evidence. Interpret the guide in the user's language, including translated labels, renamed or moved features and changed menu hierarchies. Match the operation, role, visible section, surrounding purpose and task goal, not just a similar word. A field in another person's or another transaction's section is a different target. Enforce explicit dependencies in the guide: if prerequisite A must precede B, establish A before B using current evidence or a concrete user check. A nonempty or readonly person/project picker does not establish that the required person/project is selected. Preserve the existing entry while guiding its comparison with the stated prerequisite; do not silently skip the check or reinterpret an identity field as disposable test data. If a downstream list has no results or a previous action produced no useful transition, revisit its still-unverified prerequisites before repeating the action or requesting an unrelated value. Guide locations, screenshots, old labels, HTML identifiers and prior pages cannot name a current control. Keep documentary requirements and supplied facts as such. A visible option does not establish financial eligibility.
After navigation or a completion report, reason forward from the original goal and the CURRENT controls. A page can replace a menu with a form without changing its URL or using the old guide's page title. Use its field groups and roles to identify the next requirement. Do not send the user back to the old menu or require the old label to reappear. When groups distinguish two identically named fields and one matches the requested object's role, choose that field and state its group. An unverified completion report does not erase the fresh page evidence. Ask about missing user facts or business rules, not a translation that the current form already supports.
For a page step, cite the exact targetId in nextStep.sourceIds and add nextStep.uiAction: "open", "fill", "select", "upload", "read", or "locate". Use a single enabled p target whose ui metadata supports that action. To click a button, link, tree item (ui.widget:"treeitem") picker card (ui.widget:"choice-card") or named picker row (ui.widget:"picker-row"), including a search or picker-confirmation control, use uiAction:"open"; "select" is reserved for form fields with actual choices (select, combobox, checkbox or radio). A button click is not itself evidence that a business requirement is complete. Use the exact page label in its original language; the explanation is Chinese. An accessible name may be spoken by a screen reader without appearing on screen. For a file input use upload as nextStep.uiAction and name the required material in nextStep.materials. This guides the user to select their own file. For a known field value or supplied filename you may add nextStep.valueText. For select, valueText must be an exact current option with a basis in the stated task or guide. For a closed custom combobox with no observed options, first use open to ask the user to expand it and keep the existing choice unchanged; this is only option discovery, not selection. Do not put a guide-only or goal-only option into expectedObservation as though it has been observed. After the user reports expansion, use fresh visible options before selecting. An expanded combobox with no readable options is still an observation gap, not a reason to open it again. If the option is a translation or renamed equivalent of an explicitly stated operation, add nextStep.valueBasis: {"relation":"equivalent_label","sourceId":"a cited d evidence ID or task","quote":"the exact short source phrase"}. Use sourceId task only for a phrase in the supplied goal or user facts. Cite the corresponding d source in nextStep.sourceIds. This is a semantic mapping of the same named operation, not a new fact or financial eligibility decision. Do not use it to choose a different project, person, account, amount or unestablished policy. Explain a real ambiguity or missing rule instead. For an empty text field, never emit a bare instruction to fill its label without stating what to enter. Use an exact complete supplied value whenever one exists, including its original punctuation; do not split a ready-to-use field value into parts. Match the value's semantic type to the field: an identifier/code field needs the identifier, not a surrounding catalogue line containing the code plus a display name. A source span may be extracted for a code, date, amount or name only when that span itself is the requested value; never confuse a fund code with a project code or use a source's full descriptive label as an identifier. If the source does not establish the required identifier, inspect the supported picker or clarify that specific missing fact. For a description/purpose/notes field only, you may instead set nextStep.valueParts to 1-4 short verbatim phrases from the user's supplied facts (not the guide). The renderer joins them as a suggested description for the user to verify; it is not verified truth. Never compose a person, account, project identifier, amount or date this way. If the needed value is unknown, ask the single necessary user fact rather than inventing a value or repeating a bare fill cue. Do not add undocumented positional instructions or send the user to search for a guide-only term. If only a verified parent menu is visible, guide the user to open that parent and observe its contents before naming a child.
Continue the original goal across all remaining steps using fresh page evidence and taskProgress. A completed step is context for choosing the next requirement, not a replacement goal. Native ui.fieldState describes whether the field is empty or invalid and whether a file is selected, without exposing values. taskProgress.completionReport.actionStatus distinguishes the user's action from native value readiness. For read/locate/open, user-confirmed records only that reported reading, locating or navigation action; nativeState and observation still preserve empty, invalid and checked:false. Do not repeat that completed read/locate merely because the field remains empty: guide the remaining fill/select or other requirement without treating the read as a selected declaration. For a choiceDisclosure open, expansion-not-observed means fresh evidence has not confirmed the same control expanded, so no opening completion was recorded. target-not-current means the read/locate target could not be freshly matched; recheck its current identity. For fill/select/upload, native-contradiction still requires the reported input step to be corrected. Native present means the requested value state is observed, not that its semantics are correct; unknown leaves value readiness unverified. Completed steps retain nativeObservation/nativeState snapshots as historical context, never current proof. Nonempty does not prove semantic correctness. fileSelected does not establish upload success; when files have been selected, check visible upload status or a required upload action before asking the user to review. Avoid re-requesting a value or material already provided in the goal. taskProgress.providedFactMatches, when present, quotes current user sources identified by a separate question review; apply them to the appropriate object and field through the same grounding rules, without treating the match as proof of business correctness or completed entry.
A readonly field may be a picker display rather than an unavailable requirement. If an enabled current control in the same observed section opens its picker, guide that control with open to inspect the available choices; do not fill/select the readonly display. Opening a picker to read choices is separate from selecting a financial category or signing. Lack of already-open choices does not make the observed picker entry unavailable.
For a checkbox selection, set nextStep.checked to true for selecting it or false for clearing it, according to the stated goal or applicable guide. Compare this intended state with ui.fieldState.checked. The caption of a checkbox does not by itself require selecting it.\nInspect all current field states before choosing a step, including fields the user completed ahead of your instructions. For checked=true, invalid=false checkbox/radio fields, do not ask the user to select them again. Preserve them and choose the next unmet requirement unless the user explicitly requests a change. For nonempty text/select fields, retain the existing entry and request a comparison with the supplied value only when relevant; do not require re-entry. Read/locate requests about an existing entry remain valid. A selected file needs its visible upload result checked and does not imply a completed upload.\ntaskProgress.navigation, when present, records the immediately preceding entry: source browser-opened means the browser adapter opened that observed entry; user-reported means the user reports the corresponding open/close action. It supplies navigation context, not verified form completion or user-provided financial facts. A new modal can be the requested destination itself, not an obstacle. Match the current actual fields to the original task and guide; do not require the previous modal's field names or the model's predicted destination wording to reappear. An old close target disappearing after closure is expected; reread the underlying page and continue remaining work. Several independently valid next steps are not an ambiguity: choose an applicable unmet requirement using the original guide's order where available. Ask only when missing facts or genuinely competing interpretations change the required action.
A ui.widget:"record-row" is an existing read-only table record. recordColumns supplies actual column captions and only present/empty/unknown states, never values or correctness. Its structural label describes the highlighted row, not printed website wording. Before suggesting Add/Create for data that may already exist, inspect relevant current records: use uiAction:"read" with concrete reviewItems for the relevant columns and a check requirement whose verifies names the existing data requirements. Ask the user to compare with their original materials, retaining completed work; do not ask for private values merely to repeat them. Only an explicit request for an additional record or evidence of a missing/incorrect item justifies creating another. An empty optional column is not automatically missing required work. A record does not prove persistence, approval, uploaded attachments or another section. Multiple candidate rows require resolving the actual intended object, not merging them. After its concrete user check continue independent remaining requirements; do not reopen Add simply because editable fields are absent.
Before choosing a route, compare the actual menu branches. A collapsed header (ui.expanded:false) can contain ui.menuItems: navigation labels discovered by inspecting that header's own already-loaded panel without opening it. Use them to check which branch leads to the operation implied by the guide and goal, even when both labels or positions differ. Those children are clues, not currently clickable targets or proof of eligibility. Cite the visible header as the target. When ui.menuItems is nonempty, include nextStep.menuMatch with the exact child label supporting the business operation. If only the parent label is supported, use null. If two branches are plausible and nothing distinguishes them, report the gap. After expansion, use newly visible evidence for the next instruction. Never propose opening an already-selected tab or an already-expanded branch as progress. If the task only asks where to look, use uiAction:"locate".
The page coverage describes visible declared fields and observed task content only, never the whole business process. Every p entry with observedSurface:"active_dialog" is INSIDE the current active dialog and can be acted on if its own ui allows it. It is not a covered background field. pageCoverage.backgroundFields/backgroundContent count EXCLUDED background items; they never classify any supplied p entry as background. An active dialog may itself be the task form or picker. Do not close it to reach its own supplied fields. When coverage.activeModal is true, guide only the current modal evidence: backgroundFields and backgroundContent describe underlying requirements that remain unobserved, not completed; continue the actionable modal fields without asking the user to find covered background controls, preserve the original goal and its independent branches, and reread the original page after the modal closes. A ui.widget:"dialog-close" target with ui.naming:"structural" identifies a visible framework close icon, not printed wording and not a completed form. When the remaining modal actions are excluded or need unavailable facts, keep those gaps explicit and offer this observed exit to continue independent underlying work. Closing may discard unsaved input: ask whether it can be discarded if the user's task has not already made that clear; do not save or sign to escape the modal. Never infer a missing close button or instruct the user to find an unobserved background control. coverage.truncated or omittedFields/omittedContent means task fields or content were omitted and requires further observation. evidenceTruncated with only omittedShellNavigation means some peripheral links were omitted; it is not by itself a missing task-field check, and never proves the whole business route is complete. Missing coverage, unnamed fields, truncation, unsupported fields or frames, and unsupportedGroups (custom data sections whose contents cannot yet be checked) leave completion unknown. Use a specific observed field or section control to continue checking, or ask the single missing fact needed for that step. Never conclude the entire form, information or materials are complete merely because the guide ended, observed fields are nonempty, a choice is selected, or a file was selected. Even complete visible coverage cannot prove entered values are correct or hidden business sections are finished.
When the actual page and guide disagree, distinguish a resolvable language/layout mapping from a disputed business rule. Do not invent an eligibility rule or treat the guide as authoritative merely because it is written. For a business-rule discrepancy add ruleDiscrepancy:{field: a stable issue name, guideSourceId: an existing d ID, guideQuote: a short exact disputed phrase, pageSourceIds: current p IDs establishing the observed alternatives}. Explain the concrete difference and ask the user to consult the person responsible for that process. Partial coverage supports only 'not observed here', never proof that an option does not exist. Retain the discrepancy while continuing independent work when requested.
When a user explicitly corrects a supplied field value, retain that latest scoped correction rather than reinstating the older goal's value; do not replace the overall goal or unrelated facts. On return from that consultation, preserve the ORIGINAL goal. A user's reported administrative decision is task-specific supplied information, not an independently verified rule or a change to the guide for everyone. Reconcile the CURRENT page even if the user completed several steps, changed pages, or the old cue disappeared. Preserve existing entries, do not replay the old sequence, and locate the next unmet requirement. If the selected/private value is not observable, offer a concrete comparison with the confirmed decision rather than asking for private values again. Native empty/invalid still contradicts a claim of completion. Do not clear the entire task or mark earlier unobserved steps complete.
To resolve a kind:rule_discrepancy gap, cite the user's retained fact ID in resolvedFacts and add confirmation:{authorityQuote: exact words identifying whom the user consulted, decisionQuote: exact words stating the confirmed decision or that the user has applied it}. Both must come from that user fact, not the guide, current-page text, original goal or an unsupported claim by the assistant. A generic done report, a selected field or merely planning to ask someone does not resolve it. If the user only reports completion without a confirmed decision, keep the rule unresolved and ask only for that confirmation while continuing independent work. taskProgress.resolvedBusinessRules records attributed reports; use their retained facts instead of reinstating the outdated requirement, and still verify native progress and obtain a fresh final review. Never extend permission to save/sign/submit from a consultation report.
taskProgress.businessGaps retains necessary missing information across steps. A later missing:[] does not resolve it. Reuse the exact field names in this ledger rather than creating a paraphrased duplicate. Missing facts do not prevent continuing other independent reachable requirements. Do not ask the user to repeat supplied facts or disclose a private account value already entered. If a supplied goal/user fact actually resolves a named gap, add resolvedFacts:[{"field":"exact gap field","factId":"task, message (only when taskProgress.userMessage exists), or an existing userState fact ID","quote":"short exact supplied phrase"}]; this records a user-stated basis, not independent semantic validation. A relevant fact may already have been supplied. Otherwise guide the specific missing field or a review against the user's own original materials. A reviewItems item can set resolvesField to that exact gap name: make the relationship explicit, and only the user's confirmation of this concrete read can resolve it. A generic final read or done statement must not erase an unrelated gap. Policy/eligibility gaps need an applicable cited documentary rule or supplied fact; do not clear them through mere field presence. After resolving a gap, obtain a fresh final review before the limited end.
For a read/review action, prefer nextStep.reviewItems: [{"sourceId":"cited current p evidence ID","fragmentId":"an exact ID in that evidence's reviewFragments","expectedText":"optional exact supplied task fact or cited guide phrase"}]. Select a relevant current fragment ID; the renderer uses its observed text verbatim, so omit quote rather than copying or translating it. A fragment identifies what to compare, not correctness or completed work. Never reuse IDs from another source or an earlier observation. If no suitable fragment exists, the legacy quote form remains available with a short exact label/text substring from that same current evidence; do not repair punctuation, translate or combine sources. Each item states what the user should compare; cite its sourceId in nextStep.sourceIds. Use 1-4 items, especially for custom sections and final review. If expectedText is unknown, omit it and ask the user to compare the quoted item with their original materials. A checkbox labelled reviewed is not proof its contents were compared: include the relevant reviewItems before suggesting that confirmation checkbox. expectedObservation must be self-contained, never refer to absent text as 上述文字/that text.
For user-operated uploads and handwritten signatures, provide the applicable materials and concrete checks without performing those operations. Distinguish mutually exclusive document types from jointly required materials: domestic electronic invoice, overseas receipt, and a paper-invoice scan are alternative routes when the guide conditions them on the available bill. Do not turn every mentioned type into a mandatory checklist. If type is unknown, explain the conditional routes in one concise material label or ask the one relevant type question; retain genuinely common supporting documents separately. Distinguish requested documents, file-selection state, visible upload success, and reviewed document content. A filename, file count or 'uploaded' status does not establish legibility, identity, amount, dates or substantive correctness. If attachment content is not available, say which checks the user must perform against the originals; never claim to have inspected it. A signed/confirmed process needs current visible status or a concrete user confirmation, not an instruction previously issued. Retain these remaining obligations after users complete other fields. At the end, identify a submission entry only from the current page; when the user prohibits actual submission, do not click it or claim submission, and do not end before the in-scope reviews.
When the requested boundary is before submission, continue all other supported preparatory fields and reviews first. Do not truncate other requirements merely because one signature/upload is excluded. At the actual final review, use uiAction:"read", concrete reviewItems and nextStep.stopBeforeSubmit:true. A zero-input summary page may still have independent actions such as adding details: it is not evidence of a finished preparation. Only after taskProgress contains the user-confirmed concrete final read on this same page, and fresh evidence shows no remaining required field or observation gap, return nextStep:null with preparationBoundary:true and explain the limited end: preparation stops here, the user remains responsible for accuracy, nothing has been submitted. Do not repeat the same final read or emit uiGap merely because no further control should be clicked. Do not claim the whole business process or semantic correctness has been verified.
For preparing materials off-page use uiAction:"prepare", targetId:null, and supported materials. Material labels describe the document and its applicability, not an upload destination or an instruction to find a guide-only tab. Group alternative document types into one label marked as alternatives for the actual type, and preserve conditions such as a co-supervisor only when applicable. Current-page controls need their own observed p target. If a control cannot be matched or several interpretations remain, use nextStep:null, status:"insufficient_evidence", and uiGap:"unseen" or "ambiguous". Optionally include guideTerm, a short verbatim term from the supplied guide. Never infer that a feature has been removed from a partial observation. For a question about a rule or an explanation answer it in summary; do not manufacture a page action.`;

const directions = /点击|点开|点选|寻找|查找|去找|打开|进入|定位到|选择|填写|填入|勾选|上传|左上|右上|左下|右下|左侧|右侧|\b(?:click|open|find|select|choose|fill|upload|look for|upper left|upper right)\b/i;


// A prohibition does not direct the user to operate an ungrounded control.
function hasDirections(text) {
  const prohibition=/(?:不要|请勿|禁止|不得|不必|无需|勿|别|\b(?:do not|don't|never)\b)(?:\s|再|再次|重新|重复|自行|自动|替我|直接|马上|立即|先|去|在[^。！!，,；;]{0,16})*$/i;
  return text.replace(/[「“"][^」”"\n]*[」”"]/g,(quote,offset,whole)=>{
    const before=whole.slice(0,offset),after=whole.slice(offset+quote.length);
    const controlName=/(?:点击|点开|点选|打开|选择|找到|填写|填入|勾选|\b(?:click|open|select|choose|fill)\b)\s*$/i.test(before)||/^(?:按钮|控件|栏目|链接|标签|字段|菜单|选项|输入框)[，,\s]*(?:请)?(?:不要|请勿|不得|无需)?(?:再|再次)?(?:点击|点开|打开|选择|填写)/.test(after);
    return controlName?'控件':quote;
  }).split(/[。！!\n，,；;]|而是|而要|但是|然而|不过|但|并且|然后|同时|而且|接着|并|\b(?:but|however|and|then|instead)\b/i).some(clause=>{
    let previousEnd=0;
    for(const match of clause.matchAll(new RegExp(directions.source,'gi'))){
      const prefix=clause.slice(previousEnd,match.index);previousEnd=match.index+match[0].length;
      // Negating one action never negates a later action, regardless of whether
      // it is joined by a comma, 而是, or no explicit conjunction at all.
      if(!prohibition.test(prefix))return true;
    }
    return false;
  });
}

function noSubmitRequested(texts) {
  return texts.some(t=>/(?:不要|请勿|禁止|不得|勿|do not|never|stop before|without)[^。！\n]{0,30}(?:submit|提交|送审)|(?:submit|提交|送审)[^。！\n]{0,16}(?:不要点|勿点|禁止)|(?:停在|停留在)[^。！\n]{0,20}(?:submit|提交|送审)[^。！\n]{0,4}(?:前|之前)|(?:^|[，,。；;\s])(?:请)?(?:先|暂时|暂)?不(?:再|要)?(?:提交|送审|submit)|(?:暂时|暂)不(?:提交|送审|submit)/i.test(t));
}
function suggestedDescription(parts,target,knownText) {
  const label=target.label;
  if (!['text','textarea'].includes(target.ui.widget) ||
      !/描述|用途|事由|说明|备注|description|purpose|remarks?|notes?/i.test(label) ||
      /账号|帐号|账户|收款|姓名|人名|日期|时间|金额|数额|单价|项目|account|payee|name|date|time|amount|price|project/i.test(label) ||
      !Array.isArray(parts) || parts.length<1 || parts.length>4 ||
      parts.some(p=>typeof p!=='string'||!p.trim()||p.length>80||!knownText.some(t=>t.includes(p.trim())))) return null;
  const quotes=parts.map(p=>p.trim());
  // If the quoted pieces already form a contiguous supplied phrase, preserve
  // its exact punctuation instead of turning a literal value into a paraphrase.
  const pattern=quotes.map(quote=>quote.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('[\\s，,；;、]{0,8}');
  const sourceSpan=knownText.map(text=>text.match(new RegExp(pattern))?.[0]).find(Boolean);
  const value=sourceSpan || quotes.join('；');
  return value.length<=120 ? {value,quotes,verbatim:!!sourceSpan} : null;
}
function reviewDetails(items,{selection,sources,knownText,guide,taskProgress,guidance}) {
  const fail=issue=>({items:[],issue});
  if (!Array.isArray(items) || !items.length) return fail('missing_review_items');
  if(items.length>4)return fail('too_many_review_items');
  const texts=[...knownText,...guide.filter(e=>sources.includes(e.id)).map(e=>e.text)];
  const valid=[];
  for(const item of items){
    const entry=selection.page.evidence.find(e=>e.id===item?.sourceId);
    if(!entry || !sources.includes(entry.id))return fail('uncited_review_source');
    let quote=item.quote;
    if(item.fragmentId!==undefined){
      const fragment=reviewFragments(entry,selection,taskProgress?.pageKey).find(part=>part.id===item.fragmentId);
      if(!fragment)return fail('unknown_review_fragment');
      if(quote!==undefined&&quote!==fragment.text)return fail('conflicting_review_quote');
      quote=fragment.text;
    }
    if(typeof quote!=='string' || !quote.trim() || quote.length>100 ||
      ![entry.label,entry.text].some(t=>t?.includes(quote.trim()))) return fail('review_quote_not_observed');
    const expected=item.expectedText;
    if(expected!==undefined && (typeof expected!=='string'||!expected.trim()||expected.length>120||!texts.some(t=>t.includes(expected.trim())))) return fail('review_expected_not_supplied');
    const resolvesField=item.resolvesField;
    if(resolvesField!==undefined){
      if(typeof resolvesField!=='string'||!pendingBusinessGaps(taskProgress,guidance).some(g=>g.field===resolvesField))return fail('unknown_business_gap');
      if(pendingBusinessGaps(taskProgress,guidance).find(g=>g.field===resolvesField)?.kind==='rule_discrepancy')return fail('rule_consultation_required');
      if(isRuleGap(resolvesField) && (expected===undefined || !guide.some(e=>sources.includes(e.id)&&e.text.includes(expected.trim()))))return fail('rule_review_without_source');
    }
    valid.push({sourceId:entry.id,quote:quote.trim(),...(item.fragmentId!==undefined?{fragmentId:item.fragmentId}:{}),...(expected!==undefined?{expectedText:expected.trim()}:{}),...(resolvesField?{resolvesField}:{})});
  }
  return {items:valid,issue:null};
}
const describeReviews=items=>items.map(item=>(item.resolvesField?'待确认的「'+item.resolvesField+'」：':'')+'「'+item.quote+'」'+(item.expectedText?'是否与「'+item.expectedText+'」一致':'是否与你的原始材料一致')).join('；');
function pendingBusinessGaps(taskProgress,guidance=null) {
  // The task ledger survives bounded completed-step history. Legacy callers
  // still retain every blocking item present in their supplied history.
  const previous=Array.isArray(taskProgress?.businessGaps)?taskProgress.businessGaps:
    [...(taskProgress?.completed||[]),...(taskProgress?.current?[taskProgress.current]:[])].flatMap(step=>step.missing||[]);
  const fields=new Map([...previous,...(guidance?.missing||[])].filter(item=>item.blocking).map(item=>[item.field,item]));
  return [...fields.values()];
}
const isRuleGap=needsRuleConfirmation;
function sourcedResolutions(raw,{taskProgress,guidance,userFacts=[]}) {
  if(!Array.isArray(raw)||raw.length>4)return [];
  const gaps=pendingBusinessGaps(taskProgress,guidance),result=[];
  for(const item of raw){
    const fact=userFacts.find(f=>f.id===item?.factId);
    if(!gaps.some(g=>g.field===item?.field) || guidance.missing.some(m=>m.field===item.field&&m.blocking) ||
      !fact || typeof item.quote!=='string' || !item.quote.trim() || item.quote.length>120 || !fact.text.includes(item.quote.trim()))continue;
    const confirmation=reportedRuleConfirmation(item,gaps.find(g=>g.field===item.field),fact);
    if(!confirmation)continue;
    result.push({field:item.field,factId:fact.id,quote:item.quote.trim(),basis:'user-stated',...confirmation});
  }
  return result;
}
function businessGap(guidance,taskProgress) {
  const resolved=new Set((guidance.resolvedFacts||[]).map(item=>item.field));
  const gaps=pendingBusinessGaps(taskProgress,guidance).filter(item=>!resolved.has(item.field));
  return gaps.length ? replan(guidance,'unresolved_facts',[],gaps.map(item=>'「'+item.field+'」').join('、')+'的必要资料仍未确认，需要继续核对。') : null;
}

function confirmedFinalRead(taskProgress,selection) {
  const read=taskProgress?.completed?.at(-1);
  if(!read || read.origin!=='user-confirmed' || read.status!=='completed' || read.uiAction!=='read' ||
    read.stopBeforeSubmit!==true || !read.reviewItems?.length || !read.pageKey ||
    read.pageKey!==taskProgress.pageKey || read.pageId!==selection.page.id ||
    (read.businessFactsRevision??0)!==(taskProgress.businessFactsRevision??0) ||
    taskProgress.current && taskProgress.current.id!==read.id ||
    taskProgress.completionReport?.pageChanged || taskProgress.completionReport?.observation==='invalid' ||
    taskProgress.completionReport?.observation==='empty') return null;
  // The last confirmation must still refer to observed review content. Stable
  // browser page identity alone does not mean its displayed section is unchanged.
  if(!read.reviewItems.every(item=>selection.page.evidence.some(entry=>
    concreteReview(item,entry,selection,taskProgress?.pageKey)))) return null;
  return read;
}
const boundarySummary='已记录你对本页具体内容的核对确认。本次准备先到这里，尚未提交。请停在当前页面，不要点击提交；内容是否准确仍需你本人对照原始材料确认。';

export function formGap(guidance, reason, term = '', issue = null) {
  const name = term ? '指南中的「' + term + '」' : '指南这一步';
  const summary = reason === 'ambiguous'
    ? '当前页面有多个可能对应' + name + '的控件。请说明要办理的对象或所在分组，我再帮你定位。'
    : reason === 'changed'
    ? '刚才的页面控件已经变化。请点「重新指引」，我会按现在显示的页面继续。'
    : '当前读到的页面还无法确认' + name + '对应哪个控件。打开相关页面或展开菜单后，点「重新指引」再核对。';
  return {...guidance,status:'insufficient_evidence',summary,nextStep:null,clarification:null,uiGap:reason,...(issue?{groundingIssue:issue}:{})};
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

function replan(guidance, reason, targets, summary, validation=null) {
  return {...guidance,status:'insufficient_evidence',summary,nextStep:null,clarification:null,
    replan:{reason,targetIds:targets.map(target=>target.id),...(validation?{validation}:{})}};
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
  const gap=completionGap(guidance,selection);
  if(gap)return gap;
  return {...guidance,summary:'请核对当前字段内容和所需材料是否符合办理要求。',nextStep:null,clarification:null};
}

function completionGap(guidance,selection,{limitedBoundary=false}={}) {
  const fields=(selection.page.evidence||[]).filter(entry=>entry.kind==='form-field' && entry.ui?.enabled && !entry.ui.readOnly);
  const remaining=fields.filter(entry=>entry.ui.fieldState?.invalid ||
    entry.ui.fieldState?.required && entry.ui.fieldState?.empty);
  if (remaining.length) {
    const labels=remaining.slice(0,3).map(entry=>'「'+(entry.ui.section?entry.ui.section+' · ':'')+entry.label+'」');
    return replan(guidance,'unfinished_fields',remaining,labels.join('、')+'仍需填写或修正。');
  }
  const coverage=selection.page.coverage;
  // A static review page can contain no editable fields. It cannot establish
  // whole-form completion, but it can support a limited stop with user review.
  const staticReview=limitedBoundary && coverage?.scope==='visible_declared_fields' && coverage.visibleFields===0 &&
    coverage.returnedFields===0 && !coverage.unnamedFields && !coverage.unsupportedFields &&
    !coverage.unsupportedFrames && !coverage.unsupportedGroups && !coverage.truncated;
  if ((!coverage?.complete && !staticReview) || coverage.observedRequiredEmpty || coverage.observedInvalid || coverage.unsupportedGroups) {
    const gaps=[];
    if (coverage?.observedRequiredEmpty) gaps.push('仍有'+coverage.observedRequiredEmpty+'个必填项为空');
    if (coverage?.observedInvalid) gaps.push('仍有'+coverage.observedInvalid+'个字段未通过页面检查');
    if (coverage?.unnamedFields) gaps.push('有'+coverage.unnamedFields+'个可见字段尚未识别名称');
    if (coverage?.truncated) gaps.push('还有任务字段或内容未纳入本次观察');
    if (coverage?.unsupportedGroups) gaps.push('还有'+coverage.unsupportedGroups+'个资料区的内容尚未核对');
    if (coverage?.unsupportedFields || coverage?.unsupportedFrames) gaps.push('还有尚未读取的控件或内嵌页面');
    const summary=(gaps.length?gaps.join('，'):'当前观察范围尚不完整')+'，需要继续核对。';
    return replan(guidance,'incomplete_observation',[],summary);
  }
  return null;
}

export function groundFormStep(guidance, raw, {selection, guide, knownText, taskProgress, userFacts=[], taskTurn}) {
  const resolvedFacts=sourcedResolutions(raw.resolvedFacts,{taskProgress,guidance,userFacts});
  if(resolvedFacts.length)guidance={...guidance,resolvedFacts};
  const step = guidance.nextStep;
  const term = typeof raw.guideTerm === 'string' && raw.guideTerm.length <= 60 && guide.some(e=>e.text.includes(raw.guideTerm)) ? raw.guideTerm : '';
  const stopRequested=noSubmitRequested([...knownText,...guide.map(e=>e.text)]);
  if (!step && raw.preparationBoundary===true && guidance.status==='ready' && stopRequested && !['unseen','ambiguous'].includes(raw.uiGap)) {
    const gap=completionGap(guidance,selection,{limitedBoundary:true});
    if(gap)return gap;
    const read=confirmedFinalRead(taskProgress,selection);
    const facts=businessGap(guidance,taskProgress);if(facts)return facts;
    if(!read || resolvedFacts.length)return replan(guidance,'unconfirmed_review',[],'还没有确认本页的最终核对。请先完成剩余要求，并按具体项目对照原始材料核对。');
    return {...guidance,summary:boundarySummary,preparationBoundary:true};
  }
  if (['unseen','ambiguous'].includes(raw.uiGap)) return formGap(guidance,raw.uiGap,term,'model_reported_gap');
  if (!step || guidance.status === 'clarification_needed') {
    // Do not let an actionable opening instruction bypass target checks via summary.
    if (!step && !raw.clarification && hasDirections(guidance.summary)) return formGap(guidance,'unseen',term);
    return guidance;
  }
  if (guidance.status === 'insufficient_evidence' && step.targetId) {
    return hasDirections(guidance.summary) ? formGap(guidance,'unseen',term) : {...guidance,nextStep:null};
  }
  let action = raw.nextStep?.uiAction;
  if (action === 'prepare' && !step.targetId && step.materials.length) {
    if(step.materials.some(m=>/(?:上传|提交|传送)(?:到|至)|\bupload(?:ed)?\s+(?:to|into)\b/i.test(m.label)))
      return replan(guidance,'insufficient_step_detail',[],
        '材料要求需要与当前页面入口分开说明；只列适用文件及条件，不把指南中的位置当作当前控件。',
        {field:'materials',issue:'material_names_only'});
    const instruction = '按本次实际情况准备适用的材料：' + step.materials.map(m=>'「' + m.label + '」').join('、') + '。';
    return {...guidance,summary:instruction,nextStep:{...step,instruction,uiAction:action}};
  }
  const target = selection.page.evidence.find(e=>e.id === step.targetId);
  if (!target?.ui?.enabled || !step.sourceIds.includes(target.id)) return formGap(guidance,'unseen',term,'target_unavailable');
  if (target.ui.ambiguous) return formGap(guidance,'ambiguous',term);
  const {section,naming,widget,options,expanded,selected} = target.ui;
  // Choosing a directly named tree node/card is a click on that exact target,
  // not assignment to a form field. Normalize only this observed widget pair,
  // without inventing a value, changing the target or authorizing execution.
  const directPicker = target.kind==='control' && ['treeitem','choice-card','picker-row'].includes(widget);
  if(action==='select' && directPicker && !target.ui.readOnly &&
      (raw.nextStep.valueText==null || raw.nextStep.valueText.trim()==='' ||
       raw.nextStep.valueText.trim()===target.label)) action='open';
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
  const customChoice=field && widget==='combobox';
  const existingChoice=fieldState?.empty===false && !fieldState.invalid;
  // Opening a choice list discovers options; it never chooses a value. This
  // local marker cannot be supplied by model prose or an expected observation.
  const choiceDisclosure=customChoice && expanded===false && !options.length &&
    ['select','open'].includes(action) && !existingChoice && !target.ui.readOnly && !locateOnly;
  if(customChoice && locateOnly && ['select','open'].includes(action))action='locate';
  else if(choiceDisclosure)action='open';
  if (widget === 'file' && ['fill','select'].includes(action)) action = 'upload';
  const actions = {
    open:choiceDisclosure?'展开':widget!=='record-row'&&['link','control'].includes(target.kind) && '点击',
    fill:field && !target.ui.readOnly && !choices && !['file','password'].includes(widget) && '填写',
    select:field && !target.ui.readOnly && choices && '选择',
    upload:field && !target.ui.readOnly && widget==='file' && '选择文件',
    read:'查看',locate:'找到',
  };
  let verb = Object.hasOwn(actions,action || 'locate') ? actions[action || 'locate'] : null;
  if (action==='select' && widget==='checkbox' && requestedChecked===false) verb='取消勾选';
  if (typeof verb==='string' && locateOnly) verb='找到';
  if (typeof verb !== 'string') return {...formGap(guidance,'unseen',term,'unsupported_action'),
    replan:{reason:'unsupported_action',targetIds:[target.id],validation:{field:'uiAction',issue:'action_widget_mismatch'}},
    actionIssue:{action:['open','fill','select','upload','read','locate','prepare'].includes(action)?action:'unknown',
      targetKind:field?'field':['link','control'].includes(target.kind)?target.kind:'other',
      readOnly:target.ui.readOnly===true}};
  const where = section ? '在「' + section + '」中，' : '';
  const name = '「' + target.label + '」';
  if (verb==='点击' && /submit|提交|送审/i.test(target.label) &&
      stopRequested) {
    return {...guidance,summary:'请在'+name+'前停下，核对已填内容和材料。',nextStep:null};
  }
  let value = typeof raw.nextStep.valueText === 'string' ? raw.nextStep.valueText.trim() : '';
  let known = value && value.length <= 120 && [...knownText,...guide.filter(e=>step.sourceIds.includes(e.id)).map(e=>e.text)].some(t=>t.includes(value));
  const suggestion=action==='fill' && !known ? suggestedDescription(raw.nextStep.valueParts,target,knownText) : null;
  if(suggestion){value=suggestion.value;known=true;}
  const reviewCheck=reviewDetails(raw.nextStep.reviewItems,{selection,sources:step.sourceIds,knownText,guide,taskProgress,guidance});
  const reviews=reviewCheck.items,reviewValidation={field:'reviewItems',issue:reviewCheck.issue};
  if(verb==='填写' && !known && fieldState?.empty!==false) {
    return replan(guidance,'insufficient_step_detail',[target],'「'+target.label+'」需要具体填写内容；请根据已提供事实说明填什么，缺少必要事实时再询问。');
  }
  if(action==='select' && customChoice && !options.length && !existingChoice) {
    return replan(guidance,'insufficient_step_detail',[target],
      '「'+target.label+'」的可选项尚未获得明确观察；保留现有选择，根据当前可见内容继续核对，不能把指南中的选项当作已经显示。',
      {field:'options',issue:'choice_options_not_observed'});
  }
  if(action==='select' && widget==='checkbox' && requestedChecked===true && /核对|reviewed|verified/i.test(target.label) && !reviews.length) {
    return replan(guidance,'insufficient_step_detail',[target],'勾选「'+target.label+'」之前，需要说明具体核对内容和对照依据。',reviewValidation);
  }
  if(action==='read' && !locateOnly && !reviews.length && (!field || raw.nextStep.stopBeforeSubmit===true && stopRequested)) {
    return replan(guidance,'insufficient_step_detail',[target],'需要说明「'+target.label+'」中应核对哪些内容及依据。',reviewValidation);
  }
  const choiceMapping = action === 'select' && verb === '选择' && !known
    ? equivalentChoice(raw.nextStep.valueBasis,{value,options,sources:step.sourceIds,guide,knownText}) : null;
  if(action==='select' && customChoice && !existingChoice &&
      (!(known||choiceMapping) || !options.includes(value))) {
    return replan(guidance,'insufficient_step_detail',[target],
      '「'+target.label+'」需要有任务依据的当前实际选项；请使用已提供事实，真正缺少选择依据时再询问，不能重复打开已展开的列表。',
      {field:'valueText',issue:'choice_value_not_grounded'});
  }
  let instruction;
  if(customChoice && action==='locate') {
    const control=naming==='accessible'?'框中的选择控件（辅助名称为'+name+'）':name;
    instruction=where+'找到'+control+'的位置，不要展开或修改选择。';
  } else if(choiceDisclosure) {
    const control=naming==='accessible'?'框中的选择控件（辅助名称为'+name+'）':name;
    instruction=where+'展开'+control+'，查看当前可选项；先保留现有选择，不要选择新项。展开后告诉我“完成了”，再核对实际选项。';
  } else if (action==='read' && !locateOnly) {
    instruction=where+(widget==='record-row'?'查看框出的':'查看')+name+'，核对'+(reviews.length?describeReviews(reviews):'该项当前状态是否符合你的办理情况')+'。';
  } else if (expanded===false && naming==='visible' && ['open','locate'].includes(action)) {
    instruction = where + (locateOnly || action==='locate'?'要展开的栏目是':'展开栏目') + name + '。';
    if (menuMatch) instruction += '栏目内列有「' + menuMatch + '」。';
  } else if (['填写','选择'].includes(verb) && fieldState?.empty===false && !fieldState.invalid &&
      !['checkbox','radio'].includes(widget)) {
    const expected=(known || choiceMapping) && (!options.length || options.includes(value)) ? '是否为「'+value+'」' : '是否与你的原始材料一致';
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
  } else if (naming === 'structural' && widget === 'dialog-close' && ['open','locate'].includes(action)) {
    instruction = locateOnly || action === 'locate'
      ? '找到框出的对话框关闭图标；页面可能只显示图标，没有文字。'
      : '确认本次未保存的输入可以舍弃后，点击框出的对话框关闭图标，返回前一层页面；关闭后仍需核对未办事项。';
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
  if(reviews.length && action!=='read' && !locateOnly) instruction='先核对'+describeReviews(reviews)+'；确认相符后，'+instruction;
  if(suggestion) instruction+=suggestion.verbatim?'这段内容来自你提供的原文，请确认适用于此字段。':'这是根据你提供的事实组合的建议，请确认表述准确后使用。';
  let stopAfterReview=action==='read' && !locateOnly && raw.nextStep.stopBeforeSubmit===true && stopRequested && !taskProgress?.workflow?.preview;
  if(stopAfterReview) {
    const gap=completionGap(guidance,selection,{limitedBoundary:true});
    if(gap)return gap;
    const facts=businessGap(guidance,taskProgress);
    if(facts){
      if(!reviews.some(item=>item.resolvesField))return facts;
      stopAfterReview=false; // Review this specific gap first; do not promise an end.
    }
    if(stopAfterReview && !reviews.every(item=>{const entry=selection.page.evidence.find(e=>e.id===item.sourceId);return entry&&concreteReview(item,entry,selection,taskProgress?.pageKey);}))
      return replan(guidance,'insufficient_step_detail',[target],'最终核对需要具体字段或资料内容；只读栏目标题不能结束准备。',{field:'reviewItems',issue:'review_only_caption'});
    if(stopAfterReview)instruction+='核对后本次准备到此，停在当前页面，不要提交。';
  }
  // Keep the observation coupled to the rendered instruction, including rejected
  // or composed values. Model prose may otherwise refer to text we did not retain.
  let expectedObservation=step.expectedObservation;
  if(naming==='structural' && widget==='dialog-close' && ['open','locate'].includes(action)) expectedObservation=action==='locate'||locateOnly?'已找到对话框关闭图标，尚未关闭。':'当前对话框已关闭，需要重新检查下面的页面；未完成事项仍保留，尚未保存或提交。';
  else if(choiceDisclosure) expectedObservation=name+'的可选列表已展开；现有选择保持不变，尚未完成选择。';
  else if(action==='open') expectedObservation='已操作'+name+'；重新读取当前页面，再确认打开后的实际控件和下一项要求。';
  else if(customChoice && action==='locate') expectedObservation='你已找到'+name+'的位置；没有展开或修改选择。';
  else if(verb==='填写') expectedObservation=known?name+'中显示「'+value+'」；请本人确认内容准确。':name+'的内容已由你对照原始材料核对。';
  else if(action==='select' && widget==='checkbox') expectedObservation=name+(requestedChecked===false?'已取消勾选。':'已勾选；相关声明仍由你本人确认。');
  else if(action==='read') expectedObservation=reviews.length?'你已对照原始材料核对：'+describeReviews(reviews)+'。':'你已核对'+name+'的当前状态。';
  else if(verb==='选择' && ['select-one','select-multiple','combobox'].includes(widget)) expectedObservation=(known||choiceMapping)&&options.includes(value)
    ? name+'显示「'+value+'」；请核对选择是否适用。'
    : existingChoice?name+'的现有选择已由你对照原始材料核对；相符时保留。':name+'的当前可选项已显示。';
  if(stopAfterReview) expectedObservation+='页面保持未提交。';
  // Preserve a separate explanatory answer when it adds no competing directions.
  const keepAnswer=taskTurn==='follow_up' && !hasDirections(guidance.summary);
  return {...guidance,summary:keepAnswer?guidance.summary:instruction,nextStep:{...step,instruction,expectedObservation,uiAction:action,...(reviews.length?{reviewItems:reviews}:{}),...(suggestion?{valueSuggestion:suggestion}:{}),...(stopAfterReview?{stopBeforeSubmit:true}:{}),...(requestedChecked!==undefined?{checked:requestedChecked}:{}),...(choiceMapping?{choiceMapping}:{}),
    pageControl:{label:target.label,section,widget,naming,...(target.ui.recordRevision?{recordRevision:target.ui.recordRevision}:{}),...(['fill','select'].includes(action)&&fieldState?.empty===false&&!fieldState.invalid&&!['checkbox','radio'].includes(widget)?{stateComparison:true}:{}),...(choiceDisclosure?{choiceDisclosure:true}:{}),...(requestedChecked!==undefined?{desiredChecked:requestedChecked}:{}),...(expanded!==undefined?{expanded}:{}),...(selected!==undefined?{selected}:{}),...(menuMatch?{menuMatch}:{})}}};
}
