import { createHash, randomUUID } from 'node:crypto';
import { InputError } from './attention.mjs';

const clean = value => String(value || '').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '');
const hash = value => createHash('sha256').update(value).digest('hex').slice(0, 20);
const statuses = new Set(['visited', 'explained', 'understood', 'unresolved']);
function short(value, limit) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit)
    throw new InputError('信息为空或过长，请缩短后重试。');
  return value.trim();
}

// Session-only user statements and observed progress. Model output cannot write facts
// or mark understanding. No coordinates, executable values or permissions are stored.
export function createJourney() {
  let revision = 0, facts = [], topics = [], questions = [], pending = null;
  let consecutiveQuestions = 0, holdAutomatic = false, nextStep = null;
  const topicId = a => hash(JSON.stringify([a.page.id || a.page.title, a.region.id]));
  const state = () => structuredClone({ revision, facts, topics, questions, pending, nextStep,
    automaticHeld: holdAutomatic || !!pending, executionAuthorized: false });
  function visit(a) {
    const id = topicId(a);
    let item = topics.find(t => t.id === id);
    if (!item) {
      item = { id, label: a.region.label, page: a.page.title, status: 'visited', origin: 'observation' };
      topics.push(item); topics = topics.slice(-12);
    }
    return item;
  }
  function stopQuestion(status) {
    if (pending) {
      const q = questions.find(q => q.id === pending.id);
      if (q) q.status = status;
      pending = null;
    }
  }
  return {
    state, visit,
    beginRequest() { holdAutomatic = false; stopQuestion('superseded'); },
    reset() { revision++; facts = []; topics = []; questions = []; pending = null; nextStep = null; consecutiveQuestions = 0; holdAutomatic = false; },
    remember(text) {
      text=short(text,400);
      const existing=facts.find(f=>f.origin==='user'&&f.text===text);
      if(existing)return structuredClone(existing);
      const fact={id:randomUUID(),text,origin:'user'};
      facts=[...facts,fact].slice(-12);revision++;
      return structuredClone(fact);
    },
    update(value) {
      if (value.revision !== revision) throw new InputError('进度已变化，请重新打开面板。', 'STALE_PROGRESS', 409);
      if (!Array.isArray(value.facts) || value.facts.length > 12 || !Array.isArray(value.topics) || value.topics.length > 12)
        throw new InputError('进度信息格式无效。');
      const retained=new Set();
      const newFacts = value.facts.map(item => {
        if (typeof item === 'string') {
          const text=short(item,400), unchanged=facts.find(f=>f.text===text&&!retained.has(f.id));
          // Resending an unchanged row must not relabel its generated question
          // as user-authored text, nor invalidate unrelated source references.
          if(unchanged){retained.add(unchanged.id);return structuredClone(unchanged);}
          const duplicate=facts.find(f=>f.text===text);
          return duplicate?{...structuredClone(duplicate),id:randomUUID()}:{id:randomUUID(),text,origin:'user'};
        }
        if(!item||Object.keys(item).sort().join(',')!=='answer,id')throw new InputError('进度信息格式无效。');
        const prior=facts.find(f=>f.id===item.id&&f.origin==='clarification-answer'&&typeof f.question==='string');
        if(!prior)throw new InputError('回答来源已过期。','STALE_PROGRESS',409);
        const answer=short(item.answer,240);
        return {...prior,id:randomUUID(),answer,text:`${prior.question} → ${answer}`};
      });
      for (const item of value.topics) if (!topics.some(t => t.id === item.id) || !statuses.has(item.status))
        throw new InputError('进度条目已过期或状态无效。');
      facts = newFacts;
      for (const item of value.topics) Object.assign(topics.find(t => t.id === item.id), { status: item.status, origin: 'user' });
      stopQuestion('superseded'); questions = []; consecutiveQuestions = 0;
      nextStep = null; holdAutomatic = true; revision++;
      // Earlier questions may paraphrase removed facts, so discard that history too.
      return state();
    },
    answer(value) {
      if (!pending || value.id !== pending.id) throw new InputError('这条问题已过期，请使用当前问题。', 'STALE_CLARIFICATION', 409);
      let answer = '';
      if (value.skip !== true) {
        if (value.option !== undefined) {
          if (!Number.isInteger(value.option) || !pending.options[value.option]) throw new InputError('选项已过期。');
          answer = pending.options[value.option].label;
        } else answer = short(value.answer, 240);
      }
      const question = pending.question;
      const skipped = value.skip === true || /^(不知道|不清楚|还没想好|暂不回答|不确定|不懂|skip|i don.?t know)[。.!]?$/i.test(answer);
      if (!skipped) {
        facts.push({ id: randomUUID(), text: `${question} → ${answer}`, answer, question, origin: 'clarification-answer' });
        facts = facts.slice(-12);
      }
      stopQuestion(skipped ? 'deferred' : 'answered');
      holdAutomatic = true; revision++;
      return { answer, question, skipped };
    },
    apply(guidance, a) {
      if (!guidance) return null; // Explicit offline/test adapters may return plain text.
      const g = structuredClone(guidance), item = visit(a), c = g.clarification;
      if (g.status === 'clarification_needed' && c) {
        const slot = clean(c.slot), questionKey = clean(c.question);
        const duplicate = questions.some(q => q.slot === slot || q.questionKey === questionKey);
        const consequences = new Set((c.options || []).map(o => clean(o.outcome)));
        let reason = !slot || !['goal', 'target', 'preference', 'user_fact'].includes(c.kind) ? 'unsupported_question'
          : c.options?.length && consequences.size < 2 ? 'equivalent_outcomes'
          : duplicate ? 'already_addressed'
          : consecutiveQuestions >= 2 ? 'question_budget' : '';
        if (reason) {
          g.status = 'insufficient_evidence'; g.clarification = null; g.nextStep = null;
          g.summary = reason === 'already_addressed' ? '你的回答或暂缓选择已经记下；现有页面依据仍不足以确定这一步，先保留当前状态。'
            : reason === 'question_budget' ? '先停一下追问。当前信息还不能支持准确的下一步；你可以补充说明，或在“任务与进度”中调整目标。'
            : '目前没有形成能帮助选择下一步的具体问题。先保留当前状态，并查看页面已有说明。';
          g.interaction = { decision: 'hold', reason }; holdAutomatic = true;
        } else {
          const id = randomUUID();
          pending = { ...c, id, page: a.page.title };
          questions.push({ id, slot, questionKey, question: c.question, neededFor: c.neededFor, status: 'pending' });
          questions = questions.slice(-12); consecutiveQuestions++;
          g.summary = c.question; g.nextStep = null;
          g.interaction = { decision: 'ask', reason: c.neededFor };
        }
        if (item.status !== 'understood') item.status = 'unresolved';
      } else {
        g.clarification = null;
        g.interaction = { decision: g.status === 'ready' ? 'guide' : 'hold', reason: g.status === 'ready' ? 'supported_next_help' : 'missing_page_evidence' };
        if (g.status === 'ready') {
          consecutiveQuestions = 0;
          if (item.origin !== 'user') item.status = 'explained';
        } else if (item.origin !== 'user') item.status = 'unresolved';
      }
      nextStep = g.nextStep ? { instruction: g.nextStep.instruction, page: a.page.title, status: 'suggested' } : null;
      g.contextRevision = revision;
      return g;
    },
  };
}
