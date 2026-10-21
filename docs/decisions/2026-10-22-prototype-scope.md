# Current scope and prototype status

Recorded 2026-10-22. Read this together with the [detailed English proposal](../design/SAGE-Web_agent_spec_en.md). This note records subsequent user decisions; it does not replace the proposal's four-module goals or claim they have been completed.

## Direction retained

SAGE-Web helps newcomers orient themselves, discover useful functions and progress through unfamiliar complex websites, including closed internal systems without public documentation. Explaining a selected paragraph is one possible response, not the complete product. A missing manual must not block assistance from the visible page. Missing business rules must not be invented or discovered by trial submissions.

The four workstreams remain **vision**, **speech**, **LLM**, and **intention / adaptive guidance**. They contribute to one product and share the proposal's page, attention, utterance, help-decision and response contracts. Their proposed complete schemas are broader than the current prototype protocol.

## Subsequent decisions

| Topic | Current decision | Relation to the October 18 proposal |
|---|---|---|
| Model and host | Use the user's configured DeepSeek provider through DeepSeek Harness. | Resolves the prototype's LLM/host choice. The API-documentation demo site remains an independent selection. |
| Product surface | A desktop whale character embodies the attention-aware assistant; Harness provides its plugin host. | A concrete integration experiment alongside the proposed extension/panel architecture, not proof that all browser contracts are implemented. |
| Attention input | Keep pointer dwell as the current proxy; integrate ordinary-webcam gaze later. | Does not remove the webcam contribution from the four-module course product. |
| Responses | Use task/background, page evidence and dialogue; give one useful step or one necessary clarification. Keep responses short and use the answer to a clarification. | Refines presentation and intent precedence. Do not turn onboarding into mechanical explanation. |
| Retention | Preserve completed text while the pointer leaves, navigation occurs or a replacement is pending/failed; anchor follow-ups to the displayed reply. | Supersedes any interpretation that page invalidation must erase already displayed text. Invalidate live geometry and pending ordinary requests separately; retained text is historical context. |
| Delegated operation | Explore takeover only when the user explicitly delegates a task, with scoped tools and interruption. | Extends D02 and the original exclusion of autonomous web operation. Ordinary attention and guidance still confer no execution authority. |

## Implemented and verified snapshot

The prototype is [aoi-companion 0.2.2](../../prototypes/aoi-companion/README.md), tested with Harness Desktop 0.2.1-rc.2 on Windows. It includes a single-instance WPF character, active-browser UI Automation text extraction at mouse dwell, automatic bounded guidance through the configured DeepSeek model, short task dialogue, an editable goal and prior, typed follow-ups, retained replies, cancellation and a token-authenticated loopback bridge. No provider key is stored in the project.

Twenty unit/integration tests passed on October 21. Actual Chrome fixture reading, native rendering and four synthetic DeepSeek guidance cases were also checked. These are bounded engineering checks, not accuracy claims or a completed course evaluation. See [verification evidence](../../prototypes/aoi-companion/verification/RESULTS.md).

Harness Client Open / End controls are implemented in a session-scoped composer slot. Their Host route was tested with the installed Harness classes; visual verification inside an established conversation remains outstanding. A sessionless home does not render the slot.

## Remaining integration

- Vision: webcam calibration and measured AOI mapping, screenshot/manual fallback, current page-region highlights and broader coordinate/version handling.
- Speech: ASR, editable timed transcripts, TTS and a local interruption/cancellation path.
- LLM: full evidence retrieval/binding and structured validation, richer page understanding, complete scenario evaluation, and a verified delegated browser-agent loop.
- Intention: independent help-policy state, visible modes and correction, controlled hints, inspectable knowledge/progress and opt-in recovery across sessions.

Playwright MCP 0.0.80 was prepared as an optional Harness backend. Extension-mode initialization/tool discovery and scripted actions on an isolated fixture passed. An existing user tab and a DeepSeek-selected tool loop have not been verified. The character still has no execution tool or takeover button. Ending it does not stop a separate Harness browser-agent task. See [browser-control integration](../../prototypes/aoi-companion/BROWSER_CONTROL.md).

The main course experiences remain API-documentation onboarding and one model platform (Hugging Face first, ModelScope as an alternative/transfer target). Canvas remains a smoke test. Reimbursement is a later authorized, evidence-backed stretch case, initially using a sanitized sandbox. Neither closed-system guidance nor a working browser tool establishes zero-error business operation.
