import http from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { InputError } from "./attention.mjs";

const STATIC = {
  "/": ["web/index.html", "text/html; charset=utf-8"],
  "/app.js": ["web/app.js", "text/javascript; charset=utf-8"],
  "/style.css": ["web/style.css", "text/css; charset=utf-8"],
  "/idle-front.png": ["assets/idle-front.png", "image/png"],
};

export async function startServer({ controller, executor, browser, root, port = 0, onOpenDesktop = async () => {}, onCloseDesktop = async () => {} }) {
  const token = randomBytes(32).toString("hex");
  let origin;
  function authorized(req) {
    const supplied = req.headers["x-sage-token"];
    return typeof supplied === "string" && Buffer.byteLength(supplied) === Buffer.byteLength(token)
      && timingSafeEqual(Buffer.from(supplied), Buffer.from(token));
  }
  const server = http.createServer(async (req, res) => {
    const send = (code, body) => {
      res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(body));
    };
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'self'; img-src 'self'; style-src 'self'; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    try {
      if (req.headers.host !== new URL(origin).host || (req.headers.origin && req.headers.origin !== origin))
        throw new InputError("不允许此来源。", "ORIGIN", 403);
      const path = new URL(req.url, origin).pathname;
      if (req.method === "GET" && Object.hasOwn(STATIC, path)) {
        const [file, type] = STATIC[path];
        res.writeHead(200, { "Content-Type": type });
        res.end(await readFile(join(root, file)));
        return;
      }
      if (!authorized(req)) throw new InputError("本地连接已失效，请重新打开实验页。", "UNAUTHORIZED", 401);
      if (req.method === "GET" && path === "/api/state") return send(200, { ...controller.state(), execution: executor?.state() || null, browser: browser?.state() || null });
      if (req.method !== "POST") return send(404, { error: "NOT_FOUND" });
      if (!(req.headers["content-type"] || "").startsWith("application/json"))
        throw new InputError("需要 JSON 请求。");
      const chunks = []; let bytes = 0;
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > 16384) throw new InputError("请求过大。", "TOO_LARGE", 413);
        chunks.push(chunk);
      }
      let body;
      try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
      catch { throw new InputError("JSON 格式错误。"); }
      if (path === "/api/browser/open" && browser) return send(200, await browser.open(body));
      if (path === "/api/browser/overview" && browser) return send(200, await browser.overview());
      if (path === "/api/execution/start" && executor) return send(200, executor.start(body));
      if (path === "/api/execution/resume" && executor) return send(200, executor.resume(body));
      if (path === "/api/execution/stop" && executor) return send(200, executor.stop());
      if (path === "/api/execution/decision" && executor) return send(200, executor.decide(body));
      if (path === "/api/attention") return send(200, controller.attention(body));
      if (path === "/api/clear") return send(200, controller.clear(body));
      if (path === "/api/automatic") return send(200, controller.automatic(body.enabled));
      if (path === "/api/help-mode") { executor?.stop(); return send(200,controller.helpMode(body.mode)); }
      if (path === "/api/goal") { executor?.stop(); return send(200, controller.goal(body.goal)); }
      if (path === "/api/compose") return send(200, controller.compose(body.active));
      if (path === "/api/progress") return send(200, controller.progress(body));
      if (path === "/api/clarification") return send(200, await controller.clarify(body));
      if (path === "/api/guide") return send(200, await controller.ask(body));
      if (path === "/api/pause") { if (body.paused === true) executor?.stop(); return send(200, controller.pause(body.paused)); }
      if (path === "/api/desktop") { await onOpenDesktop(); return send(200, { opened: true }); }
      if (path === "/api/desktop/close") { await onCloseDesktop(); return send(200, { opened: false }); }
      return send(404, { error: "NOT_FOUND" });
    } catch (e) {
      if (!res.headersSent) send(e instanceof InputError ? e.status : 500, {
        error: e instanceof InputError ? e.message : "本地服务发生错误。",
        code: e instanceof InputError ? e.code : "INTERNAL",
      });
      else res.end();
    }
  });
  server.requestTimeout = 50000;
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve);
  });
  origin = `http://127.0.0.1:${server.address().port}`;
  return {
    origin, token, url: `${origin}/#${token}`,
    async close() {
      await executor?.close();
      controller.close();
      await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
    },
  };
}
