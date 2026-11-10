const token = location.hash.slice(1) || sessionStorage.getItem("sage-aoi-token") || "";
if (token) sessionStorage.setItem("sage-aoi-token", token);
history.replaceState(null, "", "/");
const $ = id => document.getElementById(id);
let state, hovering, entered = 0, lastPosted = 0, pending = false, localError = "";
const cards = [...document.querySelectorAll("[data-aoi]")];
async function api(path, body) {
  const response = await fetch(`/api/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "X-Sage-Token": token, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}
function render() {
  if (!state) return;
  $("connection").textContent = state.mode === "demo" ? "离线演示 · 未调用模型" : "已连接 Harness";
  $("source").textContent = state.sourceLabel;
  $("target").textContent = state.paused ? "已暂停关注" : state.attention
    ? `${state.stale ? "已过期 · " : ""}${state.attention.region.label}` : "先选一个区域吧";
  $("reply").textContent = state.reply || localError || state.error || (state.phase === "thinking" ? "正在结合当前任务找下一步…"
    : (state.paused ? "恢复后，重新选择区域即可。" : state.attention
      ? "已经收到这个区域的信息。需要时再点“帮我看看”。" : "不着急，我会等你需要帮助时再说话。"));
  $("ask").disabled = !state.ready || pending || state.phase === "thinking";
  $("pause").textContent = state.paused ? "恢复关注" : "暂停关注";
  $("model").textContent = state.mode === "demo" ? "这是交互演示，回复为固定说明。"
    : `${state.model || "DeepSeek"} · 网页自动指导${state.automatic ? "已开启" : "已关闭"}；本页手动提问。`;
  if (state.reply && (localError || state.error)) $("model").textContent = `${localError || state.error} 上条回复已保留。`;
  else if (state.reply && state.phase === "thinking") $("model").textContent = "正在准备新回复；上条回复已保留。";
  for (const card of cards) {
    const selected = !state.paused && !state.stale && state.attention?.region.id === card.dataset.aoi;
    card.classList.toggle("selected", selected);
    card.querySelector(".focus-label").textContent = selected ? "已选中" : "停留以选择";
  }
}
function eventFor(card) {
  const r = card.getBoundingClientRect();
  // Clamp to the currently visible viewport, including partially scrolled cards.
  const x = Math.max(0, Math.min(innerWidth, r.left)), y = Math.max(0, Math.min(innerHeight, r.top));
  return {
    version: 1, source: "pointer", timestamp: Date.now(), confidence: 0.9, dwellMs: Date.now() - entered,
    page: { title: "SAGE 示例：第一次使用一个模型" },
    region: {
      id: card.dataset.aoi, label: card.querySelector("h3").textContent,
      excerpt: card.querySelector("p").textContent,
      rect: { x: x / innerWidth, y: y / innerHeight,
        width: Math.max(0.001, (Math.min(innerWidth, r.right) - x) / innerWidth),
        height: Math.max(0.001, (Math.min(innerHeight, r.bottom) - y) / innerHeight) },
    },
  };
}
for (const card of cards) {
  card.addEventListener("pointerenter", () => { hovering = card; entered = Date.now(); lastPosted = 0; });
  card.addEventListener("pointerleave", () => { if (hovering === card) hovering = null; });
  card.addEventListener("keydown", async e => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    entered = Date.now();
    try { state = await api("attention", { ...eventFor(card), source: "manual", dwellMs: 0, confidence: 1 }); localError = ""; render(); }
    catch (error) { localError = error.message; render(); }
  });
}
let ticking = false;
const ticker = setInterval(async () => {
  if (ticking) return;
  ticking = true;
  try {
    if (!document.hidden && hovering && !state?.paused && Date.now() - entered >= 750 && Date.now() - lastPosted >= 1000) {
      lastPosted = Date.now(); await api("attention", eventFor(hovering)); localError = "";
    }
    state = await api("state"); render();
  } catch (e) { $("connection").textContent = "连接已断开"; $("ask").disabled = true; if (!state?.reply) $("reply").textContent = e.message; }
  finally { ticking = false; }
}, 300);
document.addEventListener("visibilitychange", () => { if (document.hidden) hovering = null; });
window.addEventListener("pagehide", () => clearInterval(ticker));
$("ask").addEventListener("click", async () => {
  const question = $("question").value.trim();
  if (question.length > 1200) {
    localError = "问题最多 1200 个字符（表情可能计作 2 个）。请缩短后重试；原文已保留。";
    render(); $("question").focus(); return;
  }
  if (pending) return;
  pending = true; localError = ""; render();
  try { await api("guide", { question }); state = await api("state"); }
  catch (e) { localError = e.message; }
  finally { pending = false; render(); }
});
$("pause").addEventListener("click", async () => {
  try { state = await api("pause", { paused: !state?.paused }); hovering = null; localError = ""; render(); }
  catch (e) { localError = e.message; render(); }
});
$("desktop").addEventListener("click", async () => {
  try { await api("desktop", {}); localError = ""; }
  catch (e) { localError = e.message; }
  render();
});
$("context-form").addEventListener("submit", async e => {
  e.preventDefault(); hovering = null;
  try {
    state = await api("attention", {
      version: 1, source: "manual", timestamp: Date.now(), confidence: 1, dwellMs: 0,
      page: { title: "用户提供的网页文字" },
      region: { id: crypto.randomUUID(), label: $("region-label").value, excerpt: $("region-text").value },
    });
    localError = ""; render(); $("question").focus();
  } catch (error) { localError = error.message; render(); }
});
