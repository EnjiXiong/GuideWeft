> Historical Windows verification. For the current Ubuntu 0.4.0 implementation, see [LINUX.md](LINUX.md).

# Verification record — 0.2.2

Checked on 2026-10-21, Asia/Singapore. Reports in this directory use synthetic page content. They do not contain bridge tokens or model credentials.

## Installed integration

- Desktop: **DeepSeek Harness 0.2.1-rc.2**, build `332895e0f7c9d4dbfb29729f5eb367fa263ff986`.
- The companion and optional browser-control bundle were installed through the official Desktop CLI into the existing profile.
- The prior UNC dependency-resolution problem was resolved by removing bare Harness imports. The later `webServer without inject` failure was resolved by replacing the custom RPC carrier with an exact authenticated `/api/sage-character` Fetch route.
- The complete Host plugin started with the installed Cordis and HostConnectionService classes. Status / close / open passed; a non-owner request was rejected with 403. This used the actual installed classes, not a substitute implementation.
- The current bundled Host was loaded through the product's plugin switches. Its **live bridge reports protocolVersion 3**. No further user restart was needed for this update.
- Client controls target the installed session-scoped composer dock. The empty, sessionless home was inspected and does not expose that dock. Rendering and button clicks inside an established Harness conversation have not yet been visually verified; the Host control route checks above do not substitute for that check.
- The existing configured DeepSeek route and credentials are reused through injected services. No key was printed or copied into the project.

## Retained replies and actual model

**20 automated tests pass.** New retention cases verify:

- A completed reply survives pointer departure, navigation, a pending replacement and a failed replacement.
- A follow-up uses the displayed reply's original page even when another page is live. Expired reply context is rejected instead of silently replaced with the new page.
- Typing focus cancels a pending automatic replacement and suppresses new automatic requests.
- An explicit follow-up can finish after the pointer leaves or changes page.
- Explicit pause still clears the reply and context.

The actual running plugin was then exercised with **deepseek-flash** on four synthetic cases. `live-guidance.json` records replies and timings. All four calls completed; observed latency was 480–1,047 ms for this small sample, not a performance benchmark.

The revised prior produced a short choice question for a newcomer without a task, then used the answer to give the application-records route. It did not suggest creating a business record to discover the user's goal, invent time filtering from a status-filter label, or choose an undefined financial category. The model-selection case gave the relevant task filter but also included an unnecessary preference against opening details; prompt quality is not exhaustively evaluated.

The same live check confirmed that clearing the selected region and navigating to an unrelated synthetic page preserved the reply. A subsequent follow-up stayed bound to the displayed reply's original region. These requests used no real business content. Fixture context was cleared afterward and the character was reopened.

## Native character and browser reading

Windows .NET Framework compiled the updated WPF executable. A separate verification window loaded the unchanged artwork and rendered its own **340 × 540** window. In the captured state, the observation had already been cleared, yet the reply remained visible with “保留回复”. `native-window.png` was visually inspected; the text, input and controls fit. Capture renders only that window, not the desktop.

A named mutex prevents duplicate production windows. The apparent extra leg was caused by overlapping mirrored instances; the original two legs and tail were preserved. Verification windows use a separate mutex and upper-left placement.

`browser-reader.json` records an earlier same-day actual Chrome 155 check using an isolated temporary profile and a local fixture:

- Paragraph and button text matched the intended UIA target.
- Editable and password fields were excluded; their values were not returned.
- Native pointer dwell → UIA → bridge → automatic offline guidance completed once.
- A second production instance exited without overlapping the first.

That browser-reading check preceded the reply-retention change. The retention update did not change BrowserReader.cs. Edge, mixed-DPI multi-monitor behavior and every custom web control have not been comprehensively tested. The old lab checks also passed, but a local lab or native screenshot does not prove Harness Client rendering.

## Optional browser execution backend

`browser-executor.json` records **@playwright/mcp 0.0.80** checks:

- Extension-mode protocol initialization and tool discovery passed.
- Scripted read → click → fresh read → fill → fresh read passed in an isolated Chrome fixture.
- No existing user tab was attached and no actual business page was modified.
- DeepSeek choosing and executing those tools through the Harness agent loop was **not** tested.

The backend bundle is installed. This is not completed takeover from the character. Existing-tab connection still requires the browser extension and tab selection; delegation scope, enforced action boundaries and a unified stop path remain integration work. See BROWSER_CONTROL.md. Ending the character does not stop a separate Harness browser-agent session.

## Data, artifacts and remaining scope

The package dry run passed: 45 files, including the native executable, exactly one current Host bundle, editable prior, Client UI, role artwork and its full upstream license. No .runtime files, bridge tokens, credentials or node_modules are included.

The original image Git blob hashes are unchanged:

- `idle-front.png`: `e19f88b5826aba89ea2aa0d086d31d40c9def912`
- `spritesheet.webp`: `40cc21039ac43d21c0f1a9e01e0cc05a1c3e5cbd`

Retained replies, goals and task context are in memory only. Auxiliary model sessions do not have durable persistence enabled. There is no webcam gaze estimator, voice input, screenshot understanding, general desktop executor or persistent conversation archive. Closed-system guidance remains evidence-limited and does not guarantee that a business operation is correct.
