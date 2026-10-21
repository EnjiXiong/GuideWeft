import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdir, writeFile, rm } from "node:fs/promises";
import { createController } from "../lib/controller.mjs";
import { startServer } from "../lib/server.mjs";
import { desktopLauncher } from "../lib/desktop.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const controller = createController({
  mode: "demo",
  guide: async a => ({
    text: `【离线演示，未调用模型】你选择了“${a.region.label}”。这个模式用于检查关注区域和桌面角色是否同步。实际指导请启用 Harness 插件。`,
    model: "offline-demo",
  }),
});
let desktop;
const bridge = await startServer({ controller, root, onOpenDesktop: async () => desktop.open() });
desktop = desktopLauncher(root, bridge);
await mkdir(join(root, ".runtime"), { recursive: true });
await writeFile(join(root, ".runtime", "bridge.json"),
  JSON.stringify({ origin: bridge.origin, token: bridge.token, pid: process.pid }), { mode: 0o600 });
if (process.platform === "win32" && !process.argv.includes("--no-desktop")) desktop.open();
console.log(`Offline AOI demo listening at ${bridge.origin}. Connection details are in .runtime/bridge.json.`);
async function close() {
  desktop.close();
  await bridge.close();
  await rm(join(root, ".runtime", "bridge.json"), { force: true });
}
process.once("SIGINT", async () => { await close(); process.exit(0); });
process.once("SIGTERM", async () => { await close(); process.exit(0); });
