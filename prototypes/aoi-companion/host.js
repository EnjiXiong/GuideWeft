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

export const name = "sage-aoi-companion";
export const inject = ["llm", "agentDefaultModel", "sessions", "connection"];
const root = dirname(fileURLToPath(import.meta.url));

export async function apply(ctx) {
  let desktop, bridge, control;
  const controller = createController({
    async guide(attention, question, signal, context) {
      const prior = await readFile(join(root, "prompts", "guidance.txt"), "utf8").catch(error => {
        if (error.code === "ENOENT") return SYSTEM_PROMPT;
        throw error;
      });
      const route = ctx.agentDefaultModel.currentSelection();
      if (!/deepseek/i.test(route.provider))
        throw new InputError("请先在 Harness 中选择 DeepSeek 作为默认模型。", "MODEL_SELECTION", 409);
      const call = await ctx.llm.prepareCall({ ...route, maxTokens: 240 }, signal, (controls, model) => ({
        ...controls,
        ...(model.reasoning?.efforts?.[0] ? { reasoningEffort: model.reasoning.efforts[0].id } : {}),
      }));
      // Only the selected region for this guidance call enters the session, never raw pointer samples.
      const session = ctx.sessions.create(`sage-aoi-${randomUUID()}`, { meta: { cwd: root } });
      session.append("system/message", {
        message: message("system", [{ type: "text", text: prior }], { kind: "system-prompt" }),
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
      return {
        text: result.text, model: route.model, usage: result.usage,
      };
    },
  });
  ctx.effect(() => async () => {
    desktop?.close();
    if (bridge) await bridge.close();
    await rm(join(root, ".runtime", "bridge.json"), { force: true });
  });
  bridge = await startServer({ controller, root, onOpenDesktop: async () => control("open"), onCloseDesktop: async () => control("close") });
  desktop = desktopLauncher(root, bridge, () => controller.pause(true));
  control = characterControls(controller, desktop);
  // Authenticated Harness RPC; no loopback token or model credential is sent to the client.
  registerCharacterRoute(ctx.connection, control);
  await mkdir(join(root, ".runtime"), { recursive: true });
  await writeFile(join(root, ".runtime", "bridge.json"),
    JSON.stringify({ origin: bridge.origin, token: bridge.token, pid: process.pid }), { mode: 0o600 });
  if (process.platform === "win32") desktop.open();
  ctx.logger.info("SAGE AOI Companion started. Use the desktop companion to open the attention lab.");
}
