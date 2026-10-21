// Exact Fetch routes use Harness's existing authenticated /api carrier in Desktop and Web.
export function registerCharacterRoute(connection, control) {
  return connection.fetch.register({
    path: "/api/sage-character", methods: ["POST"], requestBody: "buffered",
    async fetch(request) {
      let message;
      try { message = await request.json(); } catch { return new Response("invalid JSON", { status: 400 }); }
      if (message?.type !== "client-request" || typeof message.rpcId !== "string" || message.method !== "sage-character")
        return new Response("invalid request", { status: 400 });
      let result;
      try { result = { ok: true, value: await control(message.payload?.action) }; }
      catch { result = { ok: false, error: { code: "sage/character", message: "角色操作未完成，请检查插件状态。", details: {} } }; }
      return Response.json({ type: "server-response", rpcId: message.rpcId, result });
    },
  });
}
