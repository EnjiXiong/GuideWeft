# Document-guided work in complex portals

Date: 27 October 2026. Scenario and development direction; not a completed 0.6.0 capability or financial advice.

## Problem and motivation

Some unfamiliar portals have a usable guide, but completing a task still requires repeated switching between instructions and the website. The user must locate the relevant rule, determine which branch applies, translate it into the current form, and remember what remains unresolved. SAGE should bring the applicable evidence to the current step while the person stays in control.

The project owner informally asked four people about their first FYP reimbursement using the AI Thrust PBMS guide. They reported approximately two to three hours to complete the process. These are informal retrospective reports, not timed observations, a representative baseline, or evidence that SAGE will save a particular amount of time. A later study should establish comparable starting points and task boundaries.

Reimbursement is one motivating case of **document-guided, human-operated portal work**. Other applications include service requests and administrative forms with private manuals. Document-free newcomer guidance remains part of SAGE; available documentation adds evidence rather than becoming a prerequisite.

## What the guide suggests testing

The supplied August 2026 guide was inspected through its text locally. Its embedded screenshots have not been visually reviewed or extracted into this repository, and its applicability to the current website has not been verified. The following are sanitized workflow patterns, not instructions for a real reimbursement:

| Pattern | Guidance problem | Synthetic validation case |
|---|---|---|
| Multiple stages, screens and confirmations | Identify the next applicable step and expected observation | Resume a partially completed example without claiming an unobserved step is complete |
| Different routes for purchases and services | Ask only for the fact that changes the route | One route-changing question followed by a cited step |
| Nearly identical budget/category labels | Resolve the distinction from the source; user facts alone cannot supply a missing rule | Use fictional Category A/B and a fictional allowance history; abstain when the definition is absent |
| Different supporting-document types | Locate the requirement that applies to the current case | Explain an example attachment requirement without reading real receipts or correspondence |
| A separate route for a specialized procurement type | Avoid applying the general guide outside its scope | Identify the applicable section or explicitly report a scope mismatch |

Fixtures must use invented institutions, categories, thresholds and documents. Do not copy staff names, contacts, account or fund identifiers, policy amounts, private links, receipts, approvals or screenshots. The original DOCX stays outside the repository.

## Intended interaction

1. Start from the user's goal, current page and selected guide/version. An incomplete request is acceptable.
2. Distinguish three kinds of evidence: the page shows the current state; the document supplies applicable rules; the user supplies personal facts and preferences. None substitutes for the others.
3. Show one useful next step, its relevant condition and a source location. Use the document title/version and a stable section, paragraph or verified figure locator; do not invent page numbers or infer unreadable screenshots.
4. Ask one concise question only if an answerable missing fact changes the next step. Keep an unknown personal value unknown. If a rule is missing, inconsistent or potentially outdated, identify the evidence gap rather than asking the newcomer to invent the rule.
5. The person performs the action. Refresh page evidence before continuing. Keep the question, source and progress available across pointer movement and interruptions; distinguish suggested, observed and user-confirmed progress.

The small character window should show a short instruction with an expandable source excerpt. The user should be able to inspect the basis, correct a fact, defer a question or return to the document. Citation presence alone does not establish correct applicability.

## Confidential-work boundary

For reimbursement and comparable confidential tasks, the intended assistant is **local and advisory**. The person chooses options, enters values, uploads files, signs, saves and submits. The assistant has no write tools for this scenario. Pointer attention and a request for guidance never grant operation authority.

**Current SAGE 0.6.0 uses cloud-backed DeepSeek through Harness. It does not implement or validate this local-only route and must not be used with real reimbursement content under this scenario's requirements.** The original guide has not been connected to that SAGE model path. Existing explicit browser delegation remains a separate capability for its authorized test scenarios.

A local-only route must cover document parsing/OCR, indexing, retrieval, inference, page evidence, user facts, caches and diagnostic records. It must fail closed when the local backend is unavailable: no cloud fallback or external search containing private content. Provider selection alone is insufficient; inherited tracing, embeddings and telemetry also need review. Start with deterministic local section retrieval if a small local model is not yet dependable. Small model size is not evidence of reliability.

Development can continue on invented documents and synthetic pages using the configured model, with the data boundary stated explicitly. Real confidential content is gated on a tested local data path. Existing real-portal test authorization remains fill-only with no save or submit; this document does not authorize any reimbursement operation.

## Next milestones

- [ ] Build a small synthetic guide and portal pair with traceable sections, conditional branches, similar labels, attachment requirements and deliberately missing/conflicting rules.
- [ ] Add a source record and retrieval interface: document identity/version, locator, excerpt, applicability, and source-to-page mapping. Separate documentary rules from user facts and current-page observations.
- [ ] Implement an advisory local-only profile with write tools disabled and a local parser/retriever/model path. Verify no private-content egress, including failure and fallback paths, before using confidential material.
- [ ] Demonstrate a complete walkthrough from an incomplete goal through a useful question, cited next step, human action, page refresh and interruption recovery. Do not mark a suggested action as completed.
- [ ] Review fresh trajectories for rule applicability, unsupported advice, unknown-value preservation, and correction/deletion of remembered information.
- [ ] Run a small comparative user evaluation against guide-plus-browser use; retain consented raw records privately and publish only sanitized aggregates and synthetic examples.

This work extends the [selective-guidance increment](../decisions/2026-10-27-selective-guidance.md). Document ingestion, local inference and document-grounded walkthroughs are still planned; 0.6.0 supplies the bounded dialogue and editable session-progress foundation.

## Evaluation

Evaluate the whole interaction, not just whether the model can click a control. Tasks should include finding the next step, choosing the applicable branch, distinguishing similar labels, checking required material, resuming after interruption, and handling a missing rule versus a missing user fact.

Measure task correctness and omissions, citation support and applicability, unsupported recommendations, useful/unnecessary questions, repeated questions, document/page switches, completion time, perceived effort and control. Record the task start/end definition and separate active work from waiting. For confidential trials, also verify the absence of assistant writes and private-content egress. A reduction in switching is not sufficient if accuracy or control deteriorates.

Use fresh reviewed cases and balanced condition order. The informal four-person reports motivate the study but are not its control group. Keep raw questionnaire responses, participant-level logs, screenshots, actual forms and source documents outside Git; release only approved aggregate findings and synthetic fixtures. Neither the existing software tests nor the AIAA4435 findings establish a SAGE reimbursement benefit.
