import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { SYSTEM_PROMPT, buildInput, InputError } from "./lib/attention.mjs";
import { message, collectStream } from "./lib/harness-messages.mjs";
import { createController } from "./lib/controller.mjs";
import { startServer } from "./lib/server.mjs";
import { desktopLauncher } from "./lib/desktop.mjs";
import { characterControls } from "./lib/character.mjs";
import { registerCharacterRoute } from "./lib/character-route.mjs";
import * as McpClient from "@deepseek-ai/dsh-mcp-client";
import {createScope} from "@deepseek-ai/dsh-scope";
import { NativeToolExecutor } from "@deepseek-ai/dsh-tool-executor-native";
import { createChromeCarrier } from "./lib/chrome-carrier.mjs";
import { createLinuxExecutor } from "./lib/linux-executor.mjs";
import {STRUCTURED_GUIDANCE_PROMPT, validateGuidance} from "./lib/guidance.mjs";

export const name = "sage-aoi-companion";
export const inject = ["llm", "agentDefaultModel", "sessions", "connection", "agents", "tools", "systemPrompt"];
const root = dirname(fileURLToPath(import.meta.url));

export async function apply(ctx) {
  let desktop, bridge, control, browser, executor;
  const controller = createController({
    async guide(attention, question, signal, context) {
      const prior = await readFile(join(root, "prompts", "guidance.txt"), "utf8").catch(error => {
        if (error.code === "ENOENT") return SYSTEM_PROMPT;
        throw error;
      });
      const route = ctx.agentDefaultModel.currentSelection();
      if (!/deepseek/i.test(route.provider))
        throw new InputError("请先在 Harness 中选择 DeepSeek 作为默认模型。", "MODEL_SELECTION", 409);
      const call = await ctx.llm.prepareCall({ ...route, maxTokens: 1000 }, signal, (controls, model) => ({
        ...controls,
        ...(model.reasoning?.efforts?.[0] ? { reasoningEffort: model.reasoning.efforts[0].id } : {}),
      }));
      // Only the selected region for this guidance call enters the session, never raw pointer samples.
      const session = ctx.sessions.create(`sage-aoi-${randomUUID()}`, { meta: { cwd: root } });
      session.append("system/message", {
        message: message("system", [{ type: "text", text: prior + "\n" + STRUCTURED_GUIDANCE_PROMPT }], { kind: "system-prompt" }),
      }, { surfaceOp: "append" });
      session.append("user/message",
        message("user", [{ type: "text", text: buildInput(attention, question, context) }], { kind: "user" }),
        { surfaceOp: "append" });
      session.append("request/header", { header: { config: call.config }, reason: "initial" });
      await ctx.sessions.flush(session);
      const result = await collectStream(call.stream({
        ...call.config, messages: session.deriveMessages(), sessionId: session.id, signal,
      }));
      const { finish, content } = result;
      session.append("assistant/message", {
        turn: 0, step: 0,
        message: message("assistant", content, { kind: "model", provider: route.provider, model: route.model }),
        stream: result.records,
      }, { surfaceOp: "append" });
      await ctx.sessions.flush(session);
      if (finish.kind === "error" || finish.kind === "aborted")
        throw new InputError(`DeepSeek 未完成请求（${finish.failure?.code || finish.kind}），请检查模型设置。`, "MODEL_ERROR", 502);
      const guidance=validateGuidance(result.text,{selection:attention,decision:context.decision});
      return {text:guidance.summary,guidance,model:route.model,usage:result.usage};
    },
  });
  if (process.platform === "linux") {
    browser = createChromeCarrier(ctx, root, controller, { NativeToolExecutor, McpClient, createScope });
    executor = createLinuxExecutor(ctx, root, browser, controller, { NativeToolExecutor });
  }
  ctx.effect(() => async () => {
    desktop?.close();
    await executor?.close();
    await browser?.dispose();
    if (bridge) await bridge.close();
    await rm(join(root, ".runtime", "bridge.json"), { force: true });
  });
  bridge = await startServer({ controller, executor, browser, root, onOpenDesktop: async () => control("open"), onCloseDesktop: async () => control("close") });
  desktop = desktopLauncher(root, bridge, () => {
    executor?.stop(); controller.pause(true);
    void executor?.close().then(() => browser?.close()).catch(() => {});
  });
  control = characterControls(controller, desktop, executor, browser);
  // Authenticated Harness RPC; no loopback token or model credential is sent to the client.
  registerCharacterRoute(ctx.connection, control);
  await mkdir(join(root, ".runtime"), { recursive: true });
  await writeFile(join(root, ".runtime", "bridge.json"),
    JSON.stringify({ origin: bridge.origin, token: bridge.token, pid: process.pid }), { mode: 0o600 });
  if (process.platform === "win32" || (process.platform === "linux" && process.env.DISPLAY)) {
    try { await desktop.open(); }
    catch (error) { ctx.logger.warn("SAGE character could not open: " + error.message); }
  }
  ctx.logger.info("SAGE companion ready. Open the character from the Harness composer.");
}
