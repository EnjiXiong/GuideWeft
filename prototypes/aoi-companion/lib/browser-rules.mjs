export function webUrl(value) {
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw new Error("只支持普通 HTTP/HTTPS 网页。请在浏览器选择网页标签页。");
  return url;
}
export function isSearch(meta, url) {
  const host = new URL(url).hostname;
  const engine = /(^|\.)(bing\.com|google\.com|google\.com\.hk|google\.com\.sg|baidu\.com|duckduckgo\.com)$/.test(host);
  return engine && meta.formMethod === "get" && !!meta.formAction && new URL(meta.formAction).origin === new URL(url).origin
    && (/^(q|wd|query|text)$/i.test(meta.name || "") || /search|搜索|搜一下|搜尋/i.test(meta.label || "") || meta.role === "searchbox");
}
const SENSITIVE = /password|one-time-code|cc-number|cc-csc|密码|验证码|api.?key|access.?token|secret/i;
const CONSEQUENTIAL = /logout|sign.?out|delete|remove|purchase|payment|pay\b|checkout|unsubscribe|授权|注销|退出登录|删除|付款|支付|购买|提交|批准|报销/i;

export function actionPolicy(kind, meta, pageUrl) {
  if (meta.disabled || meta.readOnly) throw new Error("该控件当前不可操作。");
  if (SENSITIVE.test([meta.type, meta.autocomplete, meta.name, meta.label].join(" ")))
    throw new Error("请自行处理密码、验证码或凭据输入，再重新委托。");
  if (kind === "fill") {
    if (!["INPUT", "TEXTAREA"].includes(meta.tag) || !["text", "search", "email", "url", "tel", "textarea"].includes(meta.type))
      throw new Error("这不是受支持的普通文本输入框。");
    return { approval: !isSearch(meta, pageUrl), operation: "fill" };
  }
  if (meta.tag === "A" && meta.href) {
    const url = webUrl(meta.href);
    if (meta.download) throw new Error("下载请由用户手动发起。");
    return { approval: CONSEQUENTIAL.test(meta.label + " " + url.pathname), operation: "navigate", url: url.href };
  }
  return { approval: !isSearch(meta, pageUrl), operation: "click" };
}
