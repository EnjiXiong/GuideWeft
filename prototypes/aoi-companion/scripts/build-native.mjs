import { spawnSync } from "node:child_process";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
if (process.platform !== "win32") throw new Error("Run this script with Windows Node.js.");
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const framework = join(process.env.WINDIR, "Microsoft.NET", "Framework64", "v4.0.30319");
const compiler = join(framework, "csc.exe");
if (!existsSync(compiler)) throw new Error("The Windows .NET Framework compiler is unavailable.");
const references = [
  "System.dll", "System.Core.dll", "System.Net.Http.dll", "System.Web.Extensions.dll",
  "System.Xaml.dll", "WPF/WindowsBase.dll", "WPF/PresentationCore.dll", "WPF/PresentationFramework.dll",
  "WPF/UIAutomationClient.dll", "WPF/UIAutomationTypes.dll",
].map(p => `/reference:${join(framework, p)}`);
const result = spawnSync(compiler, [
  "/nologo", "/utf8output", "/target:winexe", "/optimize+", "/platform:anycpu", "/codepage:65001",
  `/out:${join(root, "native", "SageCompanion.exe")}`,
  `/win32manifest:${join(root, "native", "app.manifest")}`,
  ...references, join(root, "native", "Companion.cs"), join(root, "native", "BrowserReader.cs"),
], { encoding: "utf8" });
if (result.stdout) process.stdout.write(result.stdout);
if (result.stderr) process.stderr.write(result.stderr);
if (result.error) throw result.error;
if (result.status) process.exit(result.status);
console.log("Built native/SageCompanion.exe with the Windows .NET Framework.");
