window.__ModuleLoader__.load({
  id: "@sage-web/aoi-companion",
  factory(require) {
    const React = require("react"), h = React.createElement;
    const NS = "sage-character";
    return {
      inject: ["slots", "locale", "connection"],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, {
          zh: { name: "大肥鱼", open: "打开角色", close: "结束角色", stop: "停止网页操作", running: "已开启", stopped: "已结束", error: "操作未完成，请检查 SAGE 插件是否启用。", opening: "正在处理…",vision:'视觉输入',visionOpen:'打开视觉设置',visionStop:'停止视觉',pointer:'鼠标模拟',gaze:'注视候选' },
          en: { name: "SAGE", open: "Open character", close: "End character", stop: "Stop web task", running: "Running", stopped: "Stopped", error: "Could not complete the action. Check that SAGE is enabled.", opening: "Working…",vision:'Vision input',visionOpen:'Open vision settings',visionStop:'Stop vision',pointer:'Pointer simulation',gaze:'Gaze candidate' },
        }));
        function CharacterControls() {
          React.useSyncExternalStore(cb => ctx.locale.subscribe(cb), () => ctx.locale.getSnapshot());
          const t = ctx.locale.bind(NS);
          const [status, setStatus] = React.useState(null), [busy, setBusy] = React.useState(false), [failed, setFailed] = React.useState(false);
          const abort = React.useRef();
          async function call(action) {
            abort.current?.abort(); const request = new AbortController(); abort.current = request;
            if (action !== "status") setBusy(true);
            try {
              const result = await ctx.connection.rpc.call("/api", "sage-character", { action }, request.signal);
              if (!result.ok) throw new Error("character operation failed");
              if (!request.signal.aborted) { setStatus(result.value); setFailed(false); }
            } catch { if (!request.signal.aborted) setFailed(true); }
            finally { if (!request.signal.aborted) setBusy(false); if (abort.current === request) abort.current = undefined; }
          }
          React.useEffect(() => {
            void call("status");
            const refresh = () => { if (!abort.current || abort.current.signal.aborted) void call("status"); };
            window.addEventListener("focus", refresh);
            const timer=setInterval(refresh,2000);
            return () => {clearInterval(timer); abort.current?.abort(); window.removeEventListener("focus", refresh); };
          }, []);
          return h("div", { className: "sage-character-controls", role: "group", "aria-label": t("name") },
            h("style", null, ".sage-character-controls{position:fixed;right:18px;top:16px;z-index:40;background:var(--dsw-alias-background-primary,#f4f7fc);border:1px solid var(--dsw-alias-border-l2,#ccd6e3);border-radius:10px;padding:8px;box-shadow:0 3px 14px #0001;display:flex;align-items:center;gap:6px;font:inherit;font-size:12px;color:var(--dsw-alias-label-secondary)}.sage-character-controls button{font:inherit;color:var(--dsw-alias-label-primary);background:transparent;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);padding:4px 8px;cursor:pointer}.sage-character-controls button:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}.sage-character-controls button:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}.sage-character-controls button:disabled{opacity:.5;cursor:default}.sage-character-controls small{font-size:11px;color:var(--dsw-alias-label-tertiary)}"),
            h("span", null, t("name")),
            h("button", { type: "button", disabled: busy, onClick: () => void call("open") }, t("open")),
            h("button", { type: "button", disabled: busy, onClick: () => void call("close") }, t("close")),
            h("button", { type: "button", disabled: busy, onClick: () => void call("stop") }, t("stop")),
            h('details',{style:{position:'relative'}},
              h('summary',{style:{cursor:'pointer'}},t('vision')+' · '+t(status?.vision?.activeSource==='gaze'?'gaze':'pointer')),
              h('div',{style:{position:'absolute',right:0,top:'100%',width:280,padding:12,border:'1px solid #ccd6e3',borderRadius:8,background:'var(--dsw-alias-background-primary,#f4f7fc)'}},
                h('p',{role:'status'},status?.vision?.note||''),
                h('button',{type:'button',disabled:busy||status?.executionBusy,onClick:()=>void call('vision-open')},t('visionOpen')),
                h('button',{type:'button',disabled:busy,onClick:()=>void call('vision-stop')},t('visionStop')),
                h('button',{type:'button',disabled:busy,onClick:()=>void call('vision-pointer')},t('pointer')))),
            h("small", { role: "status", title: failed ? t("error") : undefined }, failed ? t("error") : busy ? t("opening") : status ? t(status.running ? "running" : "stopped") : ""));
        }
        ctx.slots.inject("shell.overlay", () => ctx.slots.register({
          name: "shell.overlay", id: "sage-character-controls", order: 10,
        }, CharacterControls));
      },
    };
  },
});
