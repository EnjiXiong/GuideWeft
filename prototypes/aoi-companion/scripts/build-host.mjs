// Development build: immutable module filenames avoid stale ESM dependencies during Harness reloads.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { SYSTEM_PROMPT } from "../lib/attention.mjs";
import { EXECUTION_PROMPT } from "../lib/linux-executor.mjs";
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const esbuild = await import("../.runtime/build-tools/node_modules/esbuild/lib/main.js");
const result = await esbuild.build({ absWorkingDir: root, entryPoints: ["host.js"], bundle: true, platform: "node", format: "esm", target: "node22", external: ["@deepseek-ai/*"], write: false, charset: "utf8" });
const code = result.outputFiles[0].text;
const hash = createHash("sha256").update(code).digest("hex").slice(0, 12);
const entry = `host-runtime-${hash}`, file = `${entry}.mjs`;
await writeFile(join(root, file), code);
await mkdir(join(root, "prompts"), { recursive: true });
await writeFile(join(root, "prompts", "guidance.txt"), SYSTEM_PROMPT + "\n", {flag:"wx"}).catch(e=>{if(e.code!=="EEXIST")throw e;});
await writeFile(join(root, "prompts", "execution.txt"), EXECUTION_PROMPT + "\n", {flag:"wx"}).catch(e=>{if(e.code!=="EEXIST")throw e;});
const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
// The package manifest owns the release version; building must not reset it.
for (const name of Object.keys(pkg.exports)) if (name.startsWith("./host-runtime-")) delete pkg.exports[name];
pkg.exports["."] = `./${file}`;
pkg.exports[`./${entry}`] = `./${file}`;
pkg.exports[`./${entry}/locale/*.json`] = "./locale/*.json";
pkg.exports[`./${entry}/icon`] = "./icon.svg";
pkg.files = pkg.files.filter(name => !name.startsWith("host-runtime-"));
pkg.files.push(file); if (!pkg.files.includes("prompts/")) pkg.files.push("prompts/");
if (!pkg.files.includes('vision-assets/')) pkg.files.push('vision-assets/');
pkg.scripts["build:host"] = "node scripts/build-host.mjs";
await writeFile(join(root, "package.json"), JSON.stringify(pkg, null, 2) + "\n");
// Update the Loader entry last, after the complete generation is present.
// Current Harness discovers client faces only for package-root Loader entries.
// The root export still resolves to this immutable Host generation.
await writeFile(join(root, "cordis.patch.yml"), `- insert:\n    - id: sage-aoi-companion\n      name: '@sage-web/aoi-companion'\n      config: {}\n`);
console.log(`Built ${file}. Guidance prior is also editable in prompts/guidance.txt.`);
