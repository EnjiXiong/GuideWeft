# SAGE companion implementation contract — 0.2.2

## Product direction

Help newcomers orient themselves, discover relevant functions and progress through unfamiliar complex websites or closed internal systems. Manuals and public documentation are not prerequisites. Explanation is subordinate to the user's task; paraphrasing every hovered paragraph is not the product.

The user reiterated this direction on 2026-10-21 and additionally requested takeover when explicitly delegated. Earlier design documents excluded autonomous operation from initial scope; the latest instruction extends prototype exploration. Current companion execution remains guidance-only. Read BROWSER_CONTROL.md for verified backend options and remaining work. Never claim a plain LLM response performed an action.

## Components

| File | Responsibility |
|---|---|
| host.js | Cordis Host source, DeepSeek route/session injection, authenticated character control route |
| host-runtime-*.mjs | Generated immutable Host entry, selected by package exports and cordis.patch.yml |
| index.js | Compatibility re-export of Host source |
| client.js | Localized Open / End controls in the Harness composer slot |
| lib/attention.mjs | Bounded AOI schema, prior prompt and context assembly |
| lib/controller.mjs | Automatic scheduling, cancellation, short dialogue and explicit goal |
| lib/character.mjs | Shared open/end lifecycle |
| lib/server.mjs | Authenticated loopback and existing lab |
| prompts/guidance.txt | Editable prior read before each model call; generated from SYSTEM_PROMPT on build |
| native/Companion.cs | Single-instance WPF pet, observation loop, follow-up and goal UI |
| native/BrowserReader.cs | Read-only Chrome/Edge UI Automation text and limited visible labels |

No new npm runtime dependencies. Host imports are Node built-ins or relative files. Bare Harness package imports previously failed from the WSL UNC checkout; use service injection, not copied runtimes.

## AOI and observation

POST /api/attention requires X-Sage-Token and JSON. Fields: version 1; source pointer/manual/gaze; current epoch timestamp; confidence 0–1; dwellMs; page {id?, title, outline?}; region {id, label, excerpt, rect?}. Rect coordinates are normalized within the visible Document viewport. Gaze is an adapter contract only, not an implemented estimator. Native confidence .85 is a heuristic.

Only pointer events may include adapter: windows-uia; only this adapter may trigger automatic guidance. Bounds: region text 2,400 characters, title 200, outline 12 labels ×120, question 600, goal 200. Unrelated fields, URLs, screenshots and credentials are discarded. Page/document identity, region text and outline affect request identity.

Native reading requires a foreground chrome/msedge top-level window and a pointer hit in that window. A bounded ancestor walk must reach a Document. Password/edit/combo controls and editable ValuePattern controls are excluded before extraction; ValuePattern.Value is never fetched. RangeFromPoint expands to a paragraph and checks actual text rectangles near the cursor, rejecting blank-space nearest-text matches. Directly embedded editors are rejected. Named text/link/button/list/choice elements are a fallback.

Visible labels are a partial overview, not a complete DOM: at most 100 visited elements, 12 labels and a 350 ms checked traversal budget, cached for three seconds. Editable branches are skipped. Unavailable/hidden/canvas content must not be guessed. Mixed-DPI and comprehensive Edge testing remain outstanding.

UIA runs in one MTA worker, not the WPF thread. Pointer checks run every 250 ms, UIA after at least 650 ms of stable position. A stalled provider does not spawn more workers; after 2.5 seconds the observation is cleared. Leaving the browser clears its observation. Hovering the pet briefly preserves context for replying. The lab is excluded from UIA because it has its own producer. No screenshots, profiles or all-tab enumeration.

## Guidance and task context

Automatic mode defaults on per user request. Requires readable native attention, age ≤6 s, confidence ≥.6 and dwell ≥1,400 ms. Automatic calls are ≥15 s apart. At most 128 identity hashes suppress repeat automatic attempts for ten minutes, including errors; no automatic retry. Manual cooldown is three seconds.

The prior prompt combines explicit goal, up to three dialogue turns attributed to their original page, and up to three current-page region summaries of 280 characters. Navigation clears page-local selection and summaries but can preserve task dialogue; old page facts must not be treated as current. Pause/end clears dialogue/selection. Explicit goal is editable and clearable, in memory only. No unrelated Harness conversation is read.

Default response is 1–2 sentences, roughly 40–80 Chinese characters, prompt maximum 120. Provider budget is 240 tokens and display cap 240 characters. If the likely task is sufficiently supported, provide its useful current step directly. If a consequential ambiguity remains, ask one short targeted question and use its answer next turn; do not keep reconfirming or append a question every time. Viewed does not mean understood, and dwell does not establish confusion.

Completed replies are retained across pointer departure, selection/page changes, pending replacement requests and failed replacement requests. A successfully completed response replaces the displayed reply. Explicit pause/end or goal reset clears it. The reply's source label remains visible; replyHistorical distinguishes retained context from live attention. This is in-memory retention, not a transcript archive.

Explicit followup:true plus a nonempty question anchors to the displayed reply's selection, even when a different page is currently live. If no completed reply exists, the last selection is the fallback. The context is usable for ten minutes after completion; expiration leaves the text visible but rejects a follow-up instead of silently switching it to a new page. The prompt labels a frozen context previous-selection and excludes unrelated current-page region summaries. Automatic guidance never uses that fallback.

POST /api/compose {active:true} cancels a pending automatic replacement and suppresses automatic requests while the native input holds keyboard focus. Manual requests remain available. Ordinary region requests are invalidated by a changed region or cleared observation even if the provider ignores abort. Explicit follow-ups survive those pointer changes and the six-second producer lease. Goal reset, pause/end and the 45-second deadline can still cancel them.

Closed systems should work from visible state, with no requirement to upload documentation first. Do not invent hidden business rules or learn by trial and error on real financial/irreversible workflows. Distinguish general UI knowledge from verified page facts. An eventual execution adapter must verify post-action state and support interruption.

## Interfaces

| Interface | Contract |
|---|---|
| GET /api/state | protocolVersion 3, attention/reply, replyHistorical, composing, automatic, goal, canFollowUp |
| POST /api/attention | Publish selection; native stable events may initiate guidance |
| POST /api/guide | {question, followup?} |
| POST /api/automatic | {enabled}; off cancels automatic work, leaves manual guidance |
| POST /api/goal | {goal}; set/clear explicit goal, invalidate old output |
| POST /api/compose | {active}; protect the displayed reply while composing |
| POST /api/clear | {adapter: windows-uia, regionId?}; clear only matching browser selection |
| POST /api/pause | {paused}; cancel and clear short context |
| POST /api/desktop | Open/resume the owned character |
| POST /api/desktop/close | Close and pause; cancel pending work |
| Harness /api/sage-character | Exact authenticated Fetch route; standard RPC envelope; status/open/close; no region text or secrets |

Loopback: 127.0.0.1, ephemeral port, Host/Origin validation, 16 KiB JSON limit and per-run random token. Never print .runtime/bridge.json or include it in packages. Lab token enters via URL fragment, then tab session storage; fragment is cleared.

Client module id equals package name; use only host React and injected services. Register conversation.composer.dock with locale/theme tokens and owned cleanup. No iframe or mock Harness UI. Client uses connection.rpc.call("/api", "sage-character", {action}, signal). Host uses connection.fetch.register for the exact /api/sage-character route and validates the RPC envelope. The installed carrier enforces owner authentication. Do not introduce a second /api interceptor, which conflicts with the API gateway.

The earlier custom connection.rpc.handle channel accessed owner.webServer and failed in the real desktop host with “cannot get property webServer without inject”. The exact Fetch route uses the existing desktop carrier and has passed startup/control checks with the installed Cordis and HostConnectionService classes, without a separate webServer injection.

WPF targets C#5/.NET Framework. A named per-logon mutex allows one production pet. The apparent third leg was overlapping mirrored windows; preserve original artwork. Verification has its own mutex and upper-left placement. Close only owned processes. Never kill active Harness work or hand-edit its profile configuration.

Build native changes with Windows Node after closing the owned character. Build Host changes using scripts/build-host.mjs; its development-only esbuild 0.25.12 installation lives under .runtime/build-tools. The build bundles relative dependencies into a content-hashed entry at the package root (preserving import.meta.url-based asset paths), writes prompts/guidance.txt, updates exports and then writes cordis.patch.yml last. Toggle the bundle off/on through the product manager to load the new entry; confirm the live protocol version. Source edits alone do not invalidate cached ESM imports. Prompt-only changes to prompts/guidance.txt are read per call without reload; synchronize SYSTEM_PROMPT for subsequent builds.

## Sessions and verification

Every model call records its full prompt/context in canonical in-memory session events, then exact timed provider chunks and assistant output. sessions.flush() without a persistence handle does not save durable chats. Do not introduce unsupported event types or describe this as persistent memory.

Run npm test and build with Windows Node scripts/build-native.mjs. verify-browser.mjs uses an isolated temporary Chrome profile and its own fixture only. Native --capture renders only its own window. A local screenshot does not prove Harness Client rendering; an offline answer does not prove live DeepSeek. See verification/RESULTS.md for current evidence.

Primary references: [Harness Desktop](https://github.com/deepseek-ai/deepseek-harness/blob/master/apps/desktop/README.md), [Microsoft RangeFromPoint](https://learn.microsoft.com/en-us/dotnet/api/system.windows.automation.textpattern.rangefrompoint), [Chromium native UIA](https://developer.chrome.com/blog/windows-uia-support-update). Installed Cordis development instructions and service implementations were inspected.

Artwork: [YunYueSama](https://github.com/YunYueSama/codex-deepseek-pet), revision 7661c8b304c5400701f91da01b1a643a207331de. Preserve full custom attribution license and asset notice. Source image bytes are unchanged. Do not add personal absolute directories to distributable files.
