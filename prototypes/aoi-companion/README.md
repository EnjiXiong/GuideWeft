# SAGE · AOI Companion

English | [简体中文](README.zh-CN.md)

Help newcomers find relevant functions and work through unfamiliar websites. The companion can begin with the visible page when no manual is available. Its response should address the user's task and current need.

Prototype **0.2.2** uses the default DeepSeek model already configured in DeepSeek Harness. Mouse dwell currently stands in for attention; ordinary-webcam gaze remains planned work. See the [repository installation guide](../../README.md#installation-and-use) for prerequisites and initial setup.

## Use

Enable **SAGE · AOI Companion** in the plugin manager (Chinese title: **SAGE · 大肥鱼关注助手**). An established conversation's composer provides **Open character / End character** controls. The sessionless home does not render that slot. Ending the character closes its window, stops observation and cancels pending guidance. The Host control route has been tested; visual verification of the conversation controls remains outstanding.

The current native window uses Chinese labels:

1. Open the page in Chrome or Edge and hold the pointer over text, a link or a button for about 1.5 to 2 seconds.
2. The character reads nearby accessible text and a limited set of visible labels, then uses the task dialogue to offer a useful step. It asks a short question when a consequential ambiguity remains.
3. Answer in the input field or state your goal, then press Enter or **发送** (Send). A normal reply is one or two sentences.
4. Use **⋯ → 设置 / 清空当前目标** (Set / clear current goal) to retain a task, such as finding a model for Chinese text classification.
5. **自动：开 / 关** toggles automatic guidance. With it off, **帮我看看** (Help me with this) still requests guidance. **Ⅱ** or **Ctrl + Alt + P** pauses; **Ctrl + Alt + G** requests guidance.

**Completed replies stay visible.** Pointer departure, region changes, pending replacement requests and failed replacement requests retain the previous reply. A newly completed reply replaces it. Keyboard focus in the input field suppresses automatic replacement while you type.

A follow-up uses the page fragment associated with the displayed reply, even if the pointer has moved to a different page. Once sent, it can finish after the pointer moves away. The fragment is available for follow-ups for ten minutes. Expiration leaves the text visible; select the region again and press **帮我看看** to refresh the evidence.

Automatic requests are at least 15 seconds apart. The same region is not requested again automatically for ten minutes. A changed or cleared selection cancels an unfinished ordinary region request. Explicit pause, end or goal reset clears the reply. Pause and end also clear short dialogue; an explicitly set goal can be cleared separately.

The **⋯** menu also offers the attention lab and optional manual text entry. The lab uses its own region selection and manual requests, separate from native observation.

## Supported behavior and limits

Reading uses Windows UI Automation and does not require public website documentation. Editable values, passwords and the address bar are excluded. Region text is limited to 2,400 characters and the visible outline to 12 labels. Images, canvas content, some PDFs and custom controls may be unreadable. Chrome has been tested; Edge has not been comprehensively tested. Webcam tracking, screenshot understanding and background browsing-history collection are not implemented.

Guidance separates visible facts, the user's goal and missing information. When an internal rule is unavailable, the assistant should identify that gap. It must not try real business options to infer the rule. Consequential financial or submission steps need applicable evidence.

**The character currently provides guidance only.** The [browser-control guide](BROWSER_CONTROL.md) describes the optional execution backend and work needed for explicitly delegated operation. The current character cannot claim to have performed a browser action.

A per-session mutex prevents duplicate production windows. The earlier extra-leg appearance came from overlapping mirrored windows. The original two legs and tail remain unchanged; verification windows use a separate position and mutex.

## Development

Use Windows Node to build and manage the native plugin:

```text
node scripts/build-native.mjs
node scripts/manage-plugin.mjs add
node scripts/manage-plugin.mjs start
```

The management script locates Harness from its bundled Node runtime. With a separate Node installation, set `DSH_DESKTOP_DIR` to the installation directory. Installation and removal use the official Desktop CLI and require Harness to be fully exited. The checkout may remain in WSL, provided Windows Node can access it.

After changing Host source, build a complete module so Harness does not retain cached ESM dependencies:

```text
npm install --prefix .runtime/build-tools --no-save --no-package-lock esbuild@0.25.12
npm run build:host
```

The build updates the entry and plugin patch. Switch the SAGE bundle off and on through the Harness plugin manager, then check that the live state reports `protocolVersion: 3`. For native changes, end the character before compiling and reopen it afterward. A built package does not need esbuild at runtime.

The guidance prior is in `prompts/guidance.txt` and is read before each request. Prompt edits need no restart. Also edit `SYSTEM_PROMPT` in `lib/attention.mjs` to retain them through the next build, which regenerates the prompt file from that constant.

```text
npm test
node scripts/demo.mjs
node scripts/manage-plugin.mjs remove
```

The demo identifies its output as offline. Read the [verification record](verification/RESULTS.md) for measured checks and remaining gaps, and the [agent contract](AGENT_NOTES.md) for implementation details.

## Data and artwork

In automatic mode, a stable dwell sends the region, title, limited page labels and short task dialogue to DeepSeek. With automatic mode off, only explicit requests call the model. Context retains at most three dialogue turns and three region summaries; it does not read unrelated Harness chats. Goals and context remain in memory, and auxiliary model sessions do not enable disk persistence. Continuous pointer coordinates are not stored in those sessions.

The bridge binds to loopback and creates a fresh token on each start. Harness controls use its existing authenticated carrier without passing bridge tokens or API keys to the Client component.

The artwork is by [YunYueSama](https://github.com/YunYueSama/codex-deepseek-pet), pinned to revision `7661c8b304c5400701f91da01b1a643a207331de`. Image bytes are unchanged; the runtime selects frames, scales and mirrors them. The [asset overview](assets/README.md) links to the complete original license and source notice.
