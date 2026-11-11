# Ubuntu browser operation — updated for 0.23.0

SAGE supports the official Harness Chrome provider in isolated-launch mode and an explicitly authorized existing Chrome through Harness's official scoped MCP client. See [P0 behavior, configuration and evaluation](LLM_INTENTION_P0.md) and [verification](verification/P0.md). The older Windows extension path is separate.

In configured broker mode, the independent user service retains the official provider and authorized CDP connection across application restarts. SAGE's scoped client holds only a Unix-socket lease. Carrier permissions remain unchanged; there is no automatic fallback to a new direct Chrome connection. See [measured production restart verification](verification/CHROME_CONNECTION_REUSE.md) and [installation/recovery](linux/CHROME_BROKER.md).

## Ownership

A model-free carrier owns the persistent browser connection. Calls pass through `ctx.tools.execute` and its cancellation pipeline. Only carrier-issued call IDs and a fixed adapter allowlist are admitted. JavaScript functions come from checked-in adapter code; the model cannot supply code or arbitrary selectors.

For an explicit new task or browser-open request, attached mode first reuses an existing tab with the exact requested HTTP(S) URL. Duplicate matches use the provider's existing matching selection when available; otherwise SAGE reports ambiguity instead of guessing. The official provider emulates DOM focus, so focus/visibility reads are not used to choose among duplicate pages. Identity is checked again before accepting the binding. If no match exists, a new task tab is opened. Passive observation remains bound to that task and never follows arbitrary personal-tab focus. Closing SAGE disconnects its scoped MCP client without closing the external browser or any tabs. The official global attach provider must not compete for this connection in the dedicated profile. Isolated launch remains supported.

The private attachment configuration can specify `userDataDir` and `cli`. The pinned official provider's auto-connect mode reads the current Chrome endpoint from that profile, including after a Chrome restart. Legacy loopback `endpoint` configurations remain supported. A provider process alone is not a verified browser connection. A failed connection is shown explicitly; an explicit re-guidance request reconnects only to the last requested/observed URL already open, without replaying navigation or form actions. Chrome's own remote-debugging permission remains required.

A different DeepSeek agent executes an explicit task. Scoped MCP registration is not hidden by `tools.restrict` alone: SAGE filters NativeToolExecutor descriptions and guards every call. The model gets five serial tools:

| Tool | Behavior |
| --- | --- |
| `sage_web_read` | Fresh page identity, accessibility snapshot and observation ID |
| `sage_web_click` | Observed navigation target; prohibited actions are rejected before dispatch |
| `sage_web_fill` | Exact known fact into an ordinary text field/native select as a local preview; normal supported searches remain interactive |
| `sage_web_enter_search` | Enter only in an observed, focused, supported GET search field |
| `sage_web_finish` | Verify the observation, publish a brief result/necessary question and end |

## Fill-only contract

The current Ubuntu executor always enables fill-only mode. Submit/save/approve/upload/destructive controls are forbidden even after confirmation. Unknown buttons are not tried. Known form facts are bound to observed field names; unknown fields and nonempty values are preserved. Select labels must match a unique observed option. Credentials and unsupported controls are rejected.

Form preview changes only the native value property and dispatches no input/change/blur/click events. It verifies the resulting value in fresh evidence. This does not exercise framework state, server validation, saving or submission. Use the synthetic practice portal for those experiments; never infer live-business success from a local preview.

Before any action, check observation ID, age (45 seconds), page URL, document epoch, exact UID and unchanged snapshot line. Same-origin embedded fields are supported; cross-origin fields are rejected. If a dispatched action or its readback fails, lock further mutations for that run. Stop cancels future dispatch but cannot undo an already sent action.

A run is bounded by 12 actions, 24 model steps and five minutes. If the model omits the finish tool, one bounded protocol-repair turn allows only read and finish. It cannot perform more navigation or writes. A `needs_user` result can resume through the authenticated continuation route, preserving the previous task and known facts while obtaining a fresh page observation. Stale continuation IDs and stopped continuations are rejected.

## Evidence and remaining limits

Guidance collects bounded visible text and field labels, not field values. Execution snapshots can contain ordinary field values and URLs, so sessions and diagnostics remain private. Source IDs, page identity and intention revision bind structured guidance to its evidence. References show observed headings/code locations; a source-ID check is not a semantic relevance guarantee.

Unnamed inputs no longer abort the whole observation. Anchors with script-backed or missing URLs are readable and locatable as controls; their scripts are not passed to the model or executed as navigation. Hidden iframe content is excluded. See the [real-portal repair record](verification/REAL_PORTALS.md).

The current observer reads same-origin embedded form evidence, but pointer hit testing inside an iframe, custom form widgets, cross-origin frames and robust long-document retrieval still need work. Popup adoption is deliberately narrow: one new institutional tab during a SAGE action. Navigation heuristics cannot prove that every arbitrary website is side-effect free.

Live checks cover two named portal services and one Registry e-form, not all institutional workflows. Camera gaze, voice, arbitrary desktop operation, uploads and downloads remain outside this increment.
