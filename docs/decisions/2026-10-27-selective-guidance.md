# Selective clarification and continuous guidance

Date: 27 October 2026. Ubuntu SAGE 0.6.0, bridge protocol 7.

## Priority decision

The existing DeepSeek browser loop is sufficient for the next course prototype. Broad custom-control support, general field mapping and long-task automation move behind the newcomer experience. Fix execution when it blocks a selected scenario. Keep explicit delegation, Stop, readback and no-save/no-submit boundaries.

Carry a newcomer from an incomplete goal to one useful step. A clear request receives guidance immediately. A question should resolve a specific difference in the next route. Missing institutional rules are an evidence gap; do not ask a newcomer to invent them.

## Evidence considered

Read the three referenced AIAA4435 chats, the complete questionnaire design, the 21 October aggregate analysis, literature findings and relevant KB records. Source documents include `问卷完整设计与题目.md`, `问卷结果与完整分析.md`, `project_design/literature/methods_findings.md`, `negative_findings.md` and `.knowledge/NOTES.md` in that course's materials. Related work is associated with [AIAA4435 PR #1](https://github.com/AlanW558/AIAA4435-Project/pull/1). No raw questionnaire, participant records or private portal data are copied into SAGE.

The AIAA4435 study collected 15 PICO participants' ratings in fixed Native → Execute-first → Always-ask → Selective order. Seven preferred Selective, five Execute-first, one Native and two had no preference. Selective had lower interruption/effort ratings than Always-ask; its advantage over Native was not established. Fixed order, small sample, researcher-summarized reasons and missing linked task logs limit causal and objective performance claims. These are design leads, not evidence that SAGE improves user experience.

- [Rao and Daumé, ACL 2018](https://aclanthology.org/P18-1255/): question ranking considers whether an expected answer is useful. SAGE adopts an explicit “which next decision changes?” field, without implementing their learned estimator.
- [Testoni and Fernández, EACL 2024](https://aclanthology.org/2024.eacl-long.16/): model uncertainty and human clarification-seeking can differ. Evaluate actual model trajectories as well as question quality.
- [Ren et al., CoRL 2023](https://proceedings.mlr.press/v229/ren23a.html): KnowNo uses calibrated prediction sets for help seeking. SAGE's bounded checks are heuristic, with no conformal guarantee.

AIAA4435's reversible avatar-editing exception is not transferred to internal portal mutations. Unknown form values remain blank/default. Guidance never creates execution permission.

## Implemented interaction

1. The first explicit request can establish visible task text. The Goal control replaces it. Help mode remains independently user-correctable.
2. A question has a stable missing-fact key, its decision relevance, and optionally two or three evidence-linked answer choices. The native character displays choices, free text and **Skip for now**. An answer continues guidance only.
3. The backend rejects unknown evidence IDs. It suppresses previously addressed keys/text, equivalent normalized outcome descriptions and more than two consecutive questions without a ready response. These safeguards are not semantic-equivalence or calibrated information-value estimates.
4. Pending questions hold automatic replacement as the pointer moves. Skipping or answering “I do not know” records a deferred question without creating a known fact or another model call.
5. A session-only **Task and progress** panel exposes user statements, outstanding questions and the suggested next step. Regions are `visited`; ready guidance can mark them `explained`; only user feedback marks `understood`. `unresolved` remains separate. A suggested action is not an executed action.
6. Users correct/remove statements, change progress labels or clear the task. Editing clears old dialogue and displayed guidance, cancels in-flight generation and prevents deleted facts returning from hidden history. Memory is bounded and not persisted across sessions.
7. Fresh-page continuation can use current evidence with attributed prior dialogue. The API default still anchors historical follow-ups; the native current-page option switches evidence only when a newly observed page is available.

User statements are data, not tool arguments or authority. The model cannot edit user-confirmed memory or mark understanding. The executor is unchanged. Automatic guidance still lacks the proposal's complete silent-offer/expiry/dismissal hint policy.

## Validation and remaining work

Contract tests cover retention, stale choices, answer/defer continuation, question budgets, evidence checks, deletion, late-response cancellation and progress semantics. Real DeepSeek checks use synthetic portal/document evidence. Valid IDs alone do not prove semantic support.

Before claiming UX gains, review newcomer trajectories and measure useful/unnecessary questions, answerability, interruption, effort, control and satisfaction separately from task outcomes. The AIAA4435 items are project-specific single questions, not a validated composite scale. A comparative study needs a recorded balanced order and linked task logs. Camera arrival is not a dependency.
