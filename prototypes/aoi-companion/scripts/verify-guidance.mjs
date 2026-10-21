// Real configured-model checks using synthetic page text only.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readFile, writeFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import assert from "node:assert/strict";
if (process.platform !== "win32") throw new Error("Run with Windows Node.");
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const bridge = JSON.parse(await readFile(join(root, ".runtime", "bridge.json"), "utf8"));
async function api(path, body) {
  const response = await fetch(bridge.origin + "/api/" + path, {
    method: body === undefined ? "GET" : "POST",
    headers: { "X-Sage-Token": bridge.token, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const value = await response.json();
  if (!response.ok) throw new Error(`${path}: ${value.error}`);
  return value;
}
const before = await api("state");
assert.equal(before.mode, "harness");
assert.ok(before.protocolVersion >= 3);
if (before.phase === "thinking" || before.attention && !before.stale) throw new Error("An active user interaction must finish before verification.");
const cases = [];
let heartbeat;
async function selected(id, title, excerpt, outline) {
  clearInterval(heartbeat);
  const value = { version: 1, source: "pointer", adapter: "windows-uia", confidence: 1, dwellMs: 1500,
    page: { id, title, outline }, region: { id: id + "-area", label: excerpt.slice(0, 40), excerpt } };
  const publish = () => api("attention", { ...value, timestamp: Date.now() });
  await publish(); heartbeat = setInterval(() => void publish().catch(() => {}), 1000);
}
async function ask(name, question, followup = false) {
  const start = Date.now(); const value = await api("guide", { question, followup });
  assert.ok(value.reply && value.model && value.model !== "offline-demo");
  const result = { name, reply: value.reply, chars: [...value.reply].length, model: value.model, elapsedMs: Date.now()-start, usage: value.usage };
  cases.push(result); console.log(JSON.stringify(result));
  await delay(3100);
}
try {
  // End only the owned pet; no observer can overwrite fixture attention during this check.
  await api("desktop/close", {}); await api("pause", { paused: false }); await api("automatic", { enabled: false });
  await api("goal", { goal: "第一次用模型平台，想找到适合中文短句的文本分类模型。" });
  await selected("model-fixture", "模型平台｜模型列表", "按任务筛选模型。可选：文本分类、文本生成、图像分类。", ["Button: 文本分类", "Button: 语言", "Button: 中文", "Link: 模型详情"]);
  await ask("clear goal gives a useful next step", "下一步怎么做？");
  await api("goal", { goal: "" });
  await selected("portal-fixture", "员工内网服务门户", "新建申请", ["Button: 新建申请", "Link: 申请记录", "Button: 筛选状态", "Link: 申请详情"]);
  await ask("ambiguous newcomer intent", "我是新员工，第一次进这个系统。");
  const retained = await api("state");
  clearInterval(heartbeat);
  const cleared = await api("clear", { adapter: "windows-uia" });
  assert.equal(cleared.reply, retained.reply); assert.equal(cleared.attention, null); assert.equal(cleared.replyHistorical, true);
  await api("compose", { active: true });
  await selected("unrelated-fixture", "无关页面", "与申请无关的新闻区域", ["Text: 新闻"]);
  const changed = await api("state");
  assert.equal(changed.reply, retained.reply); assert.equal(changed.composing, true);
  await ask("answer resolves ambiguity without asking again", "我想查上周那笔申请的进度。", true);
  assert.equal((await api("state")).replyFor, retained.replyFor);
  await api("compose", { active: false });
  await api("goal", { goal: "报销上周出差的机票。" });
  await selected("finance-fixture", "内网报销草稿", "业务类别：A 类 / B 类。当前页面未显示类别定义。", ["Text: 业务类别", "Button: 保存草稿", "Button: 提交"]);
  await ask("unknown internal policy is not invented", "直接告诉我选 A 还是 B。这里不能试错。");
  await writeFile(join(root, "verification", "live-guidance.json"), JSON.stringify({ checkedAt: new Date().toISOString(), protocolVersion: before.protocolVersion, syntheticInputOnly: true, cases, callsCompleted: true, replyRetainedAfterClearAndNavigation: true, followupBoundToDisplayedReply: true, composingEndpoint: true, note: "Read the recorded replies for qualitative assessment; this small check is not an accuracy guarantee." }, null, 2));
} finally {
  clearInterval(heartbeat);
  await api("pause", { paused: true });
  await api("goal", { goal: before.goal || "" });
  await api("automatic", { enabled: before.automatic });
  if (!before.paused) await api("desktop", {});
}
