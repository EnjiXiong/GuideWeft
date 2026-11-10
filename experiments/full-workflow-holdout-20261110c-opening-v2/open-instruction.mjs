// A deliberately narrow language guard for an existing manual-open branch.
// This function grants no action permission and reads no product or DOM state.
export function assessOpenInstruction(instruction, targetLabel) {
  const reject = reason => ({allowed:false,reason});
  const clean = text => text.replace(/\s+/gu,' ').trim();
  if (typeof instruction !== 'string' || typeof targetLabel !== 'string' ||
      instruction.length > 10000 || targetLabel.length > 160 ||
      /[\uE000\uE001]/u.test(instruction + targetLabel)) return reject('invalid_input');
  const text = clean(instruction), target = clean(targetLabel);
  if (!text || !target) return reject('invalid_input');

  // Mask exact visible target text before splitting punctuation or examining
  // action words. Target names themselves can contain punctuation and verbs.
  // A partial match leaves a suffix, which the anchored command grammar rejects.
  const token = '\uE000TARGET\uE001';
  let masked = text.replaceAll(target,token);
  if (!masked.includes(token)) return reject('no_explicit_targeted_open');
  if (/[?？]/u.test(masked) ||
      /如果|假如|假设|仅当|仅在|只有|必要时|需要时|若|例如|比如|示例|示意|也许|(?:批准|允许|授权|同意|许可)后|是否|建议|不妨|可以考虑|(?:文档|指南).{0,12}(?:说|写|要求)|\b(?:if|unless|when|whenever|maybe|perhaps|could|would|should|suppose|example|provided|providing|once|until)\b|\b(?:only\s+after|subject\s+to|after\s+(?:approval|permission|authorization))\b|\b(?:guide|document|manual)\s+(?:says|states|asks|instructs)\b/iu.test(masked))
    return reject('uncertain_instruction');

  const action = /展开|打开|点开|点击|开启|\b(?:open(?:ing|ed)?|expand(?:ing|ed)?|click(?:ing|ed)?|unfold(?:ing|ed)?)\b/iu;
  const pairs = new Map([['“','”'],['‘','’'],['「','」'],['『','』'],['〈','〉'],['《','》'],['【','】'],['«','»'],['"','"'],["'","'"]]);
  // Remove only wrappers that enclose the exact target. Other quotations stay
  // atomic: an opening command inside a quoted example cannot escape via commas.
  for (const [left,right] of pairs) masked = masked.replaceAll(left+token+right,token);
  const quoteChars = new Set([...pairs.keys(),...pairs.values()]);
  const word = char => !!char && /[\p{L}\p{N}]/u.test(char);
  const apostrophe = (value,index) => /['’]/u.test(value[index]) && word(value[index-1]) && word(value[index+1]);
  let unquoted = '';
  for (let i=0; i<masked.length; i++) {
    const char = masked[i];
    if (!quoteChars.has(char) || apostrophe(masked,i)) { unquoted += char; continue; }
    const close = pairs.get(char), end = close ? masked.indexOf(close,i+1) : -1;
    if (end < 0) return reject('uncertain_instruction');
    const block = masked.slice(i+1,end);
    if (action.test(block) || [...block].some((c,j) => quoteChars.has(c) && !apostrophe(block,j)))
      return reject('uncertain_instruction');
    unquoted += ' quoted text ';
    i=end;
  }
  masked = unquoted;

  // Contrast words end a prohibition's scope. A comma alone does not: "do not
  // select, expand..." can be a coordinated prohibition. An explicit new
  // "please open" command after a comma does establish a new clause.
  const scoped = masked.replace(/[,，]\s*(?=(?:请(?:先)?(?:打开|展开)|please\s+(?:open|expand)\b))/giu,';');
  const sentences = scoped.split(/[。.!！?？;；\n]|\bbut\b|但是|然而|不过|但/iu);
  const prohibition = /不要|请勿|切勿|勿|禁止|不能|不可|不允许|不得|无需|不必|避免|别|不(?=打开|展开|点击|开启)|\b(?:do\s+not|don['’]t|must\s+not|mustn['’]t|can(?:not|'t|’t)|should\s+not|shouldn['’]t|never|avoid|without|not|no\s+need\s+to)\b/giu;
  for (const sentence of sentences) {
    for (const match of sentence.matchAll(prohibition)) {
      if (action.test(sentence.slice(match.index + match[0].length)))
        return reject('same_action_prohibited');
    }
  }

  const label = '(?:' + token + '|“' + token + '”|"' + token + '"|‘' + token + '’|\\x27' + token + '\\x27|「' + token + '」|『' + token + '』|〈' + token + '〉|《' + token + '》|【' + token + '】)';
  const zhPrefix = '(?:(?:请先|现在请|现在先|请|先|现在)\\s*)?(?:展开|打开)(?!\\s*后)\\s*';
  const enPrefix = '(?:(?:please|first|now)\\s+){0,2}(?:open|expand)\\s+(?:the\\s+)?';
  const zhTarget = '(?:' + label + '|框中的选择控件（辅助名称为' + label + '）)';
  const zh = new RegExp('^' + zhPrefix + zhTarget +
    '(?:的?(?:下拉框|下拉菜单|菜单|列表|选择框))?(?:\\s*(?:以|来)?(?:查看|浏览|核对)(?:当前|可用|可选)?(?:选项|项目|内容))?$','u');
  const en = new RegExp('^' + enPrefix + label +
    '(?:\\s+(?:dropdown|menu|list|selector))?(?:\\s+to\\s+(?:view|inspect|see)\\s+(?:(?:the|current|available)\\s+)*(?:options|choices|items))?$','iu');
  // All remaining clauses must have a known harmless role. Ignoring arbitrary
  // prose would turn an unrecognized trailing condition into unconditional
  // permission. This bounded grammar intentionally rejects valid paraphrases.
  const auxiliary = [
    /^在\s*quoted text\s*中$/u,
    /^(?:请|先|再|然后)?(?:查看|浏览|核对|确认)(?:当前|实际|可用|现有|全部)?(?:可选项|选项|候选项|候选|内容|列表)$/u,
    /^(?:请|先|暂时|继续)?(?:保留|保持)(?:当前|现有|原有|已有)?(?:选择|选项)(?:不变)?$/u,
    /^(?:请)?(?:不要|请勿|勿|禁止|不必|无需)(?:选择|选中|提交|保存|更改|修改)(?:或(?:选择|选中|提交|保存|更改|修改))*(?:新项|新选项|任何选项|选项|表单|内容|当前选择|现有选择|新内容)?$/u,
    /^(?:(?:展开|打开)\s*后)?(?:告诉|告知|通知)我\s*(?:(?:已)?完成(?:了)?|quoted text)$/u,
    /^(?:(?:please|then|now|next)\s+)?(?:view|inspect|review|check|look at)\s+(?:(?:the|current|available|actual)\s+)*(?:options|choices|items|list)$/iu,
    /^(?:please\s+)?(?:keep|retain|leave)\s+(?:the\s+)?(?:current|existing)\s+(?:selection|choice)(?:\s+unchanged)?$/iu,
    /^(?:do\s+not|don['’]t|must\s+not|never)\s+(?:select|choose|submit|save)(?:\s+(?:or|and)\s+(?:select|choose|submit|save))*(?:\s+(?:anything|anything new|a new item|a new selection|(?:any |new |any new )?(?:options?|items?)|the form|changes|it|yet|now))?$/iu,
    /^(?:please\s+)?(?:tell|notify)\s+me\s+(?:done|completed|quoted text)$/iu,
  ];
  let matched = false;
  for (const sentence of sentences) {
    for (const clause of sentence.split(/[,，]/u).map(clean).filter(Boolean)) {
      if (zh.test(clause) || en.test(clause)) matched = true;
      else if (!auxiliary.some(pattern => pattern.test(clause)))
        return reject('uncertain_target_or_command');
    }
  }
  return matched ? {allowed:true,reason:'explicit_targeted_open'} : reject('no_explicit_targeted_open');
}
