# LLM and Intention course-project scope

> **Scope correction:** the prior component-comparison checkpoint did not answer whether a visual model can independently plan and complete tasks. The LLM and Intention issues have been reopened for this gap. See the [independent planning results](../../experiments/planning-control-20261101/REPORT.md). Historical capability evidence below remains valid within its stated scope.

The published 0.11.0/0.12.0 increments provide the bounded capabilities below.
The initial component comparison did not justify closing independent planning
work. The [subsequent task-level control](../../experiments/planning-control-20261101/REPORT.md)
compares matched screenshot planners and a single-call local agent over 72
synthetic episodes. DeepSeek planning + VLX grounding achieved 24/24 correct
outcomes; both local-only VLX architectures achieved 0/24, with no DeepSeek calls.
Premature completion dominates the failures. This completes the missing experiment,
not the delivery of reliable independent local planning. Issues #3/#4 remain open
for that capability and recovery, without generalizing one checkpoint's failures
to all small visual-language models. Human efficiency remains unmeasured.

## Delivered capability and acceptance evidence

| Capability | Implementation / evidence | Boundary |
|---|---|---|
| Goal + selected website + optional guide | [Task flow](../../prototypes/aoi-companion/verification/TASK_FLOW.md) | Titled plain-text/Markdown excerpt, 3,000 characters / 16 chunks; source locators identify supplied sections |
| Current instruction, required materials and evidence | Task card, separate page/guide IDs, structured validation; [guidance experiment](../../experiments/task-efficiency-20261101/README.md) | Citation validity is checked mechanically; semantic support is evaluated on invented cases and reviewed responses |
| Locate/open the relevant entry | Fresh DOM target, ordinary-link task tab, reacquisition after navigation | Top-level unambiguous controls; no form submission or automatic business-control clicks |
| Progress and next step | Explicit attributed user confirmation and fresh page observations | User-confirmed completion remains distinct from independently checked field contents |
| Default efficient interaction | [HUD](../../prototypes/aoi-companion/verification/HUD.md), contextual primary action, retained pending choice, on-demand explanation | Dragging preserves the bound browser/task; it does not infer a new task from another window |
| Goal replacement and interruption recovery | [Intention](../../prototypes/aoi-companion/verification/INTENTION.md), identity/revision guards, Stop and fresh evidence | Literal quoted replacement; uncertain interpretation holds old actions |
| Correction/deletion and fewer calls | [Efficiency](../../prototypes/aoi-companion/verification/EFFICIENCY.md): conservative local routes, single-fact edits, 30-second guarded reuse, call counters | Complex language uses model fallback; reuse always reacquires page evidence; no general semantic cache |
| Model comparison | [Frozen experimental protocol](../../experiments/task-efficiency-20261101/PROTOCOL.md) | Intention, target selection and guide reasoning have separate estimands; visual grounding is not a replacement for all LLM reasoning |

The software checks include 101 Node tests for 0.12.0 and ten actual installed
development scenarios. The earlier 0.11.0 checkpoint also records 17 Python tests
and 18 native GTK scenarios. Tests with mocked audio do not establish physical
speech performance. Historical first-attempt failures remain in their records.

## Research extensions outside this basic-capability checkpoint

- Participant task-completion time, effort, errors and control; a balanced
  website-only / SAGE text / SAGE voice comparison after speech hardware is ready.
- Unrestricted PDF/DOCX ingestion, long-document retrieval and independently
  reviewed institutional applicability across unfamiliar portals.
- Independent ready-to-submit verification for explicitly supported fields,
  broader iframe/custom-widget coverage and long-session recovery.
- General intention recognition, calibrated uncertainty, cross-session memory
  and consented exploratory camera signals.

These extensions must not be checked off as experimental successes. The frozen
computational pilot supplies component accuracy/latency evidence and recorded
failure modes; it does not demonstrate a human-efficiency gain. Real microphone
testing remains deferred until the microphone is connected. Keys, user documents,
real screenshots, recordings and private runtime traces remain outside Git.
