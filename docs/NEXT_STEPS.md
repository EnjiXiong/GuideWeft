# Recommended next development tasks

Updated 25 October 2026. The starting point is Ubuntu SAGE 0.5.0, documented in the [P0 contract](../prototypes/aoi-companion/LLM_INTENTION_P0.md) and [verification record](../prototypes/aoi-companion/verification/P0.md). The [detailed English specification](design/SAGE-Web_agent_spec_en.md) remains the design reference.

These priorities continue the LLM and intention work. They do not authorize real form submission or draft saving. Unknown information remains blank/default. Use synthetic fixtures for broader mutation experiments and keep live portal values and traces outside Git.

## P0 — Make partial instructions lead to accurate field actions

- [ ] **LLM + intention: bind natural-language goals and clarifications to observed fields.** Keep separate records for the goal, confirmed facts, unknown values and unresolved decisions. Ask for one fact only when it changes the next correct action. Bind each proposed value to its source, field and current observation; never ask the user to resolve an unexplained institutional category. Accept ordinary language instead of requiring technical field names. Preserve existing values and skip an already satisfied edit when continuing a task.
- [ ] **LLM + page grounding: read legacy/custom controls accurately.** Recover actual labels, options, dependencies and same-origin frame context. Distinguish application type from adjacent cluster/status fields, and enrollment from withdrawal. Do not infer choices from nearby text. When the evidence is insufficient, explain that gap and avoid trial selections.

Acceptance example: an incomplete request for HPC access leads to one useful goal/fact question, then supported preview edits with independently checked readback. Unknown/default values remain unchanged, and no save/submit operation is dispatched. This should work from ordinary user input without a developer supplying hidden field mappings.

## P1 — Turn the prototype into a measurable guidance workflow

- [ ] **Evaluation: build a reproducible task runner and reviewed trajectories.** Extend the current 13-case manifest with expected targets, minimum necessary facts and independent outcome checks. Separate development/debug cases from fresh held-out tasks. Record unnecessary clarifications, unsupported choices, field/default preservation, relevant references, Stop/stale-action failures, tool steps, latency and token usage/cost. The existing 40 tests are contract checks, not a user-study result.
- [ ] **LLM: retrieve the right documentation section for the query.** Rank headings, code and parameter evidence by the user's question; retain source/version/freshness and link the supporting location. Evaluate citation relevance as well as valid IDs. Construct public searches only from allowed public terms, with no private portal URLs, field values or credentials.
- [ ] **Intention: add a small editable progress panel and one restrained hint scenario.** Separate visited, explained, explicitly understood and unresolved states. Support correction and clearing. A silent hint must be dismissible, expire, respect same-topic suppression, and stay quiet during typing, clarification and execution. The current automatic-guidance interval does not satisfy this hint-policy goal.

Start with two or three representative workflows and collect reviewed traces before broadening coverage or introducing a more complex intention classifier. Defer cross-session memory until session-level inspection and deletion are reliable.

## P2 — Add the second core experience and input channels

- [ ] **Model platform:** validate a live Hugging Face candidate-discovery task. Given an incomplete query, establish only the constraints that change the result, then show candidate resources with model-card evidence for task, language, hardware and license fit. Do not download, train or claim unobserved benchmark performance. This is the proposed first experience; the current resource cards are synthetic.
- [ ] **Speech:** begin with push-to-talk, an editable transcript and text fallback. Then add short TTS playback with local interruption and cancellation of stale speech. Preserve exact UI labels in transcripts and replies.
- [ ] **Vision, after the camera arrives:** implement calibration and held-out AOI validation on the actual desktop, expose unavailable/uncertain estimates, and retain pointer/manual fallback. Measure target accuracy and correction cost before connecting gaze to the guidance loop. Gaze still grants no execution authority.
- [ ] **Intention extension:** add opt-in cross-session summaries only after the progress panel works. Let users inspect, correct, export and clear the summaries; reacquire the current page instead of replaying stale coordinates or silently reopening private tabs.

## Suggested next slice

Prioritize the two P0 items together with a small repeatable evaluation set. Use the HPC application and one Registry workflow to prove: **ordinary-language goal → one necessary clarification → evidence-bound fields → verified preview → explicit remaining gaps**. Public documentation references are the next low-risk expansion. Camera delivery does not block any of this work.
