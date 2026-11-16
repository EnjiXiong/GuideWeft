> **Desktop 0.23.0:** The authorized Chrome connection now survives normal SAGE/Harness restarts through a private local broker. Two production restarts retained the same browser socket and restored usable PBMS guidance; 260 software tests pass. Initial migration and Chrome/broker restarts can still require native authorization. [Verification and scope](verification/CHROME_CONNECTION_REUSE.md).

> **Desktop 0.22.2:** Continuation now uses actual checked/required/empty states, embedded-form identity and observation coverage; clarification answers re-enter fresh grounded guidance with an automatic cue. 244 software tests pass. Live 0.22.1 located the invoice tab and empty description, and rejected a false completion report. A new workflow reached the correct data/review state in both guide conditions, but neither met its explicit terminal-guidance criterion. 0.22.2 additionally guards answer-only completion claims and unrelated change requests; the live false-completion and direct-status checks both retained unfinished work. [Evidence and remaining work](verification/EMBEDDED_FORMS.md).

**0.20.0** inspects loaded navigation branches to reconcile a guide with the current page. Guidance can name the visible header and a matching destination inside it. User expansion triggers a fresh observation. [Desktop verification](verification/FORM_GUIDANCE.md)

**0.19.0** uses the current form’s labels and sections for guide-backed instructions. [Desktop verification](verification/FORM_GUIDANCE.md)

**0.18.0** adds Ubuntu setup, portable task import and target cues that stay aligned until activation or dismissal. [Usage and desktop verification](verification/DESKTOP_ONBOARDING.md)

> **5 November 2026 / 0.17.1:** Repairs live Chrome attachment, existing-page binding and observation crashes on unnamed inputs. PBMS script-backed menu labels are readable and locatable without executing them. [Verification and limits](verification/REAL_PORTALS.md).

> **4 November 2026 / 0.17.0:** Enter confirms the current step and continues; R refreshes guidance inside SAGE outside editing. Click the SAGE title or reach it with Tab. Focused controls keep their normal keys; nothing is captured on the work webpage. More now exposes three common actions and collapses occasional tools. [Design](../../docs/decisions/2026-11-04-keyboard-flow.md) · [Verification](verification/KEYBOARD.md) · [Publication record](../../docs/releases/0.17.0.md).

> **Desktop 0.16.1:** The live region check did not distinguish reviewed left/right sections from the unreviewed middle; the intended all-reviewed control was not completed. A post-test safeguard suppresses unsupported gaze-only advice while retaining measured heat. Page-based omission checking passed. See [evidence and limits](verification/ATTENTION_REGION_LIVE.md).

> **Desktop 0.16.0:** On-demand region attention heatmap (More → 关注热图), joined with actual supported form state. Six-anchor position setup is separate from the old point gate; no extra model calls. Software checks passed at this milestone; the subsequent live result is recorded above. See [verification and limits](verification/ATTENTION_HEATMAP.md).

> **Desktop 0.15.0:** Camera-free checks for supported form omissions and validation errors, with consolidated review in the existing task card. Say/type “帮我检查一下” or use More → 检查遗漏. Optional calibrated gaze only ranks review candidates; no gaze gesture or extra model call is required. See [design](../../docs/decisions/2026-11-03-task-review.md) and [verification](verification/TASK_REVIEW.md).

> **Desktop 0.14.0:** A quieter task surface removes standing tutorials and empty-state slogans. Hold Space inside SAGE, outside text editing, to record; release to transcribe, then review/send explicitly. See [design](../../docs/decisions/minimal-ui-hold-speech.md) and [checks](verification/HOLD_SPEECH.md).

> **Desktop 0.13.0:** Real camera-microphone dictation and headphone output checked. Explicit recording overlaps official ASR wake-up, shows the actual input, bounds stalled capture and adds an editable mixed-term review cue. See [design](../../docs/decisions/2026-11-02-speech-hardware.md) and [verification](verification/SPEECH_HARDWARE.md). Broader human evaluation remains open.

> **0.12.0:** Explicit task turns use bounded local routes; unchanged fresh evidence can reuse recent guidance. Single-fact correction/deletion preserves unrelated facts. Complex language retains model fallback. See [design](../../docs/decisions/2026-11-01-efficient-task-turns.md) and [verification](verification/EFFICIENCY.md).

> **Desktop 0.11.0:** Free-text task turns distinguish continuation, answer-only questions, goal replacement, ambiguity and Stop. A new goal must quote the user message; old task information/progress is cleared before reading the current page again. See [decision](../../docs/decisions/2026-11-01-task-intention.md) and [verification](verification/INTENTION.md). Source and verification documents for 0.11.0 are published together.

> **1 November 2026 / desktop 0.10.0:** The native UI is now a draggable strip with an expandable current-step card. The microphone stays accessible, the primary action follows the current page target, and More holds secondary controls. Read the [HUD decision](../../docs/decisions/2026-11-01-task-hud.md) and [verification](verification/HUD.md). Source and documentation for 0.10.0 are published together.

# SAGE · AOI Companion

> **1 November 2026 / desktop 0.9.0:** Official local voice input now feeds an editable task draft. Short online TTS reads the current step and can be interrupted. Read the [speech setup](../../docs/decisions/2026-11-01-speech.md) and [verification](verification/SPEECH.md). The published 0.8.0 checkpoint and prior milestone records remain historical.


> **1 November 2026 / 0.8.0:** The desktop now opens a compact task window. Use 开始任务 for goal + URL + optional titled guide excerpt, 方框定位 for a current target, 打开此入口 for an observed ordinary link, and 我已完成，继续 for attributed user confirmation. Show/hide the whale under settings. Speech and independent form verification remain open. Read the current task-completion decision and verification/TASK_FLOW.md; older instructions below describe the retained 0.7.0 capability.

The **0.7.0 foundation** connected a native whale character to DeepSeek Harness and its official Chrome DevTools browser provider. It helps newcomers progress through unfamiliar or closed websites using visible evidence, a stated goal and short dialogue. Mouse dwell remains the default attention signal. WebEyeTrack's model, lifecycle, calibration workflow and guarded AOI adapter are integrated; live point and aggregate region checks are now recorded in [the vision results](verification/ATTENTION_REGION_LIVE.md). Speech was added in 0.9.0; physical input/output checks and robustness changes are recorded in 0.13.0.

The [selective-guidance update](../../docs/decisions/2026-10-27-selective-guidance.md) adds answer choices, deferred questions and editable session progress.

The [P0 contract](LLM_INTENTION_P0.md) explains visible help modes, references, minimal clarification, the complex practice portal and live test boundaries. See [P0 results](verification/P0.md) and [interaction checks](verification/UX.md) for verification.

## Install on Ubuntu

Tested with Ubuntu 24.04, Python 3.12 / GTK 3.24, Node 24.22.1, Chrome 155 and Harness **0.2.1-rc.3**, upstream revision `22ddee3792402c3e70ec5f86a63c3e3e895a2f60`. Use the official [Harness source installation instructions](https://github.com/deepseek-ai/deepseek-harness). Build that checkout before installing this plugin. SAGE does not require the Windows Desktop app or a Playwright browser extension.

Install GTK dependencies and Google Chrome, and make Node and pnpm available:

```sh
sudo apt install python3-gi python3-cairo python3-gi-cairo gir1.2-gtk-3.0
```

From this prototype directory, select the built Harness checkout and a **private runtime outside Git**:

```sh
export SAGE_HARNESS_SOURCE=/path/to/deepseek-harness
export DSH_HOME=/path/to/private/sage-runtime
mkdir -p "$DSH_HOME"
chmod 700 "$DSH_HOME"
npm install --prefix .runtime/build-tools --no-audit --no-fund esbuild@0.25.12
npm --prefix ../vision-lab ci --ignore-scripts --no-audit --no-fund
npm --prefix ../vision-lab run fetch:upstream
npm --prefix ../vision-lab run build:plugin
npm run build:host
./scripts/harness-linux.sh plugin --profile web add "file:$PWD"
./scripts/harness-linux.sh
```

Configure DeepSeek through Harness settings or its credential store and select it as the default model. Never put an API key in this repository, a command argument or an issue. The helper launches a loopback Web UI and the official browser provider using `linux/browser.yml`. Run it from the graphical desktop session; a background service also needs the correct `DISPLAY` and `XAUTHORITY`.

For an existing Harness launch, install the package through `dsh plugin --profile web add file:/path/to/aoi-companion` and add `--patch /path/to/aoi-companion/linux/browser.yml` to its Web command. Do not mount a second copy of the browser provider if one is already configured. Enable SAGE in the plugin manager if it was previously disabled. Restart the dedicated Harness process after updating the installed source package. With a same-version local file package, pnpm can retain an older Client manifest even with --force; stop the owned Harness instance, remove and re-add the package through dsh plugin, then restart and verify the installed bytes.

If system packages cannot be installed, `SAGE_GI_CAIRO_PATH` may point to the `gi` directory extracted from the matching Ubuntu `python3-gi-cairo` package. The desktop migration uses this project-local fallback; it does not modify system Python.

## Attach an existing logged-in Chrome

In Chrome, enable remote debugging at `chrome://inspect/#remote-debugging`. Then, in addition to the source/runtime variables above:

```sh
export SAGE_BROWSER_ATTACHED=1
export SAGE_CHROME_CONFIG="$DSH_HOME/sage-chrome-private.json"
export SAGE_BROWSER_START_URL=https://myportal.hkust-gz.edu.cn/
node scripts/configure-attached-chrome.mjs
./scripts/harness-linux.sh
```

Allow Chrome's connection prompt for SAGE. Reuse the persistent connection for consecutive tasks. The helper selects `linux/browser-attached.yml`; do not also load a global attach provider in this dedicated profile. The configuration helper now records the local profile directory; the official provider resolves its current endpoint after Chrome restarts. Existing endpoint-only configurations can be migrated by rerunning the helper. No profile/cookie copying is needed. Closing SAGE disconnects its client and preserves the external browser and test tabs.

## Use

Open the SAGE desktop surface from the Harness controls. The Ubuntu UI starts as
an always-on-top strip. Drag the **SAGE title**, click **展开**, or use Ctrl+M while
SAGE has focus. Moving it does not change the bound work page shown on the card.

1. Choose **开始任务** and provide the goal, URL and optional titled guide excerpt.
   A dictated draft can be used as the goal. An explicit task reuses an exact-URL matching existing tab, or opens a new tab if none matches. When several tabs share that URL and none is already selected in SAGE, it asks you to remove unneeded duplicates instead of guessing.
2. Follow the current instruction and material requirements. The emphasized button
   becomes **打开所需页面** for an observed link, **定位填写位置** for a form field, or
   **定位当前步骤** for another target. Sources and expected results expand on demand.
3. **我已完成** records your confirmation and requests the next supported step. It
   does not independently verify values or submission. Ask a question in the
   composer when the current step is unclear.
4. The header microphone starts explicit recording; click its check icon when
   finished. Alternatively, hold bare Space while SAGE has focus outside text editing;
   release to transcribe. Check/edit the transcript, then **发送**. **朗读步骤** reads the current
   step and changes to **停止播报** while speaking. Automatic short playback
   is available in **···**, off by default. Recording shows the input device; mixed
   terms/numbers prompt review without changing the transcript. See [hardware checks](verification/SPEECH_HARDWARE.md).
5. **停止** stays visible during task/voice activity, including while collapsed.
   A stopped task offers **继续当前任务** to read fresh page evidence. Esc / Ctrl+Alt+S
   also stop when SAGE has focus; these are not global shortcuts. Collapse only
   hides the card and preserves the draft and task.

**···** exposes **重新指引 · R**, **检查遗漏** and **新任务…**. **设置与工具** holds
task information, cue controls, blocked-step reporting, the optional heatmap,
audio and visual settings, help modes and browser experiments.
Pause and End remain in the menu. End closes the owned session.

The retained **网页填写测试** is an explicit, separate delegation experiment. It
can preview known ordinary fields; unknown/default values remain unchanged.
Saving, submission and unclassified business controls remain blocked. Exact
operation approval appears on the card; an intention clarification does not
itself authorize an operation.

Use **任务信息与历史** to inspect/correct statements and prior progress. Saving edits
clears old dialogue and guidance so deleted information cannot be recovered from
it. **清空本轮** clears the task. Information is session-only and sent to the
configured model when generating guidance.

Clarification offers up to three grounded answer choices, a free-text answer and **暂不回答**. Answers continue guidance without authorizing browser operations. Pending and deferred questions suppress automatic replacement; repeating an addressed question or an unproductive question chain is blocked.

Completed replies remain visible after the pointer leaves. Follow-ups refer to the displayed reply's original region for up to ten minutes. An explicit goal reset, pause or End clears guidance context. Completed or stopped task results remain visible until **返回指导** or a new task. Closing the character also stops its task and disposes its own browser connection; unrelated browser windows are unaffected.

Automatic calls are at least 15 seconds apart and deduplicated per region for ten minutes. Typing suppresses automatic replacement. Set **自动** off for manual guidance only. Guidance itself never operates the page.

## Optional voice cloning

Open **··· → 设置与工具 → 播报音色** to choose **自动（按语言）**, **晓晓（在线）**,
**Jenny（在线）**, or **我的声音（本地）**. Automatic language selection is the default.
To set up your own voice, check **用下次录音设置我的声音**, then record at least
three seconds of your own speech through the microphone button or Space. A
successful local transcription makes the reference available and still inserts
the editable draft as usual. Select **我的声音（本地）** and click **朗读步骤** or
**朗读提醒**. The same choice applies to optional automatic playback.

The host keeps only the latest enrolled recording and its transcript in memory.
Choose **删除声音参考** to clear it, or end the Harness process to release it.
Ordinary recordings are not retained for cloning. **我的声音** runs the model
locally and sends neither the reference nor the instruction to Edge. The online
voices receive only the short instruction. A failed local synthesis leaves the
written instruction available and does not switch voices automatically.

Install the optional [Qwen3-TTS 0.6B Base](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-0.6B-Base)
in a private environment. On Ubuntu, the worker uses the official Python package
and plays through `paplay` (from `pulseaudio-utils`). Install SoX for the Qwen
runtime if absent. Set these variables in the environment that launches Harness:

```sh
python3.12 -m venv "$HOME/.local/share/sage/clone-venv"
export SAGE_CLONE_PYTHON="$HOME/.local/share/sage/clone-venv/bin/python"
export SAGE_CLONE_MODEL="$HOME/.local/share/sage/qwen3-tts-0.6b"
"$SAGE_CLONE_PYTHON" -m pip install 'qwen-tts==0.1.1' 'huggingface_hub[cli]'
"${SAGE_CLONE_PYTHON%/python}/hf" download Qwen/Qwen3-TTS-12Hz-0.6B-Base \
  --revision 5d83992 --local-dir "$SAGE_CLONE_MODEL"
```

After setup, restart the SAGE Host. The worker loads only downloaded local
weights. It uses CUDA when available and otherwise runs on CPU, which can take
longer. For Apple Silicon worker development, use `mlx-audio[tts]==0.6.5` and
`sounddevice` in the private environment and download
[`mlx-community/Qwen3-TTS-12Hz-0.6B-Base-8bit`](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-0.6B-Base-8bit)
at revision `50f45ef` into `SAGE_CLONE_MODEL`. The desktop interface is the Ubuntu GTK app.

## Browser scope and limitations

The working backend is the official Chrome DevTools MCP provider already mounted in Harness. A model-free carrier retains its browser connection across guidance and tasks. A task is limited to 12 browser actions, 24 model steps and five minutes. Each mutation requires fresh page/element evidence and a subsequent observation. An uncertain write locks further mutations for that task. Stop cannot undo an action already dispatched.

Supported task actions are opening observed HTTP(S) links, clicking observed controls, filling ordinary text fields and submitting recognized GET search fields. Generic buttons and ordinary form edits require confirmation. Credentials, file uploads, downloads, arbitrary JavaScript and arbitrary URLs are not model tools. Link classification is a heuristic, not proof of business safety: a read-looking GET link can still have side effects. Do not use this prototype to infer hidden rules or experiment on irreversible internal workflows.

The current Linux version supports the explicitly authorized Chrome attachment described above. Webcam software integration and live point/region development checks are present. The current mapping did not distinguish reviewed and deliberately skipped regions in the recorded setup; cross-condition robustness and task benefit remain unestablished. Other desktop applications and screenshot-based page understanding remain unimplemented; initial camera-microphone dictation and headphone listening checks passed with the mixed-term errors documented in [0.13.0 verification](verification/SPEECH_HARDWARE.md); broader human speech evaluation remains open. Canvas, custom widgets, some PDFs and cross-origin frames may not be readable or operable. General Chrome/Edge parity and production business-system evaluation remain future work. The older [Windows baseline](README.windows.md) is retained as historical reference, not a claim of current Windows compatibility.

## Data, development and verification

Automatic guidance sends the bounded region, visible labels, task and short dialogue to the configured DeepSeek provider. The observer skips editable branches and never reads field values. Delegated execution needs a fuller accessibility snapshot and page URL; these can include ordinary form values. Review the page you delegate. Both paths use Harness's normal session APIs; SAGE creates transient handles and does not enable persistence or read unrelated chats. Harness logging/telemetry follows its configuration; the supplied launcher defaults telemetry off.

The local bridge requires a random per-run token, validates Host/Origin and listens only on loopback. The token is passed to the native child through its environment, not command arguments. API keys stay in Harness. `.runtime`, credentials, screenshots, local session files and dependencies are excluded from Git and packages.

```sh
npm test
python3 -m py_compile native/companion-linux.py
npm run build:host
node scripts/practice-server.mjs
```

The practice server is local and disposable. It has no real accounts, approvals or charges. Guidance and execution prompts are editable in `prompts/`; update their source constants before rebuilding. Package-root Loader registration is required by current Harness to discover the Client face; the root export resolves to the immutable generated Host file.

Read [the agent contract](AGENT_NOTES.md), [browser architecture](BROWSER_CONTROL.md) and [measured verification](verification/LINUX.md). Artwork remains the original two-frame asset by [YunYueSama](https://github.com/YunYueSama/codex-deepseek-pet), revision `7661c8b304c5400701f91da01b1a643a207331de`. GTK selects one frame at a time; image bytes and the [original attribution](assets/README.md) are preserved.


Vision input corrections and camera-free validation: [input audit](verification/VISION_INPUT_AUDIT.md). The [fresh human check](verification/VISION_INPUT_LIVE.md) still failed the legacy point-localization gate. The separate aggregate path is available for development, with its own [live region outcome and safeguard](verification/ATTENTION_REGION_LIVE.md); this does not enable validated point targeting.
