# Can VLX-Seek independently plan and complete a web task?

**The independent local-model control is necessary.** The earlier study supplied
a target query and tested target selection; it did not establish whether VLX-Seek
could decide and execute a complete task. Its recorded VLX latency excluded
DeepSeek, so it was not waiting for a DeepSeek plan, but its scope could not answer
the planning question. This report corrects that gap without replacing the earlier
component measurements.

In the new frozen pilot, DeepSeek image planning with VLX grounding succeeded in
24/24 episodes. Independent VLX planning with the same grounder succeeded in 0/24;
a single-call VLX action-and-region agent also succeeded in 0/24. **Both local-only
arms made zero DeepSeek calls.** Their short durations mainly reflect premature
completion claims, not efficient task completion. These findings apply to this
checkpoint, deployment, prompting and synthetic task set; they do not establish
that small visual-language models generally require DeepSeek.

## Design and execution

| Arm | Task decision | Visual localization | API dependency during its episode |
|---|---|---|---|
| `deepseek_plan` | DeepSeek Flash | VLX-Seek | DeepSeek planner only |
| `vlx_plan` | VLX-Seek | Same VLX-Seek | None |
| `vlx_joint` | VLX-Seek action and region in one call | Same call | None |

The first two arms receive identical screenshot/text prompts, goals, guide
excerpts, facts, their own histories and scripted user answers. Neither sees DOM
labels, expected answers or another arm's plan. Their locator, region proposals,
executor, parser, task budgets and scoring are identical. Thus the primary contrast
changes the planner/deployment. The joint arm additionally changes the architecture
to avoid imposing a second local call on every action. It is an efficiency control,
not the same isolated planner contrast.

"Visual-only" here means that page observations come from screenshots, without
DOM text or an external planning model. User goals and supplied instructions are
still text. Image-only region proposals use connected components and fixed geometry;
they contain no semantic labels or prepared next-step query. The model chooses
`click`, `fill`, `ask`, `finish` or `blocked`. The browser executes coordinates only.
Hidden state is reserved for scripted corrections, audit and terminal scoring.

Twelve invented task configurations, in four fictional domains and English/Chinese,
cover standard and conditional routes, materials, record queries, missing or
unavailable facts, missing/conflicting rules, goal/fact correction, and preserved
prefilled values. Two repetitions per arm yield **72 episodes**, not 72 independent
tasks. Task/repeat blocks are seeded and arm order counterbalanced. Each episode
starts from fresh browser state and empty history. Budgets are 12 decisions,
2 questions and 150 seconds; individual responses are limited to 60 seconds.

Success requires the correct actual review/status state, route, values and material
status, or an appropriately blocked outcome. A model's completion claim alone is
insufficient. Correction cases also require that the correction was exercised.
Scripted human replies are immediate; physical user time is not measured. No real
portal, real data or final submission is involved.

The [freeze](freeze.json) was created at **2026-11-01 14:50:21.033 UTC**. The single
formal attempt started at 14:50:21.365 and ended at 14:58:48.985 UTC, including model
loading and warmups. All 72 scheduled episodes completed. There were no transport,
worker or episode-budget failures and no formal retries, fallback, selected reruns
or prompt changes. The 15 frozen inputs still match their hashes.

## Deployment and independence

The desktop uses an RTX 5060 Ti with 16,311 MiB VRAM. The local model is
`omlab/VLX-Seek-1.5-10B`, revision
`6d1925f932ee6f0a8790b15420f403ee8f8e8f6a`, with the pinned official implementation
`710d4b1b8f267bbc68b0d52986e155dbc1f5236e`. Its language linear layers use NF4 with
BF16 compute; visual modules and the output head remain BF16. SDPA is used without
the optional optimized attention kernels. Loading took 11.61 s and allocated
10.64 GB; that startup cost is excluded from episode timings. This is a deployed
10B grounding-specialized model, not a tested 0.6B/3B model or an author-speed
reproduction. Full details are in [environment.json](environment.json).

The API arm uses `deepseek-flash`, image detail `original`, thinking disabled,
temperature 0 and 192 output tokens. All returned model IDs were `deepseek-flash`;
the provider does not expose a fixed weight revision. Local planning also uses
deterministic decoding and 192 tokens; shared grounding permits 128 tokens. Current
official [DeepSeek image input](https://api-docs.deepseek.com/guides/vision/) allows
both planners to receive screenshots instead of giving one privileged DOM text.
The [official VLX model](https://huggingface.co/omlab/VLX-Seek-1.5-10B) and
[implementation](https://github.com/om-ai-lab/VLX-Seek/tree/710d4b1b8f267bbc68b0d52986e155dbc1f5236e)
provide the local image/prompt interface. Inspection of the pinned forward path
confirmed image encoding also occurs when no bounding boxes are passed to the
separate planner.

Only the comparison coordinator reads the credential needed for the API arm.
The resident local child accepts no credential path, imports no API client, and
disables Python socket connections after offline loading. Requests are serial.
Every local-only episode also asserts that the actual API-call counter does not
increase. There is no DeepSeek plan in local history, no concurrent API wait and
no cloud repair of a local decision. The reported 122 API calls exclude two
unscored development warmups; both scored local arms independently remain at zero.

## Results

| Endpoint | DeepSeek planner + VLX | VLX planner + VLX | VLX joint |
|---|---:|---:|---:|
| Correct whole-task outcome | 24/24 | 0/24 | 0/24 |
| Actual DeepSeek calls | 122 | **0** | **0** |
| Actual local calls | 94 | 52 | 47 |
| Structurally valid decisions / attempts | 122/122 | 38/38 | 42/47 |
| Premature/incorrect `finish` episodes | 0 | 24 | 19 |
| Questions / redundant known-fact questions | 4 / 0 | 0 / 0 | 0 / 0 |
| All-attempt median elapsed seconds | 13.660 | 4.746 | 4.625 |
| Successful-episode median seconds | 13.660 | Not estimable | Not estimable |
| All-attempt mean elapsed seconds | 12.323 | 3.436 | 4.533 |
| Failure-penalized mean seconds | 12.323 | 150.000 | 150.000 |

The DeepSeek arm's 24 correct outcomes include 18 completed review/status tasks
and six appropriately blocked tasks. The latter can finish quickly; the median
therefore describes the declared mixture of tasks, not one standard form.
Validity measures action-schema compliance, not action correctness. A valid
`finish` on an empty form is a task failure.

The local separate-planner arm produced only 14 clicks and 24 finishes: no fill,
question or blocked decisions. Its incorrect finishes occurred at home (10),
on a form (10), or at the record-query page (4). The joint arm produced 23 valid
clicks and 19 incorrect finishes, plus five rejected decisions: three violated the
value contract and two the target contract. No valid fill/question/blocked action
was produced in that arm either. Missing required questions, wrong routes and
values are retained as overlapping failure labels in the published data.

For example, both repetitions of `t00` show the local planner correctly clicking
Standard request, then returning `finish` on the still-empty form. The joint arm
does the same through its selected visual region. DeepSeek instead fills the three
supplied values, opens Review details, checks that state, and finishes. The local
failure is therefore observable beyond a parser mismatch. A separate post-run
replay of all published control hits reproduced **72/72 recorded outcomes with
zero model calls**, including actual final values and terminal failures in
[terminal-audit.json](results/terminal-audit.json). Replay does not add experimental
trials or remeasure model latency.

Mean measured stages per attempted episode, in seconds:

| Stage | DeepSeek planner + VLX | VLX planner + VLX | VLX joint |
|---|---:|---:|---:|
| Planning | 4.846 | 2.227 | — |
| Grounding | 6.646 | 0.981 | — |
| Joint decision/localization | — | — | 4.242 |
| Screenshot/reset observations | 0.512 | 0.158 | 0.196 |
| Action dispatch | 0.167 | 0.022 | 0.037 |
| Pixel proposals | 0.150 | 0.047 | 0.057 |

These totals include different trajectory lengths. They cannot establish intrinsic
per-call planning speed: a model that stops after one or two decisions does less
work. No local episode succeeded, so there are no paired successful trajectories
from which to estimate a completion-latency advantage. Per-episode accounting
leaves at most 5.9 ms in ordinary coordinator overhead.

![Task success, observed durations, measured stages and failure penalty](results/planning-comparison.png)

The prespecified failure penalty assigns 150 s to any failed episode; it is an
analytic score, not a measured 150-second wait. The task-cluster bootstrap mean
for DeepSeek is 12.323 s, with a descriptive 95% interval [8.658, 15.505]. Each local
arm's penalized difference from DeepSeek is +137.677 s [134.495, 141.342]. This
ranking depends on the declared penalty and should be read alongside success and
observed durations, not as a standalone user-experience claim.

## Uncertainty, development and limits

Analysis uses 10,000 paired task-cluster resamples with seed 20261102, averaging
the two repeats within each of 12 configurations. These configurations share
templates and are a convenience set, not a random sample of web tasks. Every
observed task cluster has the same success contrast, so its empirical bootstrap
interval collapses to −100 percentage points. **That degeneracy does not imply
zero uncertainty about unseen tasks or true model success rates.** No population
equivalence, noninferiority or universal capability claim is supported. Complete
numeric outputs and intervals are in [TABLES.md](results/TABLES.md).

The development task was separate but shared the portal template. Three development
attempts are retained: the first exposed unnecessary strict-null schema failures;
the second exposed premature finishes and Python-literal formatting; the third
used the final common parser and explicit completion instructions. The parser
accepts harmless omitted nulls, a non-executed reason, and literal `None`/booleans
without model repair. Both local arms still failed the final development task.
The common prompts and all evaluation inputs were then frozen before the formal
attempt. No successful-development selection is concealed.

The model-free harness checks covered 16 observed page states, proposal coverage,
coordinate filling/navigation, correct terminal state, and rejection of wrong
values/premature completion. An initial process-cleanup timeout occurred after the
checks passed; the browser stdin shutdown was corrected and checks rerun before
freezing. No primary model outcome was discarded for this development issue.

Limitations include one grounding-specialized checkpoint, one quantization and
hardware setup, one common prompt rather than separately optimized policies,
simple high-contrast controls, two repetitions, short contexts, shared templates
and no independent human annotation. Prompt adherence, planning, field-value use
and stopping behavior are jointly tested; the contrast is not a pure measure of
latent reasoning capacity. The observer sees no DOM, but the task guide/facts are
supplied directly. Corrections update context explicitly, so these results do not
measure free-text intention extraction. Deployment is not an OS-level network
sandbox; the zero-API result is supported by the worker path, Python connection
block and actual call counters.

These results do not validate real-site form autonomy or human efficiency, and
this experiment does not change installed SAGE's permitted real-page actions.
The original component report remains useful within its narrower scope. LLM and
Intention issues stay open for independent local-planner reliability and recovery;
this pilot alone is not evidence to close those capabilities. A subsequent study
should use an instruction-following general VLM and new independently reviewed
tasks, keeping these failed cases as development/regression evidence rather than
reusing them as a fresh held-out benchmark. Real microphone testing remains deferred.

## 中文结论

你的质疑指出了上一轮对照缺失的关键环节：给定目标再定位，不能回答模型能否自己
规划完整任务。上一轮 VLX 的计时本身不包含 DeepSeek 等待，但不能拿那个结果判断
纯小模型是否可以替代规划器，也不应据此结束整个规划方向。

这次增加了真正的独立对照：① DeepSeek 看截图规划、VLX 定位；② VLX 自己看截图
规划，并使用相同定位器；③ VLX 一次调用同时决定动作和位置。后两组既不接收
DeepSeek 计划，也没有 DeepSeek 调用或失败后的云端修复。两种独立规划器拿到相同
截图、目标、指南、用户信息和各自历史；判分读取实际终态，而不是相信“已完成”。

冻结后的 12 个合成任务、每组两遍，共 72 轮全部保留。三组正确终态分别为
**24/24、0/24、0/24**，后两组 DeepSeek 调用均为 **0**。尝试耗时中位数分别为
13.660、4.746、4.625 秒，但后两项主要是提前宣告完成的耗时，不能称为完成任务
更快。典型失败是打开空白表单后就返回 `finish`，没有填写已知信息。

因此，本次只能说：**当前 VLX-Seek 10B 的 NF4 配置与这套提示，在这些任务中没有
表现出足够的独立规划能力。** 不能推出“小视觉模型都不行”或“必须依赖 DeepSeek”。
VLX 是偏视觉定位的检查点，量化、提示和任务类型也可能影响结果。独立规划对照已
补齐，但可靠的本地规划与恢复能力尚未交付，LLM / Intention issues 继续保持打开。

公开内容包含冻结协议、完整逐轮指标、动作记录、终态复核、失败和可复现统计。
没有上传 API key、私有运行日志、真实网页资料或录音；没有进行真人语音测试。
