import {GOAL_MAX} from './input-limits.mjs';
import {formGap} from './form-guidance.mjs';
import {
  InputError, SOURCE_LABELS, attentionKey, attentionReady,
  validateAttention, validateQuestion, validateGoal,
} from "./attention.mjs";
import { createHash } from "node:crypto";
import {createIntention} from "./intention.mjs";
import {createJourney} from "./journey.mjs";

export function createController({ guide, mode = "harness", now = Date.now, cooldownMs = 250,
  automatic = true, requestTimeoutMs = 0, autoCooldownMs = 15000, autoDwellMs = 1400 }) {
  let attention = null, paused = false, generation = 0, active = null, lastCall = -Infinity;
  let reply = "", replyFor = "", phase = "idle", error = "", model = "";
  let usage = null, guidance = null;
  const intention=createIntention();
  const journey=createJourney();
  let executionActive = false, taskMode = false;
  let autoEnabled = automatic, lastAutoCall = -Infinity, activeAutomatic = false, activeFollowup = false, lease;
  const autoSeen = new Map(); // Hashes only; bounded and cleared when this controller closes.
  let goal = "", pageGroup = "", lastSelection = null, replySelection = null, history = [], recentRegions = [], composing = false;
  function resetDialogue(keepReplyContext = false) { pageGroup = ""; lastSelection = null; if (!keepReplyContext) replySelection = null; history = []; recentRegions = []; composing = false; }
  function digest() { return createHash("sha256").update(attentionKey(attention)).digest("hex"); }
  function autoNote() {
    if (!autoEnabled || !["windows-uia", "chrome-cdp"].includes(attention?.adapter)) return "";
    if (journey.state().automaticHeld) return "当前对话已保留；回答、暂缓或主动提问后继续";
    if (autoSeen.has(digest())) return "已处理此区域；需要时可再次提问";
    if (now() - Math.max(lastAutoCall, lastCall) < autoCooldownMs) return "稍候自动指导；也可点帮我看看";
    return "鼠标稳定停留后自动指导";
  }
  function state() {
    const ready = !paused && attentionReady(attention, now());
    return {
      protocolVersion: 9, mode, intention:intention.state(), userState:journey.state(), guidance, paused, executionActive, automatic: autoEnabled, composing, autoNote: autoNote(), phase: paused ? "paused" : active ? "thinking" : phase,
      attention, sourceLabel: attention ? SOURCE_LABELS[attention.source] : "等待选择",
      ready, stale: !!attention && now() - attention.timestamp > 6000,
      reply, replyFor, error, model, usage,
      replyHistorical: !!reply && ((guidance && (guidance.userStateRevision !== intention.state().revision || guidance.contextRevision !== journey.state().revision)) || !ready || attentionKey(replySelection) !== attentionKey(attention)),
      goal, canFollowUp: !paused && !!(replySelection || lastSelection) && now() - (replySelection || lastSelection).timestamp < 600000,
    };
  }
  function cancel() {
    generation++;
    if (active) active.abort();
    active = null;
    activeAutomatic = false;
    activeFollowup = false;
  }
  function clearAttention(keepReply = false) {
    clearTimeout(lease);
    if (!keepReply || !activeFollowup) { cancel(); phase = "idle"; }
    attention = null; error = "";
    if (!keepReply) { reply = ""; replyFor = ""; replySelection = null; guidance=null; }
  }
  const api = {
    state,
    taskMode(value) { taskMode=!!value; return state(); },
    cancelGuidance() { cancel(); phase='observing'; return state(); },
    rememberTaskFact(text) {
      if(executionActive)throw new InputError('先停止网页任务，再修改进度。','EXECUTION_ACTIVE',409);
      return journey.remember(text);
    },
    progress(value) {
      if (executionActive) throw new InputError("先停止网页任务，再修改进度。", "EXECUTION_ACTIVE", 409);
      if (value.action === 'reset') return api.goal('');
      if (value.action !== 'update') throw new InputError('未知的进度操作。');
      journey.update(value); cancel(); history=[]; recentRegions=[]; autoSeen.clear();
      reply=''; replyFor=''; replySelection=null; guidance=null; error=''; phase='observing';
      return state();
    },
    async clarify(value, {deferGuidance = false} = {}) {
      if (paused || executionActive) throw new InputError('先恢复指导，再回答问题。', 'GUIDANCE_UNAVAILABLE', 409);
      if (active) throw new InputError('正在思考，请稍候。', 'BUSY', 409);
      if (!journey.state().pending || journey.state().pending.id !== value.id) throw new InputError('这条问题已过期，请使用当前问题。', 'STALE_CLARIFICATION', 409);
      if (value.skip !== true && (!replySelection || now()-replySelection.timestamp >= 600000)) throw new InputError('这条问题的页面依据已过期，请重新查看页面。', 'STALE_CLARIFICATION', 409);
      if (value.skip !== true && now()-lastCall < cooldownMs) throw new InputError('请求过于密集，请稍候再回答。', 'COOLDOWN', 429);
      const result=journey.answer(value);
      if (result.skipped) {
        cancel(); reply='这个问题先放在一边；已有信息会保留。你可以补充目标，或主动查看其他入口。';
        guidance=null; error=''; phase='speaking'; return state();
      }
      if (deferGuidance === true) return state();
      return api.ask({question:result.answer,followup:true,pin:true,currentPage:true});
    },
    helpMode(value) { cancel(); intention.select(value); journey.beginRequest(); error=""; return state(); },
    execution(value) { executionActive = value; if (value) { cancel(); phase = "observing"; } return state(); },
    attention(value) {
      if (paused) throw new InputError("关注接收已暂停。", "PAUSED", 409);
      const next = validateAttention(value, now());
      const group = JSON.stringify([next.source, next.adapter, next.page.id || next.page.title]);
      if (lastSelection && now() - lastSelection.timestamp >= 600000) resetDialogue(true);
      if (group !== pageGroup) { pageGroup = group; lastSelection = null; recentRegions = []; }
      if (attentionKey(next) !== attentionKey(attention)) {
        if (!activeFollowup) { cancel(); phase = "observing"; }
        error = "";
        if (recentRegions.at(-1)?.id !== next.region.id) {
          recentRegions.push({ id: next.region.id, label: next.region.label, text: next.region.excerpt.slice(0, 280) });
          recentRegions = recentRegions.slice(-3);
        }
      }
      attention = next;
      journey.visit(next);
      lastSelection = structuredClone(next);
      clearTimeout(lease);
      lease = setTimeout(() => {
        // The producer disappeared, lost focus, or stopped refreshing the region.
        if (attention && now() - attention.timestamp >= 6000 && active && !activeFollowup) { cancel(); phase = "observing"; }
      }, 6100);
      lease.unref?.();
      for (const [key, at] of autoSeen) if (now() - at > 600000) autoSeen.delete(key);
      if (autoEnabled && !taskMode && !journey.state().automaticHeld && !executionActive && !composing && ["windows-uia", "chrome-cdp"].includes(next.adapter) && next.region.excerpt && attentionReady(next, now())
          && next.dwellMs >= autoDwellMs && !active && !autoSeen.has(digest())
          && now() - Math.max(lastAutoCall, lastCall) >= autoCooldownMs) {
        autoSeen.set(digest(), now());
        if (autoSeen.size > 128) autoSeen.delete(autoSeen.keys().next().value);
        lastAutoCall = now();
        void api.ask({}, true).catch(() => {}); // Error is exposed in state; never retry automatically.
      }
      return state();
    },
    clear(value = {}) {
      if (!["windows-uia", "chrome-cdp", "webeyetrack"].includes(value.adapter)) throw new InputError("未知的网页读取适配器。");
      if (attention?.adapter === value.adapter && (!value.regionId || value.regionId === attention.region.id)) clearAttention(true);
      return state();
    },
    compose(value) {
      if (typeof value !== "boolean") throw new InputError("active 必须是布尔值。");
      composing = value;
      if (value && activeAutomatic) { cancel(); phase = "observing"; }
      return state();
    },
    automatic(value) {
      if (typeof value !== "boolean") throw new InputError("enabled 必须是布尔值。");
      autoEnabled = value;
      if (!value && activeAutomatic) { cancel(); phase = "observing"; }
      return state();
    },
    goal(value) {
      goal = validateGoal(value);
      journey.reset();
      cancel(); history = []; autoSeen.clear(); reply = ""; replyFor = ""; replySelection = null; guidance=null; error = ""; phase = "observing";
      return state();
    },
    pause(value) {
      if (typeof value !== "boolean") throw new InputError("paused 必须是布尔值。");
      paused = value;
      if (paused) { if(taskMode){cancel();phase="observing";composing=false;}else{clearAttention();resetDialogue();journey.reset();} }
      return state();
    },
    async ask(value = {}, isAutomatic = false) {
      if (executionActive) throw new InputError("正在操作网页。先停止任务再继续提问。", "EXECUTION_ACTIVE", 409);
      if (paused) throw new InputError("关注接收已暂停。", "PAUSED", 409);
      const followup = value.followup === true && typeof value.question === "string" && !!value.question.trim();
      const live = attentionReady(attention, now());
      const anchor = replySelection || lastSelection;
      const previous = followup && anchor && now() - anchor.timestamp < 600000;
      if (followup && replySelection && !previous)
        throw new InputError("这条回复的页面上下文已过期。重新选择区域并点“帮我看看”后再继续。", "STALE_DIALOGUE", 409);
      if (!live && !previous)
        throw new InputError("请先选择一个可靠的关注区域。鼠标需停留至少 0.75 秒。", "NO_ATTENTION", 409);
      if (active) throw new InputError("正在思考，请稍候。", "BUSY", 409);
      if (now() - lastCall < cooldownMs) throw new InputError("请求过于密集，请稍候再提问。", "COOLDOWN", 429);
      const question = validateQuestion(value.question);
      if (!isAutomatic) {
        if (!(value.preserveQuestion === true && journey.state().pending)) journey.beginRequest();
        // A longer general question stays complete in the request/history; do not
        // invent a shortened task goal from it. Explicit goals use validateGoal.
        if (!goal && value.question?.trim() && !followup && question.length<=GOAL_MAX) goal=validateGoal(question);
      }
      // Task continuation explicitly requests the current observation, including
      // same-URL forms whose controls changed inside the page or an iframe.
      const useLive = live && (!previous || value.currentPage === true || attentionKey(anchor) === attentionKey(attention));
      const snapshot = structuredClone(useLive ? attention : anchor), ticket = ++generation;
      const pinned=value.pin===true||(!isAutomatic&&snapshot.adapter==='webeyetrack');
      const decision=intention.decide({question:isAutomatic?"":question,goal,automatic:isAutomatic,pageTitle:snapshot.page.title,continuation:followup});
      const abort = new AbortController();
      active = abort; activeAutomatic = isAutomatic; activeFollowup = followup || pinned; lastCall = now(); phase = "thinking"; error = "";
      let onAbort;
      // A complete model response has no default wall-clock cap; Stop still aborts it.
      const timeout = requestTimeoutMs>0 ? setTimeout(() => abort.abort(), requestTimeoutMs) : null;
      try {
        const result = await Promise.race([guide(snapshot, question, abort.signal, {
          goal, decision, userState:journey.state(), history: structuredClone(history),
          recentRegions: useLive ? recentRegions.filter(r => r.id !== snapshot.region.id).map(({ label, text }) => ({ label, text })) : [],
          trigger: isAutomatic ? "automatic" : followup ? "followup" : "manual",
          view: useLive ? "live" : "previous-selection",
        }), new Promise((_,reject)=>{
          onAbort=()=>reject(new InputError("请求超时或已取消，请重试。","ABORTED",408));
          if(abort.signal.aborted)onAbort();else abort.signal.addEventListener("abort",onAbort,{once:true});
        })]);
        if (ticket !== generation || abort.signal.aborted) {
          if (ticket !== generation) return { discarded: true };
          throw new InputError("请求超时或已取消，请重试。", "ABORTED", 408);
        }
        if (!followup && !pinned && !attentionReady(attention, now())) {
          phase = "observing"; return { discarded: true };
        }
        if (!result?.text?.trim()) throw new InputError("模型未返回可显示的文本。", "EMPTY_REPLY", 502);
        guidance=journey.apply(result.guidance,snapshot);
        reply = (guidance?.summary || result.text).trim().slice(0, 240);
        replyFor = snapshot.region.label; phase = "speaking";
        replySelection = { ...snapshot, timestamp: now() };
        model = result.model || ""; usage = result.usage || null;
        history.push({ role: "user", text: isAutomatic ? `关注：${snapshot.region.label}` : question, page: snapshot.page.title },
          { role: "assistant", text: reply, page: snapshot.page.title });
        history = history.slice(-6);
        return state();
      } catch (e) {
        if (ticket !== generation) return { discarded: true };
        phase = "error";
        // Provider errors can contain credentials or raw request headers. Never forward them.
        error = e instanceof InputError ? e.message : "DeepSeek 请求失败，请检查 Harness 的模型设置后重试。";
        throw new InputError(error, e instanceof InputError ? e.code : "MODEL_ERROR", e instanceof InputError ? e.status : 502);
      } finally {
        clearTimeout(timeout);
        if(onAbort)abort.signal.removeEventListener("abort",onAbort);
        if (ticket === generation) { active = null; activeAutomatic = false; activeFollowup = false; }
      }
    },
    retirePageControl(previous) {
      if(guidance!==previous || !guidance?.nextStep?.pageControl)return;
      guidance=formGap(guidance,'changed');
      reply=guidance.summary;
    },
    close() { clearAttention(); resetDialogue(); intention.reset(); journey.reset(); goal = ""; autoSeen.clear(); },
  };
  return api;
}
