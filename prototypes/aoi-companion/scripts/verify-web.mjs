import assert from "node:assert/strict";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { mkdir, writeFile } from "node:fs/promises";
import { createController } from "../lib/controller.mjs";
import { startServer } from "../lib/server.mjs";

// Optional development tool; the application itself has no Playwright dependency.
const { chromium } = await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE).href);
const root = dirname(dirname(fileURLToPath(import.meta.url)));
let calls = 0;
const controller = createController({
  mode: "demo", cooldownMs: 0,
  guide: async a => { calls++; return { text: `【浏览器检查】所选区域：${a.region.label}。${a.region.excerpt}`, model: "offline-demo" }; },
});
const bridge = await startServer({ controller, root });
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE, headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 1050 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.goto(bridge.url);
  await page.waitForFunction(() => document.querySelector("#connection").textContent.includes("离线演示"));
  await page.locator('[data-aoi="overview"]').hover();
  await page.waitForFunction(() => document.querySelector('[data-aoi="overview"]').classList.contains("selected"));
  assert.equal(calls, 0);
  assert.match(await page.locator("#source").innerText(), /鼠标停留/);
  await page.locator("#ask").click();
  await page.waitForFunction(() => document.querySelector("#reply").textContent.includes("浏览器检查"));
  assert.equal(calls, 1);
  await mkdir(join(root, "verification"), { recursive: true });
  await page.screenshot({ path: join(root, "verification", "attention-lab.png"), fullPage: true });
  await page.locator('[data-aoi="example"]').focus();
  await page.locator('[data-aoi="example"]').press("Enter");
  await page.waitForFunction(() => document.querySelector("#target").textContent === "运行最小示例");
  assert.equal(await page.locator("#source").innerText(), "手动指定");
  await page.locator("#pause").click();
  await page.waitForFunction(() => document.querySelector("#target").textContent === "已暂停关注");
  assert.equal(await page.locator("#ask").isDisabled(), true);
  await page.locator("#pause").click();
  await page.locator("summary").click();
  await page.locator("#region-label").fill("我的网页内容");
  await page.locator("#region-text").fill("只能输入英文文本，不支持图片。");
  await page.locator('#context-form button').click();
  await page.waitForFunction(() => document.querySelector("#target").textContent === "我的网页内容");
  await page.locator("#ask").click();
  await page.waitForFunction(() => document.querySelector("#reply").textContent.includes("只能输入英文文本"));
  assert.equal(calls, 2);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "mobile horizontal overflow");
  assert.deepEqual(errors, []);
  const report = { checkedAt: new Date().toISOString(), pointerDwell: true, noAutomaticModelCall: true,
    request: true, keyboardSelection: true, pause: true, manualContext: true,
    mobileNoOverflow: true, pageErrors: errors, modelCalls: calls, mode: "offline-browser-check" };
  await writeFile(join(root, "verification", "web-check.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
} finally {
  if (browser) await browser.close();
  await bridge.close();
}
