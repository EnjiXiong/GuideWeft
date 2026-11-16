import {JSON_BODY_MAX,TASK_START_BODY_MAX} from './input-limits.mjs';
import http from "node:http";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { InputError,validateGoal } from "./attention.mjs";
import {MAX_SPEECH_BODY} from './speech.mjs';

const STATIC = {
  "/": ["web/index.html", "text/html; charset=utf-8"],
  "/app.js": ["web/app.js", "text/javascript; charset=utf-8"],
  "/style.css": ["web/style.css", "text/css; charset=utf-8"],
  "/idle-front.png": ["assets/idle-front.png", "image/png"],
};

export async function startServer({ controller, executor, browser, vision, taskFlow, speech, root, port = 0, onOpenDesktop = async () => {}, onCloseDesktop = async () => {}, onOpenVision = async () => {} }) {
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
      if (req.method === 'GET' && path.startsWith('/vision/')) {
        const relative=path.slice('/vision/'.length)||'index.html';
        // Serve only a build manifest, never arbitrary files under the plugin root.
        const manifest=JSON.parse(await readFile(join(root,'vision-assets','asset-manifest.json'),'utf8'));
        if(!Object.hasOwn(manifest,relative))return send(404,{error:'NOT_FOUND'});
        res.setHeader('Permissions-Policy','camera=(self), microphone=()');
        res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; worker-src 'self' blob:; connect-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
        res.writeHead(200,{'Content-Type':manifest[relative]});res.end(await readFile(join(root,'vision-assets',relative)));return;
      }
      if (req.method === "GET" && Object.hasOwn(STATIC, path)) {
        const [file, type] = STATIC[path];
        res.writeHead(200, { "Content-Type": type });
        res.end(await readFile(join(root, file)));
        return;
      }
      if (!authorized(req)) throw new InputError("本地连接已失效，请重新打开实验页。", "UNAUTHORIZED", 401);
      if (req.method === "GET" && path === "/api/state") return send(200, { ...controller.state(), execution: executor?.state() || null, browser: browser?.state() || null, vision: vision?.state() || null, taskFlow:taskFlow?.state()||null, speech:speech?.state()||null });
      if (req.method !== "POST") return send(404, { error: "NOT_FOUND" });
      if (!(req.headers["content-type"] || "").startsWith("application/json"))
        throw new InputError("需要 JSON 请求。");
      const chunks = []; let bytes = 0;
      const limit=path==='/api/speech/transcribe'?MAX_SPEECH_BODY:path==='/api/task/start'?TASK_START_BODY_MAX:JSON_BODY_MAX;
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > limit) throw new InputError(path==='/api/task/start'?"任务内容过长，请缩短目标、网址或指南后重试；当前任务未更改。":"请求过大。", "TOO_LARGE", 413);
        chunks.push(chunk);
      }
      let body;
      try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
      catch { throw new InputError("JSON 格式错误。"); }
      if(!body||typeof body!=='object'||Array.isArray(body))throw new InputError('需要 JSON 对象。');
      if(path==='/api/speech/prepare'&&speech)return send(200,await speech.prepare());
      if(path==='/api/speech/begin'&&speech)return send(200,speech.begin(body));
      if(path==='/api/speech/stop'&&speech)return send(200,speech.stop(body.id));
      if(path==='/api/speech/speak'&&speech)return send(200,speech.speak(body));
      if(path==='/api/speech/reference/clear'&&speech)return send(200,speech.clearReference());
      if(path==='/api/speech/transcribe'&&speech){
        const abort=new AbortController();
        const disconnected=()=>{if(!res.writableEnded)abort.abort();};
        res.once('close',disconnected);
        try{return send(200,await speech.transcribe(body,abort.signal));}
        finally{res.off('close',disconnected);}
      }
      let validatedGoal;
      if(path==='/api/goal'){
        if(!body||typeof body.goal!=='string')throw new InputError('当前目标必须是文本；留空可清除。');
        validatedGoal=validateGoal(body.goal);
      }
      if(['/api/task/start','/api/task/stop','/api/task/reset','/api/task/progress','/api/task/open',
        '/api/task/refresh','/api/task/message','/api/task/review','/api/task/review/dismiss','/api/goal','/api/execution/start','/api/execution/stop','/api/desktop/close'].includes(path)
        ||(path==='/api/pause'&&body.paused===true))speech?.stop();
      if(path==='/api/task/start'&&taskFlow)return send(200,await taskFlow.start(body));
      if(path==='/api/task/message'&&taskFlow)return send(200,await taskFlow.message(body));
      if(path==='/api/task/heatmap'&&taskFlow)return send(200,await taskFlow.heatmap());
      if(path==='/api/task/review'&&taskFlow)return send(200,await taskFlow.review(body));
      if(path==='/api/task/review/locate'&&taskFlow)return send(200,await taskFlow.reviewLocate(body));
      if(path==='/api/task/review/dismiss'&&taskFlow)return send(200,await taskFlow.reviewDismiss(body));
      if(path==='/api/task/shortcut'&&taskFlow)return send(200,await taskFlow.shortcut(body,()=>speech?.stop()));
      if(path==='/api/task/refresh'&&taskFlow)return send(200,await taskFlow.refresh(body.question));
      if(path==='/api/task/locate'&&taskFlow)return send(200,await taskFlow.locate(body));
      if(path==='/api/task/open'&&taskFlow)return send(200,await taskFlow.open(body));
      if(path==='/api/task/progress'&&taskFlow)return send(200,await taskFlow.progress(body));
      if(path==='/api/task/dismiss'&&taskFlow)return send(200,await taskFlow.dismiss());
      if(path==='/api/task/stop'&&taskFlow){executor?.stop();return send(200,taskFlow.stop());}
      if(path==='/api/task/reset'&&taskFlow){taskFlow.reset();return send(200,controller.goal(''));}
      if(path==='/api/vision/open' && vision){await onOpenVision();return send(200,vision.state());}
      if(path==='/api/vision/start' && vision)return send(200,vision.start());
      if(path==='/api/vision/report' && vision)return send(200,vision.report(body));
      if(path==='/api/vision/heartbeat' && vision)return send(200,vision.heartbeat(body));
      if(path==='/api/vision/source' && vision)return send(200,vision.select(body.source));
      if(path==='/api/vision/stop' && vision)return send(200,vision.stop());
      if(path==='/api/vision/context' && vision)return send(200,await vision.context(body));
      if(path==='/api/vision/calibration' && vision)return send(200,await vision.calibrate(body));
      if(path==='/api/vision/target' && vision)return send(200,await vision.target(body));
      if(path==='/api/vision/coverage/calibration' && vision)return send(200,await vision.calibrateCoverage(body));
      if(path==='/api/vision/coverage/sample' && vision)return send(200,await vision.coverageSample(body));
      if(path==='/api/vision/sample' && vision)return send(200,await vision.sample(body));
      if (path === "/api/browser/open" && browser) return send(200, await browser.open(body));
      if (path === "/api/browser/overview" && browser) return send(200, await browser.overview());
      if(path==='/api/browser/inspection'&&browser){
        if(Object.keys(body).length||new URL(req.url,origin).search)throw new InputError('只读检查不接受页面、脚本或操作参数。');
        const abort=new AbortController();
        const disconnected=()=>{if(!res.writableEnded)abort.abort();};
        res.once('close',disconnected);
        try{return send(200,await browser.inspection({signal:abort.signal}));}
        finally{res.off('close',disconnected);}
      }
      if (path === "/api/execution/start" && executor) return send(200, executor.start(body));
      if (path === "/api/execution/resume" && executor) return send(200, executor.resume(body));
      if (path === "/api/execution/stop" && executor) {taskFlow?.stop();return send(200, executor.stop());}
      if (path === "/api/execution/decision" && executor) return send(200, executor.decide(body));
      if (path === "/api/attention") {
        if(body.adapter==='webeyetrack')throw new InputError('注视输入必须经过页面绑定校验。','VISION_ROUTE',409);
        return send(200, controller.attention(body));
      }
      if (path === "/api/clear") return send(200, controller.clear(body));
      if (path === "/api/automatic") return send(200, controller.automatic(body.enabled));
      if (path === "/api/help-mode") { executor?.stop(); return send(200,controller.helpMode(body.mode)); }
      if (path === "/api/goal") { taskFlow?.reset();executor?.stop(); return send(200, controller.goal(validatedGoal)); }
      if (path === "/api/compose") return send(200, controller.compose(body.active));
      if (path === "/api/progress") {const result=controller.progress(body);if(body.action==="reset")taskFlow?.reset();else taskFlow?.invalidate();return send(200,result);}
      if (path === "/api/clarification") return send(200, await (taskFlow?.state().active?taskFlow.clarify(body):controller.clarify(body)));
      if (path === "/api/guide") return send(200, await controller.ask(body));
      if (path === "/api/pause") { if (body.paused === true) {taskFlow?.stop();executor?.stop();vision?.stop();} return send(200, controller.pause(body.paused)); }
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
      speech?.close();
      taskFlow?.close();await executor?.close();
      vision?.close();
      controller.close();
      await new Promise(resolve => { server.close(resolve); server.closeAllConnections(); });
    },
  };
}
