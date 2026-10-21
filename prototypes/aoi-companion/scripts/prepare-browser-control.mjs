// Prepare an optional local Harness bundle. This does not install or activate it.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdir, readFile, writeFile, copyFile } from "node:fs/promises";
if (process.platform !== "win32") throw new Error("Run with Windows Node so the generated command can run in Windows Harness.");
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const target = join(root, ".runtime", "browser-control"), version = "0.0.80";
const upstream = join(target, "node_modules", "@playwright", "mcp");
let installed;
try { installed = JSON.parse(await readFile(join(upstream, "package.json"), "utf8")); }
catch { throw new Error(`First run: npm install --prefix .runtime/browser-control --no-save --ignore-scripts @playwright/mcp@${version}`); }
if (installed.version !== version) throw new Error(`Expected @playwright/mcp@${version}; do not silently use another version.`);
await mkdir(join(target, "locale"), { recursive: true });
await writeFile(join(target, "package.json"), JSON.stringify({
  name: "@sage-web/browser-control", version: "0.1.0", private: true, type: "module",
  description: "Optional browser execution for explicitly delegated SAGE tasks, through Playwright's tab-selection extension.",
  exports: { "./locale/*.json": "./locale/*.json", "./icon": "./icon.svg" },
  files: ["cordis.patch.yml", "locale/", "icon.svg"],
  dependencies: { "@playwright/mcp": version },
  dsh: { bundle: { patch: "./cordis.patch.yml" } },
}, null, 2));
// JSON is valid YAML. Machine-specific paths stay in ignored local runtime data.
await writeFile(join(target, "cordis.patch.yml"), JSON.stringify([{ insert: [{
  id: "sage-browser-control", name: "@deepseek-ai/dsh-mcp-client",
  config: { serverName: "sage-browser", transport: "stdio", command: process.execPath,
    args: [join(upstream, "cli.js"), "--extension", "--image-responses", "omit", "--codegen", "none",
      "--timeout-action", "5000", "--timeout-navigation", "30000", "--output-dir", join(target, "output")],
    cwd: target, toolCallTimeoutMs: 60000, failOnStartupError: true,
    reconnect: { enabled: false },
  },
}] }], null, 2));
await writeFile(join(target, "locale", "zh.json"), JSON.stringify({ meta: {
  title: "SAGE · 浏览器接管（可选）", description: "通过 Playwright 扩展连接用户选定的浏览器标签页，供 Harness 中明确委托的操作使用。",
} }, null, 2));
await writeFile(join(target, "locale", "en.json"), JSON.stringify({ meta: {
  title: "SAGE · Browser control (optional)", description: "Connects a user-selected browser tab through Playwright for explicitly delegated Harness tasks.",
} }, null, 2));
await copyFile(join(root, "icon.svg"), join(target, "icon.svg"));
console.log("Prepared optional browser-control bundle. Active profile unchanged. Install with manage-plugin.mjs add-browser after exiting Harness.");
