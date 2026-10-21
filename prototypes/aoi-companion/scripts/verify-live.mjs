import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
if (process.platform !== "win32") throw new Error("Run with Windows Node.");
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const bridge = JSON.parse(await readFile(join(root, ".runtime", "bridge.json"), "utf8"));
async function api(path, body) {
  const res = await fetch(`${bridge.origin}/api/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "X-Sage-Token": bridge.token, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(`${res.status}: ${data.error}`);
  return data;
}
const before = await api("state");
if (before.mode !== "harness") throw new Error("The active bridge is not the Harness plugin.");
if (before.phase === "thinking" || (before.attention && !before.stale))
  throw new Error("An interaction is active. Wait until it finishes before running this check.");
let changed = false;
try {
  if (before.paused) await api("pause", { paused: false });
  await api("attention", {
    version: 1, source: "manual", timestamp: Date.now(), confidence: 1, dwellMs: 0,
    page: { title: "SAGE 接入测试：模型卡" },
    region: { id: "integration-model-card", label: "模型支持的任务", excerpt: "模型卡写明：输入为英文文本，输出为正面或负面情感标签。示例输入是一句英文电影评论。模型不接受图片。" },
  });
  changed = true;
  const start = Date.now();
  const result = await api("guide", { question: "我能把一张图片交给它吗？给我一个下一步。" });
  if (!result.reply || result.model === "offline-demo") throw new Error("No real model answer.");
  const report = {
    checkedAt: new Date().toISOString(), mode: result.mode, model: result.model,
    elapsedMs: Date.now() - start, source: result.attention.source,
    reply: result.reply, usage: result.usage, passed: true,
  };
  await mkdir(join(root, "verification"), { recursive: true });
  await writeFile(join(root, "verification", "live-model.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
  if (process.argv.includes("--capture")) await new Promise((resolve, reject) => {
    const child = spawn(join(root, "native", "SageCompanion.exe"), ["--capture"], {
      cwd: root, windowsHide: true, stdio: "ignore",
      env: { ...process.env, SAGE_AOI_ORIGIN: bridge.origin, SAGE_AOI_TOKEN: bridge.token, SAGE_AOI_ROOT: root },
    });
    const timer = setTimeout(() => { child.kill(); reject(new Error("Native capture timed out.")); }, 15000);
    child.once("error", e => { clearTimeout(timer); reject(e); });
    child.once("exit", code => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error(`Native exit ${code}`)); });
  });
} finally {
  if (changed) {
    await api("pause", { paused: true });
    if (!before.paused) await api("pause", { paused: false });
  }
}
