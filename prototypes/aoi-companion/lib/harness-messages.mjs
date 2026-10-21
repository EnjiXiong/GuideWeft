import { randomUUID } from "node:crypto";

// Plain canonical message/stream values keep this plugin dependency-free.
// In Desktop 0.2.1-rc.2, a bare package import from a WSL UNC checkout can
// fail before the runtime's fallback module resolver is reached.
export function message(role, content, source) {
  return { id: randomUUID(), role, content, source };
}

export async function collectStream(stream) {
  const records = [], blocks = new Map();
  let finish, usage;
  for await (const chunk of stream) {
    records.push({ type: "chunk", time: Date.now(), chunk: structuredClone(chunk) });
    if (chunk.type === "block-start" && !blocks.has(chunk.index))
      blocks.set(chunk.index, { type: chunk.blockType, text: "" });
    if (chunk.type === "text-delta" || chunk.type === "reasoning-delta") {
      const type = chunk.type === "text-delta" ? "text" : "reasoning";
      const block = blocks.get(chunk.index) || { type, text: "" };
      block.text += chunk.text;
      blocks.set(chunk.index, block);
    }
    if (chunk.type === "block-end") blocks.set(chunk.index, structuredClone(chunk.block));
    if (chunk.type === "usage") usage = chunk.usage;
    if (chunk.type === "finish") finish = chunk.reason;
  }
  if (!finish) throw new Error("Harness stream ended without a terminal result.");
  const content = [...blocks.entries()].sort((a, b) => a[0] - b[0])
    .map(([, block]) => block).filter(b => b.type === "text" || b.type === "reasoning");
  return { content, records, finish, usage, text: content.filter(b => b.type === "text").map(b => b.text).join("") };
}
