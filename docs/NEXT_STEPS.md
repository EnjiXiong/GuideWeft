# Recommended next development tasks

Updated 27 October 2026. Follow the [interaction decision](decisions/2026-10-27-selective-guidance.md), [document-guided portal scenario](scenarios/document-guided-portals.md) and [detailed specification](design/SAGE-Web_agent_spec_en.md). The existing DeepSeek browser loop supports the next newcomer prototype. Broader automation is deferred unless it blocks a selected scenario. Real form tests remain preview-only: no saving/submission, with unknown/default values preserved.

## P0 — Useful guidance from incomplete goals

- [x] Add evidence-linked clarification choices, free-text answering and a defer control; retain the question while attention moves.
- [x] Carry answers into the next turn, expose editable task information, and suppress already addressed questions and unproductive question chains.
- [x] Distinguish visited, explained, explicitly understood and unresolved progress; allow correction and clearing without recovering deleted information from old dialogue.
- [ ] Review minimum-information decisions on fresh portal/document tasks: whether the answer changes the next step, whether the question is answerable, and whether missing rules are identified as evidence gaps.
- [ ] Improve goal refinement when users change direction in ordinary conversation. Current task text is editable; automatic semantic task replacement remains limited.

## P0 — Ground guidance in a document and the current page

- [ ] Build an invented guide/portal pair for a human-operated administrative workflow, with conditional routes, similar labels, source locations and missing-rule cases. Treat reimbursement as one motivating scenario, without copying the real guide or financial records.
- [ ] Bind the next step to an applicable document excerpt and current-page evidence. Keep documentary rules, page state and user facts separate; expose the source/version and abstain on missing or conflicting rules.
- [ ] Validate document-guided interaction through the configured API using synthetic or authorized de-identified material. Keep financial actions human-operated and make the model data boundary clear.

## P1 — Complete and evaluate newcomer journeys

- [ ] Compare guide-plus-browser work with document-grounded SAGE guidance using fresh, reviewed synthetic tasks. Measure correctness, source applicability, switching, time, effort and control. The four informal reports of two-to-three-hour first attempts motivate this work; they are not a measured baseline.
- [ ] Exercise HPC onboarding, one Registry workflow and an API documentation question from incomplete request through clarification, guidance and explicit delegation where requested. Use synthetic data; named live portal checks stay fill-only.
- [ ] Add reviewed trajectories and held-out cases. Record useful/unnecessary questions, repeat burden, unsupported advice, field preservation, reference relevance, Stop behavior, latency and cost. Software checks and synthetic model calls do not establish human UX improvement.
- [ ] Improve query-specific document references with relevant headings/code and source/version/freshness. Keep private portal data out of public searches.
- [ ] Add one silent, dismissible proactive offer with expiry and same-topic suppression. Coordinate typing, clarification and execution; later coordinate speech states.

## Deferred capability work

- [ ] Optional, if time permits: explore local document processing or local inference. The course prototype assumes API access, not local model hardware or deployment expertise; this extension is not required for completion.

- [ ] Extend custom-control/iframe support and general natural-language field binding when a chosen journey is blocked.
- [ ] Validate live Hugging Face candidate discovery using model-card evidence.
- [ ] Add push-to-talk, editable transcription and short interruptible TTS.
- [ ] After camera arrival, calibrate gaze and validate AOI estimates with pointer/manual fallback.
- [ ] Add opt-in cross-session summaries after session-local inspection, correction and clearing have been evaluated.
