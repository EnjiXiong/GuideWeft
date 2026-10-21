import test from "node:test";
import assert from "node:assert/strict";
import { message, collectStream } from "../lib/harness-messages.mjs";

test("host stream preserves exact records but displays only final answer text", async () => {
  const chunks = [
    { type: "reasoning-delta", index: 0, text: "internal reasoning" },
    { type: "text-delta", index: 1, text: "先检查" },
    { type: "text-delta", index: 1, text: "任务类型。" },
    { type: "block-end", index: 1, block: { type: "text", text: "先检查任务类型。" } },
    { type: "usage", usage: { inputTokens: 100, outputTokens: 20 } },
    { type: "finish", reason: { kind: "stop" } },
  ];
  const result = await collectStream((async function* () { yield* chunks; })());
  assert.equal(result.text, "先检查任务类型。");
  assert.deepEqual(result.records.map(r => r.chunk), chunks);
  assert.equal(result.usage.outputTokens, 20);
  assert.equal(result.content[0].type, "reasoning");
  assert.equal(result.records[0].type, "chunk");
  assert.notEqual(message("user", [], { kind: "user" }).id, message("user", [], { kind: "user" }).id);
});
test("unterminated host streams cannot masquerade as successful model replies", async () => {
  await assert.rejects(() => collectStream((async function* () { yield { type: "text-delta", index: 0, text: "partial" }; })()), /terminal/);
});
