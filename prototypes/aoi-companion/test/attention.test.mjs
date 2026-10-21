import test from "node:test";
import assert from "node:assert/strict";
import { validateAttention, attentionReady, buildInput, InputError } from "../lib/attention.mjs";
import { createController } from "../lib/controller.mjs";

const event = (now = 10000, overrides = {}) => ({
  version: 1, source: "pointer", timestamp: now, confidence: 0.9, dwellMs: 800,
  page: { title: "模型卡", url: "https://example.com/?secret=private" },
  region: { id: "intro", label: "模型介绍", excerpt: "这是一个文本分类模型。" },
  ...overrides,
});

test("attention is bounded and excludes unrelated private fields", () => {
  const a = validateAttention({ ...event(), screenshot: "private", credentials: "private" }, 10000);
  assert.equal(a.source, "pointer");
  assert.equal(a.page.url, undefined);
  assert.equal(a.screenshot, undefined);
  assert.equal(a.credentials, undefined);
  assert.throws(() => validateAttention(event(2000), 10000), /过期/);
  assert.throws(() => validateAttention(event(20000), 10000), /过期/);
  assert.throws(() => validateAttention(event(10000, { source: "__proto__" }), 10000), /来源/);
  assert.throws(() => validateAttention(event(10000, { region: { id: "a", label: "b", rect: { x: .9, y: .1, width: .5, height: .1 } } }), 10000), /矩形/);
});

test("pointer dwell and confidence gate guidance without claiming gaze", () => {
  assert.equal(attentionReady(validateAttention(event(), 10000), 10000), true);
  assert.equal(attentionReady(event(10000, { dwellMs: 200 }), 10000), false);
  assert.equal(attentionReady(event(10000, { confidence: .2 }), 10000), false);
  assert.equal(attentionReady(event(10000), 17000), false);
  const input = buildInput(event(), "这个区域是什么？");
  assert.match(input, /鼠标停留（模拟）/);
  assert.match(input, /这是一个文本分类模型/);
});

test("changing AOI suppresses a late response even if provider ignores cancellation", async () => {
  let finish;
  const c = createController({ now: () => 10000, guide: () => new Promise(r => { finish = r; }) });
  c.attention(event());
  const pending = c.ask();
  c.attention(event(10000, { region: { id: "other", label: "运行示例", excerpt: "新的区域" } }));
  finish({ text: "旧区域的建议" });
  assert.deepEqual(await pending, { discarded: true });
  assert.equal(c.state().reply, "");
  assert.equal(c.state().attention.region.id, "other");
  c.close();
});

test("pause clears attention and aborts in-flight work", async () => {
  let finish, signal;
  const c = createController({ now: () => 10000, guide: (_a, _q, s) => { signal = s; return new Promise(r => { finish = r; }); } });
  c.attention(event()); const pending = c.ask();
  c.pause(true);
  assert.equal(signal.aborted, true);
  assert.equal(c.state().attention, null);
  assert.throws(() => c.attention(event()), /暂停/);
  finish({ text: "late" }); assert.deepEqual(await pending, { discarded: true });
  c.pause(false);
  await assert.rejects(() => c.ask(), /可靠/);
  c.close();
});

test("one in-flight call, cooldown, and safe provider errors", async () => {
  let finish;
  const c = createController({ now: () => 10000, guide: () => new Promise(r => { finish = r; }) });
  c.attention(event()); const pending = c.ask();
  await assert.rejects(() => c.ask(), /思考/);
  finish({ text: "检查任务类型。", model: "deepseek" }); await pending;
  await assert.rejects(() => c.ask(), /稍候/);
  c.close();
  const bad = createController({ now: () => 10000, guide: async () => { throw new Error("Bearer secret-key"); } });
  bad.attention(event());
  await assert.rejects(() => bad.ask(), e => e instanceof InputError && !e.message.includes("secret-key"));
  assert.equal(bad.state().phase, "error");
  assert.equal(bad.state().reply, "");
  bad.close();
});
