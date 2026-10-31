import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import {writeFile} from 'node:fs/promises';

export function desktopLauncher(root, bridge, onClosed = () => {}) {
  let child, opening;
  return {
    async open() {
      if (opening) return opening;
      if (child && child.exitCode === null && !child.killed) return;
      const linux = process.platform === "linux";
      if (!linux && process.platform !== "win32") throw new Error("SAGE supports Linux and Windows.");
      const executable = linux ? "/usr/bin/python3" : join(root, "native", "SageCompanion.exe");
      if (!existsSync(executable)) throw new Error("Build or install the native character first.");
      child = spawn(executable, linux ? [join(root, "native", "companion-linux.py")] : [], {
        cwd: root, stdio: linux ? ["ignore", "pipe", "pipe"] : "ignore", windowsHide: true,
        env: { ...process.env, SAGE_AOI_ORIGIN: bridge.origin, SAGE_AOI_TOKEN: bridge.token, SAGE_AOI_ROOT: root },
      });
      const owned = child;
      const closed = () => { if (child === owned) { child = undefined; onClosed(); } };
      owned.once("exit", closed);
      if (!linux) { owned.once("error", closed); return; }
      opening = new Promise((resolve, reject) => {
        let output = "", settled = false;
        const finish = error => {
          if (settled) return; settled = true; clearTimeout(timer);
          if (error) { owned.kill(); reject(error); } else resolve();
        };
        const timer = setTimeout(() => finish(new Error("GTK character did not become ready within ten seconds.")), 10000);
        owned.stdout.on("data", data => {
          output = (output + data).slice(-4096);
          if (output.includes('"ready": true')) finish();
        });
        // Keep a bounded private diagnostic instead of silently swallowing GTK callback errors.
        let diagnostic='', writing=Promise.resolve();
        owned.stderr.on("data", data => {
          diagnostic=(diagnostic+data.toString()).slice(-8192);
          const snapshot=diagnostic;
          writing=writing.then(()=>writeFile(join(root,'.runtime','native-error-private.log'),snapshot,{mode:0o600})).catch(()=>{});
        });
        owned.once("error", () => { closed(); finish(new Error("Unable to start Python GTK character.")); });
        owned.once("exit", code => finish(new Error(code === 73 ? "A SAGE character is already running." : "GTK character exited before startup. Check python3-gi and python3-cairo.")));
      }).finally(() => { opening = undefined; });
      return opening;
    },
    isOpen() { return !!child && child.exitCode === null && !child.killed; },
    close() { const owned = child; child = undefined; if (owned && owned.exitCode === null) owned.kill(); },
  };
}
