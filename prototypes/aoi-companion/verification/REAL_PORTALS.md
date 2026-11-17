# Real-portal connection repair — 4–5 November 2026

SAGE 0.17.1 repairs the reported inability to use the already open PBMS and
myPortal pages. It does not establish end-to-end reimbursement or grade-query
success, nor a user-study benefit.

## Failures and changes

- The saved Chrome WebSocket endpoint had expired. The private configuration
  helper now records the explicitly configured local profile; the pinned official
  Chrome DevTools provider resolves its live endpoint with auto-connect. Chrome
  permission remains required. During diagnosis the desktop was locked; the user
  unlocked it and allowed the connection. We did not restart their Chrome.
- Creating a provider process previously marked the browser connected before a
  successful page read. Connection failures now remain disconnected with a
  recoverable message. Explicit re-guidance may reconnect to an already open,
  exact requested/observed URL; it never replays form actions or navigation.
- New tasks previously always created a separate tab. Explicit task/browser
  opening now reuses a matching existing page after an identity check. The
  official MCP's current `Title (URL)` output is handled alongside legacy bare
  URLs. An initial candidate that only parsed bare URLs opened duplicate tabs;
  the titled-output regression and final zero-new-tab check cover this failure.
- An unnamed input or checkbox caused `null.trim()` and aborted the entire page
  observation. This was reproduced in real isolated Chrome before the fix.
- PBMS uses anchors with JavaScript or no `href` for its menus. These were
  filtered out, leaving only the welcome heading. They are now read and located
  as controls, without executing their scripts or treating them as navigable URLs.
- Repeated SIS labels made label-only targeting ambiguous. A local DOM-node
  registry now binds the observed target; detached or changed nodes are rejected.
  Node IDs stay in the carrier snapshot and are omitted from model evidence.
  Hidden iframe contents are excluded.

The provider emulates DOM focus. A trial focus-based duplicate-tab heuristic was
removed after inspecting that behavior. SAGE uses an existing matching provider
selection or a unique exact-URL match; otherwise it reports ambiguity. Passive
observation still cannot follow arbitrary personal tabs.

## Verification

| Check | Observed result |
| --- | --- |
| Node regression suite | 139 passed, 0 failed |
| Native Python compilation | Passed |
| Isolated real-Chrome DOM checks | Unnamed controls, field reading, value exclusion, script-menu reading/locating, blocked script navigation, hidden-frame exclusion, duplicate-label targeting and detached-node rejection passed |
| myPortal live read and SIS instruction | 24 evidence items; DeepSeek identified the observed SIS entry and Locate displayed its cue on candidate `8ef5d690df80` |
| PBMS live final build | 12 evidence items, compared with only the welcome heading before menu repair; loaded the private task-X/Word-guide context, obtained a supported next step and located the Common menu |
| PBMS task-tab reuse | Final installed task start created 0 additional page targets |
| Host build/install | Final immutable entry `host-runtime-9a0af1690ad5.mjs`; official Harness plugin manager, dedicated SAGE service restarted |

The live checks read page metadata and labels and displayed removable cues.
They did not fill, upload, save, approve or submit anything. Private portal
state, the supplied Word guide, financial codes, browser capabilities and logs
remain outside Git. An unchanged empty diagnostic duplicate tab was removed;
the final PBMS work page is open and the task-X context is loaded. No microphone
recording was started by these checks.

Retained failures and limits:

- A request phrased as “query my GPA” produced insufficient-evidence guidance
  despite the visible SIS label. The explicit SIS request subsequently passed.
  This semantic task-routing failure remains open; the latter is a connection
  and targeting check, not a successful GPA lookup.
- One later guidance attempt returned a DeepSeek request failure. A subsequent
  PBMS request succeeded. Provider reliability is not established by that retry.
- Duplicate URLs without a matching provider selection require user resolution;
  SAGE does not infer the intended tab from emulated focus.
- These checks did not exercise a complete PBMS form, attachment upload, nested
  or cross-origin form workflow, or the full grade-query path. Existing preview
  and submission restrictions remain. The collaborator trial and formal study
  are separate from these engineering checks.

Reproduce the software checks with `npm test`, native Python compilation and
`SAGE_TEST_CHROMIUM=/path/to/chrome node scripts/check-portal-reader.mjs`.
The last command starts an isolated synthetic HTTP fixture and temporary Chrome
profile; it does not use an institutional account.
