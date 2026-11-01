# LLM and Intention course-project scope

The current delivery target is the useful basic capability and measured component
comparison requested on 1 November: publish 0.11.0, remove avoidable model calls
and waits, publish that implementation, compare VLX-Seek against the baseline, and
record the evidence before closing the LLM/Intention workstreams. The broader
proposal remains a research direction; this checkpoint cannot establish human
efficiency without a participant study.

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
