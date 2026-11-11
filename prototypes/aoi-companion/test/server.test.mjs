import test from "node:test";
import assert from "node:assert/strict";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import http from "node:http";
import { startServer } from "../lib/server.mjs";
import { createController } from "../lib/controller.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
test("loopback bridge authenticates, rejects web origins, and completes AOI → guidance", async () => {
  let calls = 0;
  const controller = createController({ guide: async a => { calls++; return { text: `说明：${a.region.label}`, model: "test" }; } });
  const bridge = await startServer({ controller, root });
  const headers = { "X-Sage-Token": bridge.token, "Content-Type": "application/json" };
  try {
    assert.equal((await fetch(bridge.origin + "/api/state")).status, 401);
    assert.equal((await fetch(bridge.origin + "/api/state", { headers: { ...headers, Origin: "https://example.org" } })).status, 403);
    const badHost = await new Promise((resolve, reject) => {
      // fetch controls Host itself; use a raw HTTP request to exercise DNS-rebinding rejection.
      const request = http.get(bridge.origin + "/api/state",
        { headers: { ...headers, Host: "evil.invalid" } },
        response => { response.resume(); response.on("end", () => resolve(response.statusCode)); });
      request.on("error", reject);
    });
    assert.equal(badHost, 403);
    assert.equal((await fetch(bridge.origin + "/api/attention", { method: "POST", headers, body: "{" })).status, 400);
    assert.equal((await fetch(bridge.origin + "/api/attention", { method: "POST", headers, body: "x".repeat(17000) })).status, 413);
    const a = {
      version: 1, source: "manual", timestamp: Date.now(), confidence: 1, dwellMs: 0,
      page: { title: "测试页面" }, region: { id: "a", label: "模型任务", excerpt: "用于文本分类。" },
    };
    const selected = await fetch(bridge.origin + "/api/attention", { method: "POST", headers, body: JSON.stringify(a) });
    assert.equal(selected.status, 200);
    assert.equal(calls, 0, "attention alone must never spend model tokens");
    const response = await fetch(bridge.origin + "/api/guide", { method: "POST", headers, body: JSON.stringify({ question: "下一步？" }) });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).reply, "说明：模型任务");
    assert.equal(calls, 1);
    const asset = await fetch(bridge.origin + "/idle-front.png");
    assert.equal(asset.headers.get("content-type"), "image/png");
    const page = await fetch(bridge.origin + "/");
    assert.match(page.headers.get("content-security-policy"), /frame-ancestors 'none'/);
    assert.ok(!(await page.text()).includes(bridge.token));
  } finally { await bridge.close(); }
});


test('private browser inspection is authenticated, parameter-free and never calls a model',async()=>{
 let reads=0,modelCalls=0;
 const controller=createController({guide:async()=>{modelCalls++;return {text:'not used'};}});
 const result={pageURL:'https://example.org/current',route:'/current',controls:[{label:'Add matter',tag:'button',onclick:'addItem()'}]};
 const browser={inspection:async options=>{assert.ok(options.signal instanceof AbortSignal);assert.deepEqual(Object.keys(options),['signal']);reads++;return result;}};
 const bridge=await startServer({controller,browser,root});
 const headers={'X-Sage-Token':bridge.token,'Content-Type':'application/json'};
 const post=(body,extra={})=>fetch(bridge.origin+'/api/browser/inspection',{method:'POST',headers,...extra,body:JSON.stringify(body)});
 try{
  assert.equal((await post({},{headers:{'Content-Type':'application/json'}})).status,401);
  assert.equal((await post({},{headers:{...headers,Origin:'https://unrelated.example'}})).status,403);
  assert.equal((await fetch(bridge.origin+'/api/browser/inspection',{headers})).status,404);
  for(const body of [{pageId:4},{url:'https://other.example'},{selector:'button'},{script:'alert(1)'},{operation:'click'},{limit:1}])assert.equal((await post(body)).status,400);
  assert.equal((await fetch(bridge.origin+'/api/browser/inspection?pageId=4',{method:'POST',headers,body:'{}'})).status,400);
  assert.equal(reads,0);const response=await post({});assert.equal(response.status,200);
  assert.deepEqual(await response.json(),result);assert.equal(response.headers.get('cache-control'),'no-store');
  assert.equal(reads,1);assert.equal(modelCalls,0);
 }finally{await bridge.close();}
});
