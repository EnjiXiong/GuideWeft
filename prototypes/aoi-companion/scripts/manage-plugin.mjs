// Run with Windows Node. Finds the desktop installation from that bundled runtime,
// or from DSH_DESKTOP_DIR. No personal path is written into the distributable bundle.
import { dirname, join, parse } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import { spawnSync, spawn } from "node:child_process";

if (process.platform !== "win32") throw new Error("Run with Windows Node.js.");
const root = dirname(dirname(fileURLToPath(import.meta.url)));
let install = process.env.DSH_DESKTOP_DIR;
if (!install) {
  let current = dirname(process.execPath);
  while (current !== parse(current).root) {
    if (existsSync(join(current, "DeepSeek Harness.exe"))) { install = current; break; }
    current = dirname(current);
  }
}
if (!install) throw new Error("Use Harness's bundled Node, or set DSH_DESKTOP_DIR to its installation folder.");
const exe = join(install, "DeepSeek Harness.exe");
const cli = join(install, "resources", "app.asar", "dsh", "node_modules", "@deepseek-ai", "dsh-desktop-host", "lib", "cli.js");
const action = process.argv[2] || "add";
if (!["add", "remove", "add-browser", "remove-browser", "list", "help", "start"].includes(action)) throw new Error("Expected add, remove, add-browser, remove-browser, list, help, or start.");
if (action !== "start") {
  const args = ["--expose-internals", cli, "plugin", "--profile", "desktop"];
  if (action === "help") args.push("--help");
  else {
    args.push(action.replace("-browser", ""));
    if (action === "add") args.push(root);
    if (action === "remove") args.push("@sage-web/aoi-companion");
    if (action === "add-browser") {
      const bundle = join(root, ".runtime", "browser-control");
      if (!existsSync(join(bundle, "cordis.patch.yml"))) throw new Error("Run prepare-browser-control.mjs first.");
      args.push(bundle);
    }
    if (action === "remove-browser") args.push("@sage-web/browser-control");
  }
  const result = spawnSync(exe, args, { env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" }, encoding: "utf8", timeout: 120000 });
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error) throw result.error;
  if (result.status) process.exit(result.status);
}
if (action === "start" || process.argv.includes("--start")) {
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(exe, [], { detached: true, stdio: "ignore", env });
  child.on("error", e => console.error(e.message)); child.unref();
  console.log("Started DeepSeek Harness.");
}
