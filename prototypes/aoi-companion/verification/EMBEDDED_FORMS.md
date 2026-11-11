# State-aware continuation on embedded forms — 0.22.2

## User-reported failures

The collaborator could not continue from an existing PBMS BR detail page even though line-item and attachment controls were visible. Subsequent feedback identified two further problems: SAGE repeated choices the user had already made, and treated a page as complete while purchase/project description and payment information were missing. These are formative feedback, not formal user-study measurements.

The screenshot and live page contain private financial information. Record identifiers, account details, screenshots and complete private guide contents are retained outside the repository.

## Causes established on the real site

1. The outer PBMS address remains unchanged while the visible same-origin iframe changes. The original observer did not represent that document transition adequately.
2. Legacy captions are plain adjacent text, short paragraph blocks or table header cells. The original reader missed them. On the new-form entry it returned 21 evidence items but zero fields despite the visible BR-type select.
3. The 24-item evidence budget was crowded by shell navigation and unassociated labels. On the user's authorized existing detail page, a same-page comparison against the frozen 0.21.0 reader returned 24 items but omitted the visible line-item action. The revised reader retained that action and relevant grouped navigation.
4. Completion was not consistently constrained by actual checked/empty/required states and observation coverage. The real partial new form had already-checked declarations, an empty required description, unnamed auxiliary fields and a custom payee group whose contents had not been verified.
5. A 0.22.0 live clarification answer bypassed the fresh grounded task-guidance route. It returned an instruction to inspect the domestic-invoice tab but no automatic cue. This failed attempt is preserved; the developer did not use manual Locate to count it as a success.

## Changes and boundaries

- Current content and grouped navigation take priority over the outer shell. Bare unassociated labels cannot become actionable controls. Shared caption inference is used by both observation and cue revalidation; entered values and option text cannot create a caption.
- Visible same-origin direct-child iframe identity and readiness participate in task-page identity. Reload/replacement and transient loading are distinguished from ordinary typing. Unsupported frames remain an explicit observation gap.
- Native fields carry empty, required, invalid and checked-state evidence. A choice already in the requested state triggers fresh planning under the original goal. Both checking and unchecking have explicit desired states. A filled value is not silently overwritten or treated as semantically verified.
- Empty required/invalid fields block whole-form completion claims. Coverage records unnamed, omitted and unsupported fields and custom groups. Even complete visible coverage does not itself establish task completion, financial correctness, attachment receipt or business eligibility.
- Completion reports re-read the page. A repeated identical evidence/reason state exposes the gap instead of looping. No task time or turn limit was added.
- Translated choice guidance must name a current option and cite an exact guide/task phrase. The software checks membership and the source quote; the model interprets semantic equivalence.
- Answering a clarification now records the answer and uses the same fresh-observation, validation, replanning and automatic-cue path as other task continuation. Failed rereads preserve the answer for retry; Stop discards late results.
- Task Stop also invalidates continuations waiting on cue cleanup. Deliberate reconnection can recover a uniquely matching original tab; ambiguous tabs still require disambiguation.

The reader does not inspect hidden account values or infer completed custom payment sections from the presence of an Edit button. A selected local file is not proof that the server received it.

## Version and software checks

The independent-workflow product freeze was commit 98787651223cb262578935b12061c1bd5a5a73fd, version 0.22.1.

- Host: host-runtime-213dafae6b06.mjs
- Host SHA256: 213dafae6b064c8c5678a23334d93f7838200f81d6f40a8e014beb6e05b28bbb
- Package SHA256: 00f902d4b45386461780bf0ed28b694b7e47d42e7c9ed5f0cfba098b855398c5
- Companion tests: 236 passed, zero failures, zero skips.

Checks cover legacy labels, evidence allocation, iframe reload/replacement/readiness, checkbox state, incomplete coverage, empty required fields, contradictory completion wording, original-goal continuation, clarification with fresh automatic cue, failed reread recovery, and Stop races. Disposable-browser checks are distinct from live PBMS validation and from human testing.

## Independent workflows and retained failures

The initial 0.21.1 candidate failed both conditions of a new embedded workflow at its legacy select, after correct service-entry navigation. The exact failure and a DOM-only causal diagnosis are retained in [embedded-continuation-20261109](../../../experiments/embedded-continuation-20261109/REPORT.md). Those cases became development/regression cases.

A different workflow was then created and frozen independently. Its case labels and answers were not disclosed to the product implementer before collection. The final clarification correction came from the separate real PBMS failure, before inference on that new case. See [state-aware-continuation-20261110](../../../experiments/state-aware-continuation-20261110/REPORT.md) for the exact freeze order, raw results and replayable scoring.

On 0.22.1, both guide conditions reached the intended review page through eight actual cued actions, with correct independently checked fields and server-received material. Neither changed the prechecked item or submitted. However, neither met the preregistered explicit terminal-instruction criterion; each needed a neutral extra request without resolving that endpoint. Therefore the strict whole-workflow result is 0/2, while the independently checked page/data endpoint is 2/2. The review checkbox event does not prove that a person read or understood its contents. A separate first-run HTTP 502 model failure is retained as an infrastructure interruption.

These runs establish neither general reliability across websites nor user satisfaction. The terminal interaction and actual human continuation remain open.

## Additional completion-answer audit and 0.22.2

Read-only code review found two further bypasses, reproduced without model calls: answer-only responses skipped completion validation, and an unrelated request containing “modify” could bypass protection for a checked choice when the optional explicit checked state was omitted. Commit 36eb67f fixes both. Answer-only requests already read the current page; they now also constrain unsupported completion assertions while preserving ordinary explanations. Change intent must identify the actual choice, and cannot be supplied by the model's own wording or a negated user request.

All 244 companion tests passed, including 106 tests in the affected suites. The 0.22.2 build is b6d06c3, host-runtime-8679b4077cb1.mjs.

- Host SHA256: 8679b4077cb1de19d737b8f6b10d55524dc3408d930375c95131693759deccf6
- Package SHA256: 3087e3a460a379a91e89613da064d355e11dc536da0cbbb7ec8c952a67b87722

The independent 0.22.1 results above are not relabelled as a fresh experiment on 0.22.2. Its already-disclosed task is now regression material.

## Desktop deployment and real-page acceptance

The user explicitly authorized query/open of the screenshot's existing BR for read-only inspection. Following unlock and attachment, 0.22.1 automatically instructed 点击「境内 发票信息」。 The independent cue hit was that exact tab inside the visible iframe; no manual Locate was used.

Switching back to the user's existing, partially filled new-form view triggered fresh guidance under the original goal. Already-checked declarations were preserved. SAGE instructed 填写「总描述」。 The automatic rectangle hit the text input adjacent to 总描述:. The developer left it empty and sent 我完成了; SAGE retained that field and the completed-step count remained zero. Read coverage still reported two unnamed fields and one unsupported custom group. Payee details were not verified. No form value was written, and no Save or Submit action was taken. See the [sanitized observations](embedded-forms-live-20261110.json).

The description step did not retain a suggested value and its expected observation referred to “上述文字”; this remains an instruction-quality issue, separate from correct target location and rejecting false completion. The whole real financial workflow and collaborator usability were not tested.

0.22.2 was then checked on the same partial live form after the user unlocked and allowed attachment. It automatically cued the empty description again. Leaving the field empty and reporting completion again kept the description step with zero completed records. A direct answer-only question about all information being complete explicitly said it was not: the description remained empty and required, and the payment section still needed checking. The response's wording about an unexpanded group is model interpretation; the observer established an unsupported custom group, not its contents or expansion state. No value, Save or Submit action was performed. The original task/guide remain loaded, SAGE is connected, and the current description cue was restored.

A temporary process-held idle inhibitor was used after automatic locking recurred, then explicitly released. The developer's separate diagnostic browser connection was also closed. Persistent lock settings were not changed. The user separately objected to repeated Chrome Allow prompts: the application still owns and loses its provider connection on restart. Keeping that connection across application restarts is now being addressed separately; the successful form checks do not establish that connection issue is solved.
