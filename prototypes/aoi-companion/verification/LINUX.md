# Ubuntu verification — 2026-10-24

This record covers SAGE **0.4.0**, not the earlier Windows extension experiment. Harness is the unmodified official 0.2.1-rc.3 source at `22ddee3792402c3e70ec5f86a63c3e3e895a2f60`. Environment: Ubuntu 24.04, Node 24.22.1, GTK 3.24 / Python 3.12, Chrome 155, official Chrome DevTools MCP 1.9.0, configured DeepSeek model `deepseek-flash`.

## Real integration checks

| Check | Observed result |
|---|---|
| GTK window | A visible, draggable transparent character with one atlas frame, periodic blinking and readable controls. Own-window captures were inspected. |
| Harness controls | Real Web UI rendered one SAGE control group with no console errors. Clicking End, Open, Open again and Stop returned the expected states through authenticated HTTP 200 RPCs. |
| Single instance | Repeated Open left one owned Python process; launching a second native instance exited with code 73 before creating a window. |
| Browser lifetime | The official provider's SAGE-owned headed Chrome remained connected across guidance and multiple delegated tasks. No extension or repeated tab-selection dialogue was needed. |
| Real DeepSeek navigation | Bing search → official DeepSeek site → API docs. Four actual mutations: search fill, Enter, official-site navigation, API-docs navigation. `sage_web_finish` followed immediately. Final URL `https://api-docs.deepseek.com/`, title “Your First API Call”. No extra documentation-section clicks. |
| Real mouse-derived guidance | The OS pointer was placed over a visible paragraph on a local practice portal. State reported `adapter: chrome-cdp`, matching paragraph text and a real normalized rectangle. DeepSeek suggested filling the project name as the next step. |
| Reply retention | Moving the pointer/focus to the character cleared live attention but left the exact completed text unchanged with `replyHistorical: true`. |
| Follow-up | A typed question after pointer departure used the retained practice-page context and returned a short answer about the practice submission. |
| Stop before filling | A DeepSeek-selected ordinary text edit entered exact-action confirmation. Stop ended the task with zero actions. |
| Confirmed filling | Allowing the precise practice-field edit filled “SAGE Linux verification”. A fresh observation supported completion with one action and no form submission. |
| Stop before submit | A separate submit-button task waited for confirmation. Stop ended with zero actions; the practice server reported zero submissions. |

The navigation task used the character bridge and real restricted Harness agent, not a manually driven browser script. The pointer setup and confirmation/Stop controls were exercised by local test drivers against the same endpoints used by GTK; this establishes the backend/UI contract, not a full human usability study. Raw diagnostics and screenshots remain outside Git.

## Automated checks

`npm test`: **28/28 pass**. Existing checks cover bounded AOI, automatic triggering/deduplication, cancellation, dialogue, reply retention, stream parsing and loopback authentication. New checks cover exact form confirmation, changed-page invalidation, Stop during approval, uncertain-write lock, blocked sensitive fields, Linux pointer retention, carrier call ownership and restricted task-tool exposure.

Python compilation and the immutable Host build passed. A non-printing comparison found zero occurrences of the configured API key in repository files. Package inspection excluded runtime credentials and Python caches. The package uses a package-root Loader entry for current Harness Client discovery. The upstream Harness checkout was left unmodified; its earlier source build passed all 10 aggregate gates.

## Limits of this evidence

These tests establish public navigation and operations on an owned synthetic form. They do not establish arbitrary internal-business workflow correctness, side-effect-free links, camera gaze, speech, image/canvas interpretation, existing-login attachment, Edge parity or general desktop operation. Stop prevents new dispatch but cannot undo a browser action already sent. Business-rule uncertainty still requires evidence from the user or the page.
