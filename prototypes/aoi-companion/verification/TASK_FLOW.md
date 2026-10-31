# Task-guidance verification — 1 November 2026

Desktop SAGE **0.8.0**, bridge protocol **9**, Host `./host-runtime-eead688d8cf7.mjs`. Existing Harness and DeepSeek configuration retained. This release includes the 0.7.0 vision integration and 0.8.0 task-guidance increment. The measurements below describe the tested desktop build.

## Checks performed

| Check | Result and scope |
|---|---|
| Companion regression suite | **72 passed**, including guide bounds, source/target separation, no-dwell task start, attributed completion, typing-aware page transitions, cancelled opening/generation, pause retention, material retention/expiry and one bounded schema repair |
| Native Python and Host build | Passed; installed bytes matched source for 10 runtime artifacts |
| Isolated real Chromium | Field evidence survived its preceding label; editable value excluded; rectangle was click-through; input and DOM changes removed it; stale targets rejected; existing value preserved |
| Native task window | Opened and visually inspected on the desktop; current action, materials, locate/dismiss, completion, input, Stop and optional settings rendered |
| Actual configured model: entry | `deepseek-flash` selected the invented application link, cited the guide and listed the project-summary requirement; **3.698 s** in the final check |
| Actual configured model: continuation | Opened that observed link in a new task tab, retained goal/guide, selected the purpose field, cited the applicable rule and showed project-summary material; **3.347 s** |
| Target action | Installed Locate returned a visible rectangle on the purpose field; no form values were written and no file uploaded/saved/submitted |
| Runtime after checks | Task window and separate synthetic browser left available; camera off; original logged-in-browser attachment configuration restored |

The timings are two development observations, not a latency benchmark or human efficiency result. Both final model responses passed on the first attempt. One schema-only repair is implemented and covered by focused tests; the final successful walkthrough did not need it.

## Initial failures and fixes

- A guidance response failed evidence validation. The prompt did not fully specify the source-list budget and material citation shape; those contracts are now explicit.
- A subsequent form-page response used a non-array/missing citation field and was rejected. The next-step example was made consistent, and one bounded repair can correct schema using only the same evidence. The repaired output must still pass validation; network failure/cancellation never triggers this retry.
- Another trial omitted the material list after navigation despite citing the same material rule. Task state now retains a previous documentary material only while its source is cited again, and clears it when support or user facts change.
- The package installer initially reused stale local package contents. Official remove/re-add corrected the cache, and installed byte comparisons verified the final artifacts.
- Review of the installed Harness source caught an unsupported request-header reason in the first retry implementation. Same-series retries now inherit the original envelope.
- The original Chrome debug marker pointed to an unreachable endpoint. Model validation used a separate invented-task browser on the desktop; no private portal was inspected.

## Limits

The supported guide input is a titled plain-text/Markdown excerpt, at most 3,000 characters / 16 chunks. There is no general PDF/DOCX ingestion, long-document retrieval or proven semantic rule-applicability checker.

Rectangles resolve fresh, unambiguous top-level DOM evidence. Embedded/custom widgets, broad screenshot grounding and universal website support remain open. Page URL/document transitions can trigger one refresh; same-page completion currently requires a user confirmation. Confirmations remain attributed to the user, never independent verification of filled values.

Materials are model-proposed requirements backed by source IDs. IDs establish traceability, not semantic correctness or proof that the user possesses/uploads a file. This increment does not read editable values for guidance.

Speech and voice cloning remain unimplemented. Real-camera precision and gaze/face experience inference remain unvalidated. No user study or real financial task was performed.

## Reproduction

Run `npm test`, `python3 -m py_compile native/companion-linux.py` and `npm run build:host` with the established Node 24 runtime. Start `node scripts/task-practice.mjs` for the invented portal.

Run `SAGE_TEST_CHROMIUM=/path/to/chrome node scripts/check-task-browser.mjs` for isolated DOM checks. Run `node scripts/check-task-installed.mjs /private/path/to/bridge.json` only on an empty test session with the synthetic browser connected. Never print/share the bridge capability or run the test by clearing someone's active task.

Private runtime logs, screenshots and browser settings stay outside Git. The guide and portal under `fixtures/task-guide/` are invented. The preview-only constraint on existing live form tests remains unchanged.
