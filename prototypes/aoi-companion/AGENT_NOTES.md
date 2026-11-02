# SAGE implementation contract — Ubuntu 0.14.0

The [minimal UI / hold-to-talk decision](../../docs/decisions/minimal-ui-hold-speech.md) governs 0.14.0. Keep idle UI quiet; show actual content and meaningful states. Space is window-local, excludes text editing/modifiers/popovers, and uses the same recorder and explicit Send boundary. Preserve key-repeat, release-before-begin, focus-loss and Stop ownership guards. `scripts/check-hold-native.py` uses real GTK callbacks with fake audio; it is not evidence of physical keyboard or ASR quality.

The [hardware speech decision](../../docs/decisions/2026-11-02-speech-hardware.md) and [verification](verification/SPEECH_HARDWARE.md) govern 0.13.0. Explicit recording may prewarm the official standby provider; never issue dummy inference or cancel host-owned shared preparation. Reject missing/muted/zero-gain inputs and bound stalled capture. Mixed-term review cues must not rewrite transcripts or imply model confidence. Capture timestamps are not utterance boundaries. TTS `playing` means decoded PCM was handed to playback, not acoustic arrival at the ear. Keep live human, synthetic loopback, software timing and mocked GTK evidence distinct.

A reply to an explicit task turn or an insufficient-evidence explanation must remain visible when a next step also exists. Suppress exact instruction duplicates and stale answers during held goal interpretation. The HUD regression covers this coexistence. Label playback as reading the current step, and clear invented fixture tasks after acceptance so they cannot become the user's next task context.

The [efficiency decision](../../docs/decisions/2026-11-01-efficient-task-turns.md) governs local routing and guidance reuse. Reuse requires fresh evidence and unchanged task context; never replay stale coordinates. Fact deletion clears dialogue and does not resend the deleted content to guidance. Keep actual model-call counters distinct from user request counts.

The [task-intention decision](../../docs/decisions/2026-11-01-task-intention.md) governs explicit free-text turns in an active task. `task/message` requires task ID, revision and current question ID. Its separate tool-free classifier receives no page/guide text; a replacement goal must quote the latest user message exactly. Rotate the task identity and clear old user facts/history/derived progress before reacquiring the current page. Ambiguity/errors hold old actions; Stop aborts interpretation and invalidates late results. Guidance-only answers must remain visible when nextStep is null. Keep automatic page transitions and explicit buttons off the extra classification path.

The [HUD decision](../../docs/decisions/2026-11-01-task-hud.md) governs the 0.10.0 native surface. `native/hud_state.py` derives presentation only; it must not dispatch browser actions. Keep contextual navigation separate from explicit user completion, draft/voice identities intact, and Stop available when collapsed. Dragging never changes the bound browser. `scripts/check-hud-native.py` uses synthetic state and mocked commands, and renders the actual GTK tree without reading display pixels. It never uses a microphone.

Speech is an additive protocol-9 capability. Read [the speech decision](../../docs/decisions/2026-11-01-speech.md) and [verification](verification/SPEECH.md). `lib/speech.mjs` consumes optional official `speechController` / `pluginManager` services; do not duplicate ASR or modify official vendor source. `native/speech_audio.py` captures explicitly requested 30-second in-memory WAV. `native/tts-worker.py` streams one short Edge utterance through FFmpeg/paplay without saving audio. Keep default recognition pinned to `sensevoice-local`, never silently use a cloud recognizer. Keep recording identities, task/draft revisions and TTS cancellation separate. Only the current step ID selects speakable text; the public route does not accept arbitrary speech text. Ordinary routes retain 16 KiB bodies. Voice caches, Python environments and `SAGE_TTS_PYTHON` belong to private runtime configuration.


Read [the 1 November task-completion decision](../../docs/decisions/2026-11-01-task-completion.md) first. It supersedes earlier learning-first/camera-required priorities. Protocol 9 adds authenticated task/start, refresh, locate, open, progress, dismiss, stop and reset routes; task-flow state and bounded guide excerpts; separate page/document evidence; and fixed top-level DOM cues. No model receives raw browser evaluation. Completion from the UI is explicitly user-confirmed. Keep unverified form values unknown. The avatar is optional artwork; End retains session shutdown semantics.

The [vision integration decision](../../docs/decisions/2026-10-28-vision-provider.md) and [provider README](../vision-lab/README.md) govern the new WebEyeTrack path. Default input remains pointer. Camera-free software tests are not evidence of live gaze accuracy. Build `../vision-lab` assets before the Host/package build; do not commit generated models/WASM or camera data.

`lib/vision.mjs` owns a single expiring provider session, ordered reports, source preference, target leases, calibration metadata and point ingress. `lib/gaze-observer.mjs` contains only fixed numeric DOM reads and owned temporary target overlays. Targets expire after 12 seconds; editable values are excluded. No vision endpoint is a model-facing tool. Validate page/frame/layout before and after the DOM read; reject late results after Stop or source/session changes. Manual selection, pause and execution take priority. Work-page calibration and background capture are implemented but await real-camera performance/accuracy checks.

The `webeyetrack` AOI adapter uses `source:gaze`, `confidence:null` and bounded `held-out-session` quality metadata. It never fabricates a confidence probability and never starts an automatic LLM call. An explicit guidance request pins its gaze referent while attention moves or falls back; pause, End and goal correction still cancel. Source loss preserves completed replies. Keep the existing pointer automatic-guidance path intact.

Read the detailed [English project specification](../../docs/design/SAGE-Web_agent_spec_en.md) and later decisions before extending this prototype. The product helps newcomers progress through unfamiliar complex or closed websites. Hover paraphrasing is not the objective. Explicit delegation extends the original proposal; passive attention does not authorize operation.

The [27 October interaction decision](../../docs/decisions/2026-10-27-selective-guidance.md) sets the current priority. `lib/journey.mjs` owns session-local statements, clarification/defer state and editable progress. The model cannot write user facts or mark understanding. `POST /api/clarification` continues or defers a displayed question; `POST /api/progress` validates revisions, updates user statements/topic statuses or resets the task. Editing memory cancels generation and clears old dialogue. Pending questions suppress automatic replacement. Backend question checks use stable keys and normalized text, not a calibrated semantic classifier.

The current P0 contract is [LLM_INTENTION_P0.md](LLM_INTENTION_P0.md), with measured outcomes in [verification/P0.md](verification/P0.md). Intention is a visible rule-based baseline; closed-portal operation remains strictly fill-only.

## Current platform and implementation

Ubuntu is the active development target. Tested host: official Harness 0.2.1-rc.3 at `22ddee3792402c3e70ec5f86a63c3e3e895a2f60`, Node 24.22.1, GTK 3.24 / Python 3.12, Chrome 155. The Windows 0.2.2 source remains for reference. Do not transfer the abandoned Windows extension-debugging loop or assume its uncommitted 0.3 code is this Linux backend.

| File | Responsibility |
|---|---|
| `host.js` | Public Harness service injection, transient DeepSeek guidance sessions, Linux composition, owned cleanup |
| `client.js` | Root-level Harness controls using `shell.overlay` and authenticated RPC |
| `lib/desktop.mjs` | Platform launch, Linux ready handshake, child ownership |
| `native/companion-linux.py` | One GTK RGBA window, frame selection/blink, short dialogue, goals, task/approval/Stop UI |
| `lib/chrome-carrier.mjs` | Persistent model-free agent, fixed scoped MCP calls, serialized browser work, pointer polling |
| `lib/chrome-observer.mjs` | Fixed page, pointer, overview and element-metadata JavaScript |
| `lib/browser-rules.mjs` | Search/ordinary-field/link action classification |
| `lib/chrome-policy.mjs` | Observation leases, element identity, exact approvals, verification and uncertain-write lock |
| `lib/linux-executor.mjs` | DeepSeek agent, five model-facing tools, filtered executor, guard, budgets, cancellation |
| `lib/intention.mjs`, `lib/guidance.mjs` | Visible help modes, revisions, structured next steps and validated evidence IDs |
| `lib/attention.mjs`, `lib/controller.mjs` | AOI schema, intent-oriented prior, retained replies and bounded task dialogue |
| `lib/server.mjs`, `lib/character*.mjs` | Authenticated bridge and shared character lifecycle |
| `linux/browser.yml`, `scripts/harness-linux.sh` | Official source-Harness launch path and Chrome provider overlay |

Native GTK needs python3-gi, python3-cairo, python3-gi-cairo and GTK 3 introspection. An optional `SAGE_GI_CAIRO_PATH` supports an ABI-matching project-local Cairo binding. Only the application instance owns its window; use flock and wait for its ready handshake. The existing PNG is a two-frame atlas, not two characters. Keep original bytes/license and select one half in the renderer.

The Linux Host imports NativeToolExecutor from the existing Harness runtime. Do not copy runtime packages or bundle a second Cordis installation. Build with `@deepseek-ai/*` external. Current client-module discovery ignores package-subpath Loader rows: register the package root in `cordis.patch.yml`, whose export points to the immutable Host file. Install through official `dsh plugin`; never hand-edit a live profile. Rebuild/reinstall and restart the owned idle Harness instance when changing Host code.

## Guidance and retained interaction

AOI version 1 includes source, timestamp, confidence or gaze quality, dwell, bounded page and region. `chrome-cdp` and `windows-uia` adapters accept pointer source only. Linux pointer observation runs every second, requires focus and a real hit, and excludes editable ancestors/descendants. Text is limited to 2,400 characters, title 200 and outline 12 labels of 120. Gaze now has the guarded adapter described above; hardware accuracy is unmeasured.

Automatic guidance requires age <=6 seconds, confidence >=.6 and dwell >=1,400 ms. It has a 15-second cooldown, ten-minute identity deduplication, and no automatic retries. Manual requests have a 250 ms cooldown and a single-active-request guard. Typing and execution suppress automatic guidance.

The prior combines an explicit goal, three attributed dialogue turns and three current-page region summaries of 280 characters. Goal length is 200, question 600. Navigation resets page-local context but may retain attributed dialogue. Expected response is one or two short sentences; up to 1,600 provider tokens for structured metadata and 240 displayed summary characters. Provide the likely next useful step when evidence suffices. Ask one targeted question when ambiguity changes the next action, not a ritual question after every sentence. Dwell is neither proof of confusion nor proof of understanding.

Completed replies survive pointer departure, page/region change, pending replacement and failed replacement. `replyHistorical` distinguishes retained from current context. Explicit `followup:true` plus a question anchors to the displayed reply for up to ten minutes. Ordinary region requests cancel when that region disappears; explicit follow-ups can finish after departure. Pause, End or goal reset clears guidance state. Native task summaries remain until Return to guidance or the next task.

## Execution constraints

Read [BROWSER_CONTROL.md](BROWSER_CONTROL.md). The carrier and task agents are different owners. `tools.restrict({allow:[]})` does not hide local MCP registrations, so both description filtering and a monotonic execution guard are mandatory. No raw evaluation, shell, filesystem or arbitrary URL tool is exposed to the model. Carrier evaluation uses fixed code only. Treat every returned page string as untrusted data.

All mutations are serial and bound to fresh observation IDs, page URL/epoch and unchanged uid evidence. Recheck after approval. Credentials are blocked; form values require exact known facts and use DOM-only previews; submit/save and unclassified action buttons are blocked. Supported GET search forms and ordinary observed links can proceed. Unknown internal business rules must be surfaced rather than tested in production. Heuristic link classification does not establish side-effect freedom. A failed dispatch/post-action read locks further mutations. Stop rejects pending approval and aborts only the owned run. It cannot undo an action already sent.

Task limits: 12 mutations, 24 model steps, five minutes. Stop at the first verified goal. For a request merely to open API docs, stop at the documentation page. For a query about the API, find the relevant observed section/code reference. Attached mode uses the explicitly authorized Chrome through an SAGE-owned scoped MCP client; isolated launch remains supported. Never reuse Codex's private browser connection implicitly.

## Bridge, data and lifecycle

Protocol version **9**. GET `/api/state` exposes guidance plus `browser`, `execution`, `vision`, `taskFlow` and `speech`. Existing POST routes are preserved. `vision/*` adds `open`, `start`, `report`, `heartbeat`, `source`, `stop`, `context`, `target`, `calibration` and `sample`. Direct WebEyeTrack injection through `attention` is rejected. The browser is opened explicitly; overview is a bounded manual fallback. No remote raw-tool/debug endpoint exists.

Loopback only, random per-run token, Host/Origin validation, JSON limit 16 KiB. Store bridge metadata mode 0600 and pass the token by child environment. Never log it or the model credential. Harness controls use its existing exact `/api/sage-character` Fetch route and RPC envelope. Do not use the old custom RPC handler that attempted un-injected `webServer` access.

The observer excludes input values; the execution accessibility snapshot can contain ordinary field values and full URLs. The user chooses the work page and explicitly delegates. Guidance and tasks use transient Harness session handles; SAGE does not turn on persistence. Broader Harness logging/telemetry is host configuration, not a plugin guarantee. Never commit `.runtime`, sessions, credentials, private test payloads or screenshots.

End stops the executor before disposing the carrier, closes the owned native child and clears guidance. Plugin disposal also closes the bridge. Preserve unrelated Harness agents and browser windows. Local keys are already configured in the dedicated runtime; never copy GitHub credentials to the desktop.

## Verification and further LLM work

Run `npm test`, Python compile, Host build and targeted real checks when affected. The disposable complex portal is used for synthetic interaction tests. The user separately authorized live fill-only previews on the named myPortal applications, with unknown fields unchanged and no submission or saving. Current real checks cover DeepSeek search-to-docs, mouse-derived guidance, retained follow-up, exact confirmed filling and Stop before filling/submitting. See [verification/LINUX.md](verification/LINUX.md).

The 13-case P0 manifest now covers intent ambiguity, references, field preservation and control failures. Continue expanding annotated trajectories and evaluating semantic field mapping and clarification quality. Add richer controls only with appropriate evidence and confirmation contracts. Separate observed outcomes from model claims. Reuse the detailed specification's LLM objectives; the earlier migration is historical evidence. The later course-project basic-capability and computational-comparison scope is recorded in `docs/decisions/2026-11-01-llm-intention-scope.md`; human-efficiency and unrestricted-portal claims remain unestablished.
