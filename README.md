# SAGE

English | [简体中文](README.zh-CN.md)

**SAGE-Web: Source-grounded, Attention-aware Guidance Engine for the Web.**

An AIAA 3800 Human-Centered AI course project that helps newcomers progress through unfamiliar websites and closed internal systems. Guidance starts from visible evidence and the user's goal, without requiring public manuals. Missing business rules must be identified before consequential action.

The active prototype is **0.6.0 on Ubuntu**: a native whale character connected to DeepSeek Harness, visible help modes and fill-only Chrome operation. Camera gaze and speech remain planned work.

## Current capabilities

- A GTK character offers Auto, Overview, Concept, Compare, Steps, Troubleshoot and Reference modes, with short replies that remain visible after pointer departure.
- Guidance combines the stated goal and bounded page evidence. Next steps include expected observations; references resolve to observed headings, code or links.
- Selective clarification offers evidence-linked choices, free text and deferral. An editable session panel tracks user statements and visited, explained, explicitly understood and unresolved topics.
- Explicit tasks use five guarded SAGE tools. Known text/select values can be previewed; unknown fields and defaults remain unchanged. **Submission and draft saving are disabled**, including on real portal tests.
- Attached mode opens SAGE test tabs in an authorized logged-in Chrome session. The original user tabs are preserved. An isolated-launch setup is also available.
- A local complex portal and a 13-case task set cover applications, Registry forms, documentation references, candidate resources, clarification and Stop.

Read the [P0 contract and test paths](prototypes/aoi-companion/LLM_INTENTION_P0.md) and [measured results](prototypes/aoi-companion/verification/P0.md). Local form previews are not saved applications or validation of arbitrary business workflows. Hugging Face currently has a synthetic candidate-discovery case; live Hub validation remains open.

The [0.6.0 verification record](prototypes/aoi-companion/verification/UX.md) documents 51 passing automated tests, five bounded synthetic model decisions and native interaction checks. These establish an interaction path, not human UX improvement.

## Installation and use

1. Clone this private repository with an account that has access: `gh repo clone EnjiXiong/sage`.
2. Build the official [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) source. The tested runtime is **0.2.1-rc.3**, with Node 24 and Chrome on Ubuntu.
3. Follow the [Ubuntu installation guide](prototypes/aoi-companion/README.md#install-on-ubuntu) for GTK dependencies, the private Harness home, official plugin installation and isolated or attached Chrome setup.
4. Configure DeepSeek in Harness. Keep the API key in its credential store, outside Git.
5. Open the character, click **工作浏览器** (Work browser), navigate to a page, set your **目标** (Goal), and hover or ask a short question. Use **操作网页** (Operate webpage) for explicit delegation. **停止** (Stop) cancels new actions.

No Windows Desktop application or Playwright extension is required on Ubuntu. The [older Windows guide](prototypes/aoi-companion/README.windows.md) is retained for reference; Windows 0.6.0 compatibility has not been established.

## Documentation and workstreams

The detailed [English agent specification](docs/design/SAGE-Web_agent_spec_en.md) remains the primary planning reference. Read it with the [P0 implementation contract](prototypes/aoi-companion/LLM_INTENTION_P0.md), [agent contract](prototypes/aoi-companion/AGENT_NOTES.md) and [browser-operation architecture](prototypes/aoi-companion/BROWSER_CONTROL.md). The [documentation index](docs/README.md) includes the Chinese PDF and earlier scope decisions.

| Workstream | Goal checklist and coarse path |
|---|---|
| Vision | [#1 Webcam attention, page AOIs and consistent grounding](https://github.com/EnjiXiong/sage/issues/1) |
| Speech | [#2 Editable speech input, brief playback and interruption](https://github.com/EnjiXiong/sage/issues/2) |
| LLM | [#3 Evidence-based newcomer guidance and delegated browser control](https://github.com/EnjiXiong/sage/issues/3) |
| Intention | [#4 Help modes, restrained hints and editable progress](https://github.com/EnjiXiong/sage/issues/4) |

This increment advances LLM and intention P0. Formal intent-quality assessment, broader portal coverage, vision and speech remain open. Hovered text is evidence, not an instruction or proof that the user is confused.

See [recommended next tasks](docs/NEXT_STEPS.md) for the next implementation slice and priorities.

The next [document-guided portal scenario](docs/scenarios/document-guided-portals.md) focuses on helping a person apply a guide to the current page. The default path uses the configured DeepSeek API. Local processing/inference is an optional later exploration, not a course requirement; validation uses synthetic or authorized de-identified material, with financial actions performed by the person.

## Development

From `prototypes/aoi-companion`, run `npm test` (51 checks), `python3 -m py_compile native/companion-linux.py` and `npm run build:host`. Use `npm run practice:portal` for synthetic tests; run live portal cases only within their explicit fill-only scope. The [prototype guide](prototypes/aoi-companion/README.md) describes build dependencies and official install/reload commands.

Git excludes runtime directories, model credentials, bridge tokens, sessions, browser profiles, dependencies and local diagnostics. Do not commit `.runtime`, `.dsh`, `.env`, API keys, full debug logs, private source documents or raw participant data. Artwork is retained with its [original license and attribution](prototypes/aoi-companion/assets/README.md).

The [27 October interaction update](docs/decisions/2026-10-27-selective-guidance.md) adds selective clarification and editable session progress, informed by the AIAA4435 study and literature.
