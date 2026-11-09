> **Desktop 0.23.0:** The authorized Chrome connection now survives normal SAGE/Harness restarts through a private local broker. Two production restarts retained the same browser socket and restored usable PBMS guidance; 260 software tests pass. Initial migration and Chrome/broker restarts can still require native authorization. [Verification and scope](prototypes/aoi-companion/verification/CHROME_CONNECTION_REUSE.md).

> **Desktop 0.22.2:** Continuation now uses actual checked/required/empty states, embedded-form identity and observation coverage; clarification answers re-enter fresh grounded guidance with an automatic cue. 244 software tests pass. Live 0.22.1 located the invoice tab and empty description, and rejected a false completion report. A new workflow reached the correct data/review state in both guide conditions, but neither met its explicit terminal-guidance criterion. 0.22.2 additionally guards answer-only completion claims and unrelated change requests; the live false-completion and direct-status checks both retained unfinished work. [Evidence and remaining work](prototypes/aoi-companion/verification/EMBEDDED_FORMS.md).

> **0.17.0:** Common task commands are now window-local keys: Enter confirms the current step and continues; R refreshes guidance, outside text editing. The menu exposes common actions first. This release also publishes the camera-free review and aggregate gaze implementation with full development results. [Release record](docs/releases/0.17.0.md) · [Keyboard checks](prototypes/aoi-companion/verification/KEYBOARD.md).

> **Desktop 0.16.1:** The live region check did not distinguish reviewed left/right sections from the unreviewed middle; the intended all-reviewed control was not completed. A post-test safeguard suppresses unsupported gaze-only advice while retaining measured heat. Page-based omission checking passed. See [evidence and limits](prototypes/aoi-companion/verification/ATTENTION_REGION_LIVE.md).

> **Desktop 0.16.0:** On-demand region attention heatmap (More → 关注热图), joined with actual supported form state. Six-anchor position setup is separate from the old point gate; no extra model calls. Software checks passed at this milestone; the subsequent live result is recorded above. See [verification and limits](prototypes/aoi-companion/verification/ATTENTION_HEATMAP.md).

> **Desktop 0.15.0:** Camera-free checks for supported form omissions and validation errors, with consolidated review in the existing task card. Say/type “帮我检查一下” or use More → 检查遗漏. Optional calibrated gaze only ranks review candidates; no gaze gesture or extra model call is required. See [design](docs/decisions/2026-11-03-task-review.md) and [verification](prototypes/aoi-companion/verification/TASK_REVIEW.md).

> **Desktop 0.14.0:** A quieter task surface removes standing tutorials and empty-state slogans. Hold Space inside SAGE, outside text editing, to record; release to transcribe, then review/send explicitly. See [design](docs/decisions/minimal-ui-hold-speech.md) and [checks](prototypes/aoi-companion/verification/HOLD_SPEECH.md).

> **Desktop 0.13.0:** Real camera-microphone dictation and headphone output checked. Explicit recording overlaps official ASR wake-up, shows the actual input, bounds stalled capture and adds an editable mixed-term review cue. See [design](docs/decisions/2026-11-02-speech-hardware.md) and [verification](prototypes/aoi-companion/verification/SPEECH_HARDWARE.md). Broader human evaluation remains open.

> **0.12.0:** Explicit task turns use bounded local routes; unchanged fresh evidence can reuse recent guidance. Single-fact correction/deletion preserves unrelated facts. Complex language retains model fallback. See [design](docs/decisions/2026-11-01-efficient-task-turns.md) and [verification](prototypes/aoi-companion/verification/EFFICIENCY.md).

# SAGE

English | [简体中文](README.zh-CN.md)

**SAGE-Web: Source-grounded, Attention-aware Guidance Engine for the Web.**

An AIAA 3800 Human-Centered AI course project for efficient, evidence-grounded completion of unfamiliar web tasks. Start from a goal, a website and optional instructions; receive the current action, material requirements and a correctly located next step.

The current **Ubuntu implementation** combines the task HUD with official local voice input and interruptible short TTS. A compact native task card, bounded guide excerpts and fresh page-target rectangles extend the existing DeepSeek Harness / Chrome foundation. The whale appearance and user camera are optional. Read the [current design decision](docs/decisions/2026-11-01-task-completion.md) and [verification](prototypes/aoi-companion/verification/TASK_FLOW.md).

The **0.10.0** release adds a draggable task HUD: collapse to a small strip, expand one current step, and keep the microphone and active Stop close at hand. The primary action follows the current target; settings and secondary actions move into More. See the [HUD decision](docs/decisions/2026-11-01-task-hud.md) and [verification](prototypes/aoi-companion/verification/HUD.md).

The **0.11.0** release adds natural-language task-goal correction, minimal change clarification and guarded Stop handling. It preserves a clear boundary between an answer, a goal change and an authorized operation. See the [intention decision](docs/decisions/2026-11-01-task-intention.md) and [verification](prototypes/aoi-companion/verification/INTENTION.md). Source and verification documents for 0.11.0 are published together.

## Current capabilities

- **Voice:** official local SenseVoice transcription enters an editable draft. **录音 → 完成录音 → 发送** keeps submission explicit. **朗读步骤** on the expanded card uses online Edge TTS; **停止播报** / **仅停止语音** or new recording interrupts it. Automatic short playback is optional. See [setup and scope](docs/decisions/2026-11-01-speech.md) and [verification](prototypes/aoi-companion/verification/SPEECH.md).

- **Start task** accepts a goal, website and optional titled guide excerpt (plain text/Markdown, up to 3,000 characters). Document and page evidence remain separate.
- The task card shows one current instruction, required materials, missing information and sources. **Locate** shows a non-blocking rectangle; **Open this entry** follows a freshly observed ordinary link in a new task tab and continues guidance.
- **I completed this, continue** records a user confirmation, not verified form completion. Stop and cue dismissal remain available. The compact UI works with the whale hidden.
- Page navigation can refresh guidance once typing/clarification is idle. Full document ingestion and semantic form verification remain open.


- Harness and the whale expose vision settings, Stop and pointer fallback. WebEyeTrack loads local pretrained assets without requiring a camera. Work-page setup, guarded gaze-to-AOI routing and aggregate region heatmaps are implemented. Live point-localization checks failed their diagnostic gate; the subsequent region check did not distinguish reviewed from deliberately skipped sections. Camera-free form checking remains independent. See the [live region record](prototypes/aoi-companion/verification/ATTENTION_REGION_LIVE.md). See the [vision integration decision](docs/decisions/2026-10-28-vision-provider.md) and [provider setup](prototypes/vision-lab/README.md).

- A compact GTK task window retains optional Overview, Concept, Compare, Steps, Troubleshoot and Reference modes under settings, with retained replies.
- Guidance combines the stated goal and bounded page evidence. Next steps include expected observations; references resolve to observed headings, code or links.
- Selective clarification offers evidence-linked choices, free text and deferral. An editable session panel tracks user statements and visited, explained, explicitly understood and unresolved topics.
- Explicit tasks use five guarded SAGE tools. Known text/select values can be previewed; unknown fields and defaults remain unchanged. **Submission and draft saving are disabled**, including on real portal tests.
- Attached mode opens SAGE test tabs in an authorized logged-in Chrome session. The original user tabs are preserved. An isolated-launch setup is also available.
- A local complex portal and a 13-case task set cover applications, Registry forms, documentation references, candidate resources, clarification and Stop.

Read the [P0 contract and test paths](prototypes/aoi-companion/LLM_INTENTION_P0.md) and [measured results](prototypes/aoi-companion/verification/P0.md). Local form previews are not saved applications or validation of arbitrary business workflows. Hugging Face currently has a synthetic candidate-discovery case; live Hub validation remains open.

The [0.6.0 verification record](prototypes/aoi-companion/verification/UX.md) documents 51 passing automated tests, five bounded synthetic model decisions and native interaction checks. These establish an interaction path, not human UX improvement.

The [0.7.0 vision verification record](prototypes/aoi-companion/verification/VISION.md) adds 62 companion and 13 vision-component checks, installed browser/model lifecycle verification and a synthetic DeepSeek regression. That milestone preceded the live point and region checks linked above.

## Installation and use

1. Clone this private repository with an account that has access: `gh repo clone EnjiXiong/sage`.
2. Build the official [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) source. The tested runtime is **0.2.1-rc.3**, with Node 24 and Chrome on Ubuntu.
3. Follow the [Ubuntu installation guide](prototypes/aoi-companion/README.md#install-on-ubuntu) for GTK dependencies, the private Harness home, official plugin installation and isolated or attached Chrome setup.
4. Configure DeepSeek in Harness. Keep the API key in its credential store, outside Git.
5. Open SAGE, click **展开**, then **开始任务** (Start Task): provide the goal, website and optional titled guide excerpt. Use the current-step card to locate an entry, open it and report progress. Voice setup is optional; the [speech guide](docs/decisions/2026-11-01-speech.md) covers its controls and private runtime dependencies. **停止** cancels the task and speech.

No Windows Desktop application or Playwright extension is required on Ubuntu. The [older Windows guide](prototypes/aoi-companion/README.windows.md) is retained for reference; Windows 0.6.0 compatibility has not been established.

## Documentation and workstreams

The detailed [English agent specification](docs/design/SAGE-Web_agent_spec_en.md) remains the primary planning reference. Read it with the [P0 implementation contract](prototypes/aoi-companion/LLM_INTENTION_P0.md), [agent contract](prototypes/aoi-companion/AGENT_NOTES.md) and [browser-operation architecture](prototypes/aoi-companion/BROWSER_CONTROL.md). The [documentation index](docs/README.md) includes the Chinese PDF and earlier scope decisions.

| Workstream | Goal checklist and coarse path |
|---|---|
| Vision | [#1 Task omission checks and timely reminders](https://github.com/EnjiXiong/sage/issues/1) |
| Speech | [#2 Editable speech input, brief playback and interruption](https://github.com/EnjiXiong/sage/issues/2) |
| LLM | [#3 Goal-to-page guidance and document-grounded support](https://github.com/EnjiXiong/sage/issues/3) |
| Intention | [#4 Task goals, minimal clarification and progress recovery](https://github.com/EnjiXiong/sage/issues/4) |

The LLM and Intention basic-capability checkpoint is documented in the [scope and evidence matrix](docs/decisions/2026-11-01-llm-intention-scope.md). The [component comparison](experiments/task-efficiency-20261101/REPORT.md) evaluates routing, target selection and guide contracts. The [independent planning control](experiments/planning-control-20261101/REPORT.md) adds 72 closed-loop synthetic episodes: DeepSeek image planning + VLX grounding succeeded in 24/24; VLX planning and VLX joint action/grounding each succeeded in 0/24 with zero DeepSeek calls. Local failures were mostly premature completion; this is evidence about the pinned 10B NF4 configuration, not all small VLMs. LLM/Intention issues remain open for independent local planning and recovery. Broader portals, reliable cross-condition gaze coverage and broader human speech/efficiency evaluation remain research extensions. Hovered text is evidence, not an instruction or proof that the user is confused.

See [recommended next tasks](docs/NEXT_STEPS.md) for the next implementation slice and priorities.

The next [document-guided portal scenario](docs/scenarios/document-guided-portals.md) focuses on helping a person apply a guide to the current page. The default path uses the configured DeepSeek API. VLX-Seek has been evaluated for both target selection and independent planning, with separate outcomes in the reports; the configured DeepSeek API remains the installed task-reasoning baseline; validation uses synthetic or authorized de-identified material, with financial actions performed by the person.

## Development

Build the optional vision assets from `prototypes/vision-lab` with `npm ci --ignore-scripts`, `npm run fetch:upstream` and `npm run build:plugin`. From `prototypes/aoi-companion`, run `npm test`, `python3 -m py_compile native/companion-linux.py` and `npm run build:host`. Use `npm run practice:portal` for synthetic tests; run live portal cases only within their explicit fill-only scope. The [prototype guide](prototypes/aoi-companion/README.md) describes build dependencies and official install/reload commands.

Git excludes runtime directories, model credentials, bridge tokens, sessions, browser profiles, dependencies and local diagnostics. Do not commit `.runtime`, `.dsh`, `.env`, API keys, full debug logs, private source documents or raw participant data. Artwork is retained with its [original license and attribution](prototypes/aoi-companion/assets/README.md).

The [27 October interaction update](docs/decisions/2026-10-27-selective-guidance.md) adds selective clarification and editable session progress, informed by our questionnaire study and the literature.
