# SAGE

English | [简体中文](README.zh-CN.md)

**SAGE-Web: Source-grounded, Attention-aware Guidance Engine for the Web.**

An AIAA 3800 Human-Centered AI course project that helps newcomers understand unfamiliar websites, discover relevant features and work through their tasks. Guidance can start from a visible page, including an internal system without public documentation. Missing business rules must be identified before recommending a consequential action.

The current implementation is **DeepSeek Harness desktop plugin prototype 0.2.2**. A whale companion reads the browser region under the mouse, offers brief guidance through the DeepSeek model configured in Harness, and accepts typed follow-ups. Webcam gaze, speech and the full intention module are planned work.

## Current capabilities

- A single-instance desktop character reads accessible text and a limited set of visible labels from the foreground Chrome or Edge window. Chrome has been tested; Edge testing is incomplete.
- Guidance uses the current task and dialogue. When intent is unclear, the companion asks one focused question.
- Typed follow-ups, an editable task goal, automatic or manual guidance, pause and cancellation.
- Completed replies remain visible when the pointer leaves, the selected region changes or a new reply is pending. Follow-ups retain the context of the displayed reply.
- Open / End character controls in the Harness conversation composer. The slot exists in established conversations, not the sessionless home. The Host route has been tested; visual verification of the controls inside a conversation remains outstanding.
- An optional Playwright MCP browser backend has passed protocol and isolated-fixture checks. **The character currently provides guidance only. Delegated execution is not connected, and operation on real business pages has not been verified.**

## Installation and use

This is a source prototype for Windows desktop. The tested host is **DeepSeek Harness Desktop 0.2.1-rc.2**; compatibility with other versions needs checking. You need Windows Node.js 22 or later, Git/GitHub CLI, and the Windows .NET Framework 4.x WPF compiler. The prototype uses Harness's provider configuration.

### 1. Get the code and configure Harness

This repository is private, so your GitHub account needs access. In Windows PowerShell:

```powershell
gh auth login
gh repo clone EnjiXiong/sage
cd sage\prototypes\aoi-companion
```

Configure DeepSeek in Harness's settings and select it as the default model. **Keep the API key in Harness. Do not paste it into code, documentation, issues or screenshots.**

### 2. Build the character and install the plugin

Fully exit Harness from the system tray first. If you use a separate Windows Node installation, replace the placeholder below with your Harness installation directory. The management script can locate the installation automatically when run with Harness's bundled Node.

```powershell
$env:DSH_DESKTOP_DIR = 'C:\Path\To\DeepSeek'
node scripts/build-native.mjs
node scripts/manage-plugin.mjs add
node scripts/manage-plugin.mjs start
```

Enable **SAGE · AOI Companion** in the Harness plugin manager. Its Chinese title is **SAGE · 大肥鱼关注助手**. The native executable is built locally and is excluded from Git. The repository includes the built Host module and guidance prompt, so the initial installation needs no npm runtime dependencies.

The checkout may remain in WSL, but `build-native.mjs` and `manage-plugin.mjs` must run with **Windows Node** using a Windows-accessible WSL UNC path. Linux Node cannot build the WPF executable.

### 3. Use the companion

The native window currently uses Chinese labels; the instructions below give their English meanings.

1. Hold the pointer over browser text, a link or a button for about 1.5 to 2 seconds. The character reads nearby accessible content and offers guidance.
2. Type your goal or answer a clarification in the character's input box, then press Enter.
3. Move the pointer freely: the completed reply stays visible, and automatic replies do not replace it while you are typing. A reply's context is available for follow-ups for ten minutes. After that, its text remains visible; select the region again and press **帮我看看** (Help me with this) to refresh the evidence.
4. Use **⋯** to set a goal, open the attention lab or provide text manually. **自动** toggles automatic guidance, **Ⅱ** pauses, and **×** ends the character.

Automatic requests are at least 15 seconds apart, and the same region is not retried automatically within ten minutes. Pausing, ending the character or resetting the goal clears the reply. Dialogue remains in memory for the current run only. The observer excludes editable field values, passwords and the address bar. Automatic guidance sends the selected text, limited page labels and short dialogue to the configured DeepSeek service.

### Optional browser-control experiment

See the [browser-control guide](prototypes/aoi-companion/BROWSER_CONTROL.md) for pinned dependencies, setup and the extension connection to an existing tab. Start with an isolated practice page. Existing-tab attachment, DeepSeek tool decisions, delegation scope and a unified stop mechanism remain integration work. Ending the character currently stops observation and guidance only.

### Update or uninstall

After changing Host source, build a new entry from the prototype directory:

```text
npm install --prefix .runtime/build-tools --no-save --no-package-lock esbuild@0.25.12
npm run build:host
```

Then switch the SAGE bundle off and on in the Harness plugin manager. For native changes, end the character, run `build-native.mjs` again, and reopen it. `prompts/guidance.txt` is read before every request, so prompt edits need no restart. Also update `SYSTEM_PROMPT` in `lib/attention.mjs` to preserve those edits through the next build.

To uninstall, fully exit Harness and run:

```text
node scripts/manage-plugin.mjs remove
```

If you also installed the optional browser backend, remove it separately with `node scripts/manage-plugin.mjs remove-browser`.

## Documentation and workstreams

Start with the [English documentation index](docs/README.md). The [English agent specification](docs/design/SAGE-Web_agent_spec_en.md) is the detailed planning reference. Read it together with [current scope and implementation status](docs/decisions/2026-10-22-prototype-scope.md), which records the later decisions on Harness, the character, retained replies and explicitly delegated operation.

The four workstreams have goal checklists and coarse paths in [Issues](https://github.com/EnjiXiong/sage/issues). Each contributes to the same product. The main experiences cover API-documentation onboarding and one model platform. Canvas is a smoke-test environment; reimbursement is a later extension.

| Workstream | Goal checklist and coarse path |
|---|---|
| Vision | [#1 Webcam attention, page AOIs and consistent grounding](https://github.com/EnjiXiong/sage/issues/1) |
| Speech | [#2 Editable speech input, brief playback and interruption](https://github.com/EnjiXiong/sage/issues/2) |
| LLM | [#3 Evidence-based newcomer guidance and delegated browser control](https://github.com/EnjiXiong/sage/issues/3) |
| Intention | [#4 Help modes, restrained hints and editable progress](https://github.com/EnjiXiong/sage/issues/4) |

- [Prototype usage and development](prototypes/aoi-companion/README.md)
- [Agent development contract](prototypes/aoi-companion/AGENT_NOTES.md)
- [Verification evidence and remaining gaps](prototypes/aoi-companion/verification/RESULTS.md)

The [Chinese team guide (PDF)](docs/design/SAGE-Web_项目设计与执行方案_zh.pdf) and [Chinese README](README.zh-CN.md) remain available as language alternatives.

## Development checks

Run `npm test` from the prototype directory. It needs no npm runtime dependencies. The latest run passed 20 checks covering attention input, automatic triggering, cancellation, dialogue, retained replies, model streams and loopback boundaries. The prototype guide describes Windows builds and device checks; the reports distinguish real DeepSeek calls from offline fixtures.

Run `node scripts/demo.mjs` for the explicitly labelled offline attention lab. It does not call a model and cannot establish live-model behavior.

Git excludes runtime directories, service tokens, credential files, dependencies, native binaries and machine diagnostics. This repository contains no personal Harness profile, browser login data or API key. Do not commit `.runtime/`, `.dsh/`, `.env` or full debug logs.

## Artwork and licensing

The whale artwork comes from [YunYueSama/codex-deepseek-pet](https://github.com/YunYueSama/codex-deepseek-pet), pinned to revision `7661c8b304c5400701f91da01b1a643a207331de`. Its image bytes are unchanged. The [English asset overview](prototypes/aoi-companion/assets/README.md) links to the preserved upstream license and source notice in their original language. The artwork license does not determine the license of this project's code.
