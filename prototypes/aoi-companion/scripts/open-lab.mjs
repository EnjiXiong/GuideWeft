import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const bridge = JSON.parse(await readFile(join(root, ".runtime", "bridge.json"), "utf8"));
const url = `${bridge.origin}/#${bridge.token}`;
if (process.platform !== "win32") {
  console.log("Use the URL in .runtime/bridge.json from the same host, or open the lab from the native companion.");
} else {
  // A controlled loopback URL; no untrusted text enters a command shell.
  const child = spawn("rundll32.exe", ["url.dll,FileProtocolHandler", url], { stdio: "ignore", detached: true });
  child.on("error", e => console.error(e.message)); child.unref();
}
