# Continuing a task and inspecting menus in 0.21.0

## Behavior

A normal task message such as “我完成了”, “我已经完成了这一项” or “这一步已经完成，请继续” now requests the next supported step under the original goal. SAGE reads the current page first. Empty or invalid native fields contradict the report and remain pending. Present input remains user-attributed, with its correctness unverified. Pending clarification, hypothetical statements, goal changes and Stop retain their respective paths.

The fresh page carries boolean field state. Entered values, file names and validation messages are excluded. File controls receive an explicit selection instruction using supplied materials. Selecting a file requires a separate check of the page's upload state. On the same form, the model can combine the completed step, current field state and original goal to identify the remaining input. A temporary observation/model failure preserves the reported step for a retry, while Stop discards it.

Permitted navigation inspection activates supported native disclosures through their actual click handlers and reads the resulting content. It covers native details, a single ARIA-controlled navigation panel and the existing accordion pattern. Form controls, business buttons and ordinary links are excluded from this inspection. Each equivalent disclosure is visited once within an observation. A selected branch can then be reopened and observed before a child is highlighted. Explanation and locate-only turns remain read-only. A prohibition on Submit applies to that named action.

## Desktop development verification

On 9 November 2026, 173 companion software tests passed. Browser checks used disposable Chrome profiles and tested asynchronous menu loading, duplicate nodes, stale targets, native field state and exclusion of values/file names. They also exercised Stop during a page read, explicit explanation turns, false completion reports, schema handling and retry recovery.

The two publicly disclosed 6 November workflows were reused as development regressions. An early candidate stalled after entering the receipt form, and a redundant menu clue caused a correctly selected visible child to be rejected. Another attempt encountered a provider error. We retained these private synthetic development traces. After correcting the current-form instruction and redundant child-clue handling, both old workflows reached review using the original goal and only “我完成了” after each operator action. The old examples have already informed development.

The final compiled runtime is host-runtime-c16cc2a21321.mjs, SHA-256 c16cc2a21321f81e3373010b3e162ae3a9bc88e4e81d586b077f21e5d1c8c401. Product source was frozen at 6cb602404ae8ef7a6dea6eb2137247d0a0c08869. The separately prepared fresh workflows and scorer are under experiments/continuation-20261109.

## Fresh complete-flow verification

The separately authored visitor-access and document-scanning workflows each ran with a current and an obsolete guide after the final product freeze. All four reached the correct draft review, accepted the correct supporting file and recorded zero submissions. Two required only the original goal and ordinary completion statements. Each visitor run required one extra neutral continuation request after a correctly located select was described only as an instruction to inspect its options. The frozen operator required an explicit option before selecting; it did not test opening the select as initially requested.

The independent replay verified 30 scored observations, 24 completion statements, two neutral continuation requests and a separate false-completion diagnostic. The latter kept an untouched empty field pending. Actual asynchronous menu requests and automatic cue hits were checked independently. These are two synthetic workflows with one run per guide pairing; they do not measure participant efficiency or satisfaction. See the [complete report and replay](../../../experiments/continuation-20261109/REPORT.md).

## Live PBMS preparation

The installed desktop SAGE loaded the existing task X package, its original Word excerpt and facts, and four material references. After the user signed in, the old logout tab had closed and multiple matching PBMS home tabs prevented a unique reconnection. The user kept the intended tab. SAGE reattached to that page.

The package phrase “任何Submit/提交按钮都不要点击” exposed an overly broad menu exclusion. After narrowing that rule to its named action, SAGE itself expanded the student-reimbursement navigation and issued “点击「新建BR」。” The guide and task facts were preserved across the preparation. No submission was performed. The collaborator's later filling experience is still to be reported.

## Loading and reconnecting

Open the SAGE menu, choose 新任务…, then 导入任务包…. Select a package ZIP or its manifest.json and start the task. The package loads the goal, guide and material index. Users choose the physical files themselves on the website.

After a login or tab change, use 设置与工具 → 工作浏览器…, paste the current signed-in page's complete address, then use 重新指引 or R within the SAGE window. The original task and guide remain available. When identical addresses occur in multiple tabs, keep the intended tab or provide a unique current page. The present interface reports ambiguity rather than selecting among duplicate tabs.
