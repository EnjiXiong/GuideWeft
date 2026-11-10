// A documentary mismatch is an unresolved rule, not an empty field.
// All retained text is attributed to supplied evidence or a verbatim user statement.
export const needsRuleConfirmation = gap => gap?.kind === 'rule_discrepancy' ||
  /规则|政策|资格|适用条件|审批要求|eligibility|policy|rule/i.test(typeof gap === 'string' ? gap : gap?.field || '');

export function readRuleDiscrepancy(raw, {selection, guide}) {
  if (raw == null) return null;
  const short = (v, n) => typeof v === 'string' && v.trim() && v.length <= n;
  if (!raw || typeof raw !== 'object' || !short(raw.field, 100) ||
      !short(raw.guideQuote, 120) || !Array.isArray(raw.pageSourceIds) ||
      !raw.pageSourceIds.length || raw.pageSourceIds.length > 4) return false;
  const source = guide.find(e => e.id === raw.guideSourceId && e.text.includes(raw.guideQuote.trim()));
  const entries = [...new Set(raw.pageSourceIds)].map(id => selection.page.evidence.find(e => e.id === id));
  if (!source || entries.some(e => !e || !/^p\d+$/.test(e.id))) return false;
  return {field:raw.field.trim(), blocking:true, handling:'leave_unchanged', kind:'rule_discrepancy',
    discrepancy:{guideSourceId:source.id, guideQuote:raw.guideQuote.trim(),
      pageLabels:entries.map(e => e.label), pageId:selection.page.id}};
}

export function reportedRuleConfirmation(item, gap, fact) {
  if (gap?.kind !== 'rule_discrepancy') return {};
  // The original task and an ephemeral message cannot overrule a disputed guide.
  // Keep the user's report in editable task facts first; no model-authored authority.
  if (!fact || ['task', 'message'].includes(fact.id)) return null;
  const c = item.confirmation;
  if (!c || !['authorityQuote','decisionQuote'].every(k => typeof c[k] === 'string' &&
      c[k].trim() && c[k].length <= 120 && fact.text.includes(c[k].trim()))) return null;
  return {confirmation:{authorityQuote:c.authorityQuote.trim(), decisionQuote:c.decisionQuote.trim()}};
}
