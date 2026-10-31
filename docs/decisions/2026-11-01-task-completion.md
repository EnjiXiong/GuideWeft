# Task completion and timely guidance — 1 November 2026

## Accepted product direction

Optimize correct task completion time and interaction effort. A user provides a goal, a website and optional instructions. SAGE locates the applicable page, explains what to provide at the current step, identifies required materials and missing facts, and helps the person continue after an observed transition or explicit confirmation.

Use a short current-step card, a non-blocking rectangle, or an evidenced page opening at useful moments. Do not require pointer dwell, an embodied avatar or a camera. Keep explanations on demand. The four modules remain, with task/intent reasoning as the core, voice as a priority interaction channel, page grounding as infrastructure and user-camera gaze/face as optional research inputs.

This decision supersedes conflicting priorities in the October 18 specification: learning-oriented acceptance, compulsory camera input, document ingestion deferred behind API/model-hub onboarding, and avatar-dependent presentation. Existing preview-only constraints remain. It does not declare the old proposal completed.

GitHub workstreams: [Vision #1](https://github.com/EnjiXiong/sage/issues/1), [Speech #2](https://github.com/EnjiXiong/sage/issues/2), [LLM #3](https://github.com/EnjiXiong/sage/issues/3), [Intention #4](https://github.com/EnjiXiong/sage/issues/4).

## First implementation slice — SAGE 0.8.0 / protocol 9

- One native task dialog accepts a goal, URL and optional titled guide excerpt. Plain text / Markdown excerpts are bounded to 3,000 characters and 16 evidence chunks. This is not arbitrary PDF/DOCX ingestion or long-document retrieval.
- Guide evidence uses separate d-prefixed IDs, supplied headings and excerpt paragraph locators. Page evidence uses p-prefixed IDs. A guide cannot become a clickable page target.
- The task card shows the current instruction, material requirements, unknown fields, provenance and attributed progress. The model must identify a page target separately from documentary support.
- A new task opens a separate task tab and requests guidance without waiting for gaze or pointer dwell. An explicit current-step refresh and ordinary page transitions reuse the goal and guide.
- A fresh, unambiguous top-level target can receive a click-through rectangle. Automatic cueing does not scroll or steal focus; explicit Locate may scroll. Input, pointer/keyboard action, scrolling, resizing, DOM changes, navigation, dismissal, Stop and a 12-second expiry clear it.
- Open this entry is limited to a freshly observed ordinary link and opens a new task tab. It does not dispatch a business button, fill a form, upload, save or submit. Link heuristics do not establish universal side-effect freedom.
- A user's Completed control records user-confirmed progress and requests the next supported step. It is not independent validation of filled values or successful submission.
- The default native surface is compact. A setting shows/hides the whale artwork without ending the task or browser connection. End still ends the owned session.
- Speech, semantic form verification and full task-plan automation remain future work. WebEyeTrack is preserved; hardware accuracy remains unmeasured.

## Timing and recovery

A task starts with immediate guidance. Subsequent page URL/document transitions can trigger one refresh when typing and clarification are idle. Same-page field completion is explicitly confirmed in this slice. There is no calibrated inference of intention, emotion, difficulty or completion.

Pending questions retain priority. A page change invalidates the old target; it must not reuse historical geometry. A failed automatic refresh stays visible as a recoverable error rather than repeatedly calling the model. Stop cancels guidance and pending navigation work; it cannot undo an action already sent.

Facts, guide excerpts, page observations and model suggestions remain distinct. Guide IDs prove traceability, not correct applicability. Missing or conflicting rules must be reported.

## Evaluation

Use an invented guide/portal pair, a no-guide task and fresh reviewed cases. Compare website + guide, SAGE text + targeting, and the same SAGE with short interruptible voice when implemented. Balance task/condition order.

Primary measures are correct completion and failures, total time including waits, errors/rework, source/page switching and unnecessary interaction. Camera measures and voice quality are secondary exploratory measures. Do not infer a user benefit from passing software tests or synthetic model calls.

Live institutional tests remain fill-only previews with unknown/default values preserved. Private source documents, financial records, credentials, raw participant data and browser capabilities stay outside Git. The test guide and portal are entirely invented.

See the [0.8.0 verification record](../../prototypes/aoi-companion/verification/TASK_FLOW.md) and [next work](../NEXT_STEPS.md).
