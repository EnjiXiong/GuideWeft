# Browser control: verified route and implementation boundary

Updated 2026-10-21 for Harness Desktop 0.2.1-rc.2.

The product helps newcomers find useful entry points, establish a route through unfamiliar websites or closed internal systems, and take the next step as their task progresses. Guidance can begin without public documentation. When the page does not establish an internal rule, identify the missing information rather than testing real business actions. Execution starts only after an explicit user delegation; pointer dwell does not authorize it.

## What DeepSeek and Harness provide

The model chooses actions; a host tool performs them. The current companion calls the configured DeepSeek route for short guidance without supplying action tools. Changing its prior prompt alone cannot create computer control.

Harness has optional browser-use providers for Playwright MCP, Chrome DevTools MCP and Stagehand. The shared service accepts one provider. The official Playwright provider is published at 0.2.1-rc.2, matching this installation; its configured modes launch a browser or attach to a debugging endpoint. It is not bundled or enabled in this Desktop installation. See [Harness browser use](https://github.com/deepseek-ai/deepseek-harness/blob/master/docs/subsystems/browser-use.md) and [Playwright provider](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/experimental/browser-use-playwright-mcp/README.zh.md).

Playwright MCP can use accessibility snapshots and element references, so this route does not require a vision model. This establishes a usable interface for a tool-capable DeepSeek model, not that this particular model has passed task execution evaluation. See [Microsoft Playwright MCP](https://github.com/microsoft/playwright-mcp).

For a tab already open and logged in, Microsoft's extension supports connecting an existing Chrome/Edge tab selected by the user. It preserves the browser's existing session; no cookie export or personal-profile copy is needed. The Harness provider's inspected configuration does not expose extension mode. This prototype therefore prepares the installed generic Harness MCP client with Playwright's `--extension` mode. See [extension instructions](https://github.com/microsoft/playwright/tree/main/packages/extension).

## Prepared integration

`scripts/prepare-browser-control.mjs` generates the local optional bundle `@sage-web/browser-control`, using:

- the already installed `@deepseek-ai/dsh-mcp-client`;
- exactly `@playwright/mcp@0.0.80`, also the dependency of the matching official Harness provider;
- Windows Node, stdio transport and namespace `sage-browser`;
- `--extension --image-responses omit --codegen none`;
- bounded tool/action/navigation timeouts, with automatic process reconnection disabled.

The generated bundle and its machine-specific launch paths remain under ignored `.runtime/browser-control`. Distributable instructions contain no personal directory. No model key, browser token, cookie, or browser profile is copied. The main companion retains zero npm runtime dependencies.

Prepare with Windows Node after installing the pinned dependency in the project:

```text
npm install --prefix .runtime/browser-control --no-save --ignore-scripts @playwright/mcp@0.0.80
node scripts/prepare-browser-control.mjs
```

With Harness fully exited, use the official Desktop CLI wrapper:

```text
node scripts/manage-plugin.mjs add-browser
node scripts/manage-plugin.mjs start
```

Install [Playwright Extension](https://chromewebstore.google.com/detail/playwright-extension/mmlmfjhmonkocbjadbfplnigmagldckm) in the browser to be used. The first browser tool call opens its connection/selection interface. Choose only the intended test tab. A token that bypasses connection approval is not configured here.

Tools appear in Harness as `mcp__sage-browser__browser_snapshot`, `...browser_click`, etc. The pinned version's click/fill schemas use `target`, an exact reference from the fresh snapshot; do not copy obsolete examples using `ref` as the argument name. Discover the live schema before calling.

This optional component exposes browser tools to Harness. It does **not** yet transfer the pet's task context into a dedicated execution session or add a pet takeover button. Guidance requests remain tool-free. An installed MCP bundle also does not prove an existing browser tab is connected.

To remove the component, fully exit Harness and run:

```text
node scripts/manage-plugin.mjs remove-browser
```

Disconnection is not undo. A browser action already delivered may have taken effect.

## First delegated execution check

Use an isolated disposable practice page with a disabled submit button, not an internal financial system. In a dedicated Harness conversation, explicitly request:

> Use the SAGE browser tools to connect to the practice tab I select. Read the current page, click “Start a practice draft”, confirm that the draft form appears, then fill Draft title with “SAGE fixture only”. Read the page again after each step to verify the result. Stop there. Do not submit or operate on other tabs.

Selecting a tab is browser connection consent; the task statement defines what to do. The two are not interchangeable. Do not start from a vague hover event or assume that earlier unrelated delegation still applies.

`scripts/verify-executor.mjs` already exercises initialization/tool discovery in extension mode without connecting to a personal tab, then read → click → fresh read → fill → fresh read on an owned isolated Chrome fixture. Its JSON report distinguishes scripted executor verification from a DeepSeek decision loop. The fixture does not prove closed-system correctness.

The generic MCP connection is shared at the plugin level, not the official provider's per-Session attachment reservation. For now, use one dedicated execution chat without concurrent browser-tool tasks. This is an operating constraint, not an enforced multi-session lock.

## Contract for integrating takeover into the character

The next implementation should connect the pet to Harness's normal agent/session/tool pipeline instead of implementing an independent unlogged click loop. Required behavior:

1. **Guide by default.** Use task, current page state, visible relationships and progress. Discover useful functions even when the newcomer has no concrete task. Clarify only the missing fact that changes the next step.
2. **Bind explicit delegation.** Store the goal, selected tab, allowed actions, stop condition and session identity. Start only from a user operation/message, never from page content or model self-approval.
3. **Read before acting.** Match the selected tab to the actual task. Use fresh accessible element references, not stale coordinates or an assumed next screen. Known role/permission/business-rule gaps should be stated specifically.
4. **Act once and verify.** Re-read state after each consequential action. If the expected result is absent, pause and diagnose; do not repeat the same submit or search by trying real business actions.
5. **Apply authority in code.** Scope and stale-state checks belong at tool dispatch. A prior prompt cannot enforce tab isolation, single-session ownership or a final submission boundary. Authentication, payment, irreversible submission and permission changes need the relevant explicit authorization before dispatch; reuse authority already given for the same concrete action.
6. **Support immediate return of control.** Stop/end must abort pending tool work and prevent new calls, release the session binding, and leave the external browser open. Report what actually changed. Stop cannot reverse a sent action.

The present End character control stops observation and pending guidance only. It does not stop a separate Harness agent using browser tools. Until the unified lifecycle exists, stop that task through Harness and disconnect through the extension when finished.

## Evaluation targets and limits

Evaluate orientation, task success, amount of trial and error, useful versus unnecessary clarifications, stale-context errors, post-action verification, and user takeover success. Do not optimize for explanation length or number of proactive responses.

Start with the original staged tasks: Canvas smoke test, model/API documentation onboarding, model-platform discovery, and only then a reimbursement-like sandbox. Unknown internal rules cannot be recovered from an absent manual or an opaque screen with certainty. Low tolerance for trial and error makes calibrated deferral part of task success, not a reason to claim universal reliability.

If a page is primarily canvas/images or lacks an accessible tree, the text route may fail. A later perception adapter can add screenshots/OCR/vision and, for non-browser applications, a separate desktop executor. Neither is implemented here. Do not describe Playwright browser control as unrestricted desktop computer use or webcam gaze tracking.
