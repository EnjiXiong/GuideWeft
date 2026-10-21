import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

export function desktopLauncher(root, bridge, onClosed = () => {}) {
  let child;
  return {
    open() {
      if (process.platform !== "win32") throw new Error("The native companion requires Windows.");
      if (child && child.exitCode === null) return;
      const exe = join(root, "native", "SageCompanion.exe");
      if (!existsSync(exe)) throw new Error("Build native/SageCompanion.exe first.");
      child = spawn(exe, [], {
        cwd: root, stdio: "ignore", windowsHide: true,
        env: { ...process.env, SAGE_AOI_ORIGIN: bridge.origin, SAGE_AOI_TOKEN: bridge.token, SAGE_AOI_ROOT: root },
      });
      const owned = child;
      child.on("error", () => { if (child === owned) { child = undefined; onClosed(); } });
      child.once("exit", () => { if (child === owned) { child = undefined; onClosed(); } });
    },
    isOpen() { return !!child && child.exitCode === null && !child.killed; },
    close() { if (child && child.exitCode === null) child.kill(); child = undefined; },
  };
}
