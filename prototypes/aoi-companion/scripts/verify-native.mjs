import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { createController } from "../lib/controller.mjs";
import { startServer } from "../lib/server.mjs";

if (process.platform !== "win32") throw new Error("Run with Windows Node.");
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const controller = createController({
  mode: "demo",
  guide: async () => ({ text: "【离线演示】这里介绍模型支持的任务。可以先确认它是否接受你的输入，再查看最短的运行示例。", model: "offline-demo" }),
});
controller.attention({
  version: 1, source: "pointer", adapter: "windows-uia", timestamp: Date.now(), confidence: .9, dwellMs: 1000,
  page: { title: "模型使用示例" }, region: { id: "smoke-overview", label: "了解模型", excerpt: "先确认任务类型、输入输出和适用场景。" },
});
await controller.ask({});
controller.clear({ adapter: "windows-uia" });
if (!controller.state().replyHistorical || !controller.state().reply) throw new Error("The completed reply must remain after the pointer leaves.");
const bridge = await startServer({ controller, root });
try {
  await new Promise((resolve, reject) => {
    const child = spawn(join(root, "native", "SageCompanion.exe"), ["--capture"], {
      cwd: root, stdio: "ignore", windowsHide: true,
      env: { ...process.env, SAGE_AOI_ORIGIN: bridge.origin, SAGE_AOI_TOKEN: bridge.token, SAGE_AOI_ROOT: root },
    });
    const timer = setTimeout(() => { child.kill(); reject(new Error("Native window capture timed out.")); }, 15000);
    child.once("error", e => { clearTimeout(timer); reject(e); });
    child.once("exit", code => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error(`Native exit ${code}`)); });
  });
  const capture = JSON.parse((await readFile(join(root, "verification", "native-capture.json"), "utf8")).replace(/^\uFEFF/, ""));
  if (!capture.rendered || !capture.assetLoaded || !capture.connected) throw new Error("Native smoke check failed.");
  console.log(JSON.stringify(capture));
} finally { await bridge.close(); }
