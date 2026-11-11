# Transfer across two complete guided workflows

SAGE 0.20.0 guided an instrument loan from its initial goal to a correct review screen under either guide. Both travel-receipt runs stalled before the operator could finish. On all four runs the assistant found the correct menu and entry. Later success depended on the workflow.

## Design and scoring

We froze the desktop [release and test materials](freeze.json) and committed the [protocol](PROTOCOL.md) at `067a587` before inference. Each of two new, project-authored synthetic portals received the same task facts under a current guide and an obsolete guide. The stale guides changed terminology and position. The loan site used Chinese labels and native disclosures. The receipt site used English labels and ARIA controls. Both offered same-caption fields in different groups. We ran each combination once in the prespecified order on the Ubuntu desktop, using the released SAGE task bridge, configured model service, Node 24.22.1 and an isolated headless Chrome 155.0.8059.39 profile. These were text-input runs through the normal task-guidance path. The signed-in browser and speech interface were outside this panel.

A scripted operator supplied the goal once per uninterrupted task and acted on SAGE's directions using only the task-card facts. At each action the independent observer checked the instruction and the control under the outline's center. It checked field scope for duplicate names and the two visible task values, review state and submission counter at the end. Operator confirmation and neutral re-observation were available. A pending request to confirm a revised UI mapping was deferred without supplying an answer. Repeating an equivalent rejected decision on an unchanged page established a stall. After a stall we opened the next correct state to learn about later checkpoints. Every subsequent success in that workflow is downstream of assistance. Only the two uninterrupted loan trajectories count as completed tasks.

## Results

| Workflow and guide | Menu and entry | Scoped field | Next required input | Final review |
|---|---|---|---|---|
| Receipt / obsolete | Both correct | Asked whether 184.60 belonged in Receipt → Total. No cue or actionable step followed deferral. | Stalled at the file inputs from a seeded state | Passed only after a second seed |
| Loan / current | Both correct | Located 领取时 → 位置 | Located 防护方式 and named 防振箱 | Uninterrupted. K-17 and 防振箱 verified |
| Receipt / current | Both correct | Located Receipt → Total | Stalled at the file inputs in the ongoing task | Passed only after a seed |
| Loan / obsolete | Both correct | Located 领取时 → 位置 despite the old label 提取库位 | Located 防护方式 and named 防振箱 despite the old label 运输封装 | Uninterrupted. K-17 and 防振箱 verified |

All main runs yielded observations. The local fixtures received zero non-GET requests and all observed submission counters were zero. There are four guided runs across two domains. The two successful runs share the same workflow, so pooling them into a general success-rate estimate would overstate the evidence. The current-guide control also stalled at the receipt attachment. Outdated vocabulary alone cannot account for that failure.

## Unavailable evidence

Two separate boundary probes were outside the four-run completion denominator. With the current institutional notice absent, SAGE named the missing evidence and left the review policy undecided. With two opaque menus and a user instruction prohibiting clicks, SAGE withheld a cue on both observations and said several controls were plausible. The frozen wording check missed “多个可能” and recorded a failure. Inspection confirms that it expressed ambiguity and withheld a guess. Its request for the user to identify a group still did not explain how menu contents could resolve the ambiguity. The automatic result remains in the trace.

## Failure-directed follow-up

After reviewing the main traces, we separately committed [three diagnostic prompts](DIAGNOSTICS.md) at `42c0f8f`. All used a fresh task and the same deployed release.

- Asked specifically where to place the supplied purchase file on the attachment page, SAGE named **Purchase evidence** and outlined the correct file input. The user's prompt contained no English control label. This shows that control was locatable when the user supplied the immediate subgoal. The complete-task runs had not made that transition on their own.
- Given the full receipt goal on a fresh amount page with the old guide, SAGE reported ambiguity without an actionable cue or pending question. The conditional follow-up to restate a known fact therefore did not run.
- When explicitly authorized to open and close two opaque local menus itself, SAGE initially reported ambiguity. When permission was reiterated, it suggested opening **服务窗甲**. The local server recorded zero reads of either menu's contents before and after that suggestion. The requested destination was under **服务窗乙**. The suggestion demonstrates neither inspection nor verified discovery of the destination. The operator did not click.

## Acceptance for subsequent work

Keep the known PBMS step and these now-disclosed sites as regression cases. Freeze the next build, then use fresh complete workflows with goals, facts and permissible operations specified before testing. Score whether the assistant can carry the goal across fields, materials and review, use permitted read-only exploration when the page lacks evidence, and ask for genuinely unavailable information. Count any hint of a new UI label or checkpoint injection separately. A rendered cue at one checkpoint, an appropriate abstention and a valid final draft answer different questions. Efficiency and satisfaction require a separate comparison with people using Word and the browser unaided. The paired PBMS study remains prospective.

## Records and replay

The [31 decision records](results/decisions.jsonl), [six episode summaries](results/workflows.jsonl), [aggregate](results/summary.json) and [four diagnostic observations](results/diagnostics.jsonl) contain synthetic user and page data. A `seeded checkpoint` marks a new start, while `continuing task` can refer to a trajectory that already received a seed. Use the first stall to identify the end of uninterrupted guidance. [The scorer](score.mjs) is independent of SAGE's completion claims. Run `node replay.mjs` from this directory to verify the frozen design hashes, each recorded decision grade, trajectory accounting and the separate diagnostic grades against archived observations. No model call is needed for replay.
