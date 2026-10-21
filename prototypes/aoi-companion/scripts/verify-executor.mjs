// Protocol and action verification on an owned local fixture, never a personal browser profile.
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createInterface } from "node:readline";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
if (process.platform !== "win32") throw new Error("Run with Windows Node.");
const root = dirname(dirname(fileURLToPath(import.meta.url)));
const upstream = join(root, ".runtime", "browser-control", "node_modules", "@playwright", "mcp");
assert.equal(JSON.parse(await readFile(join(upstream, "package.json"))).version, "0.0.80");
const output = await mkdtemp(join(tmpdir(), "sage-executor-"));
async function connect(args) {
  const child = spawn(process.execPath, [join(upstream, "cli.js"), ...args], { stdio: ["pipe", "pipe", "pipe"], windowsHide: true, cwd: output });
  let id = 0; const pending = new Map();
  child.stderr.resume();
  const lines = createInterface({ input: child.stdout });
  lines.on("line", line => {
    let value; try { value = JSON.parse(line); } catch { return; }
    const request = pending.get(value.id);
    if (request) { pending.delete(value.id); clearTimeout(request.timer); value.error ? request.reject(new Error(JSON.stringify(value.error))) : request.resolve(value.result); }
  });
  const fail = () => { for (const p of pending.values()) { clearTimeout(p.timer); p.reject(new Error("MCP server exited")); } pending.clear(); };
  child.once("exit", fail); child.once("error", fail);
  const request = (method, params) => new Promise((resolve, reject) => {
    const key = ++id;
    const timer = setTimeout(() => { pending.delete(key); reject(new Error(`${method} timed out`)); }, 45000);
    pending.set(key, { resolve, reject, timer });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: key, method, params }) + "\n");
  });
  async function close() {
    child.stdin.end(); lines.close();
    if (child.exitCode === null) await new Promise(resolve => {
      const timer = setTimeout(() => child.kill(), 5000);
      child.once("exit", () => { clearTimeout(timer); resolve(); });
    });
    fail();
  }
  try {
    await request("initialize", { protocolVersion: "2024-11-05", capabilities: {}, clientInfo: { name: "sage-owned-fixture-check", version: "0.2.0" } });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }) + "\n");
    return { request, close, async tool(name, args = {}) {
      const result = await request("tools/call", { name, arguments: args });
      assert.ok(!result.isError, JSON.stringify(result));
      return (result.content || []).filter(x => x.type === "text").map(x => x.text).join("\n");
    } };
  } catch (error) { await close(); throw error; }
}
const server = createServer((req, res) => {
  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(`<!doctype html><title>SAGE owned execution fixture</title><h1>Newcomer practice portal</h1><button onclick="document.querySelector('section').hidden=false">Start a practice draft</button><section hidden><h2>Practice draft</h2><label>Draft title <input aria-label="Draft title" oninput="document.querySelector('output').textContent='Draft title: '+this.value"></label><output></output><button disabled>Submit (disabled in fixture)</button></section>`);
});
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
let client;
try {
  // Extension handshake/listing must work without a browser connection or approval token.
  client = await connect(["--extension", "--image-responses", "omit", "--codegen", "none"]);
  const tools = (await client.request("tools/list", {})).tools;
  for (const name of ["browser_snapshot", "browser_click", "browser_fill_form"]) assert.ok(tools.some(t => t.name === name));
  await client.close(); client = null;
  client = await connect(["--headless", "--isolated", "--executable-path", "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "--image-responses", "omit", "--codegen", "none", "--output-dir", output, "--timeout-action", "3000", "--timeout-navigation", "15000"]);
  await client.tool("browser_navigate", { url: `http://127.0.0.1:${server.address().port}` });
  const before = await client.tool("browser_snapshot");
  const button = before.match(/button "Start a practice draft" \[ref=([^\]]+)\]/)?.[1];
  assert.ok(button, before);
  await client.tool("browser_click", { element: "Start a practice draft", target: button });
  const afterClick = await client.tool("browser_snapshot");
  assert.match(afterClick, /heading "Practice draft"/);
  const input = afterClick.match(/textbox "Draft title" \[ref=([^\]]+)\]/)?.[1];
  assert.ok(input, afterClick);
  await client.tool("browser_fill_form", { fields: [{ name: "Draft title", type: "textbox", target: input, value: "SAGE fixture only" }] });
  const afterFill = await client.tool("browser_snapshot");
  assert.match(afterFill, /Draft title: SAGE fixture only/);
  await client.tool("browser_close");
  const report = { checkedAt: new Date().toISOString(), package: "@playwright/mcp@0.0.80", passed: true,
    extensionProtocolAndToolDiscovery: true, isolatedReadClickReadFillRead: true,
    existingUserTabConnected: false, deepSeekToolLoopTested: false, actualBusinessPageModified: false,
    note: "Extension connection to an existing user tab still requires browser installation and tab selection. Fixture actions used explicit scripted calls, not model decisions." };
  await mkdir(join(root, "verification"), { recursive: true });
  await writeFile(join(root, "verification", "browser-executor.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} finally {
  if (client) await client.close();
  await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
  await rm(output, { recursive: true, force: true });
}
