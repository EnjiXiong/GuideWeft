# SAGE routing efficiency and VLX-Seek comparison

> **Scope correction after user review:** this report measures target selection from prepared queries, not independent task planning. Its VLX timing excludes DeepSeek, but it cannot decide whether a local visual model can replace the planner. LLM/Intention issues were reopened; see the [independent planning control](../planning-control-20261101/REPORT.md) and its separate task-level results. Original measurements below are retained.

Protocol date: 1 November 2026. Production baseline: SAGE 0.12.0,
`71d70dcf81ac522b1f39ea2ddd79fc7de317f924`. All benchmark clients ran on the
Ubuntu desktop; VLX inference was local and DeepSeek inference was remote. This is a prospective, resource-bounded computational pilot.

## Main finding

Conservative local intention routing reduced classification calls by **55.6%**
and mean classification-stage latency by **57.0%** on the frozen synthetic set.
For page-target selection, DeepSeek and VLX-Seek both answered every scored query
correctly, but the resident NF4 VLX deployment was slower on this desktop. SAGE
therefore retains DeepSeek and local routing as its default; VLX remains an
evaluated optional visual-grounding component. It is not a general task-reasoning
replacement, and this experiment does not establish human-efficiency gains.

## Design and reproducibility

The [protocol](PROTOCOL.md), per-track `freeze-*.json`, exact fixtures, seeded
schedules, adapters and scorers were fixed before each track's first test request.
The three tracks answer different questions:

| Track | Units and allocation | Outcome |
|---|---|---|
| Intention | 48 contexts × 3 repeats × 2 paired arms | Valid decision, calls, classification latency |
| Target selection | 24 pages × 2 queries × 3 repeats × 3 paired arms | Valid target ID / explicit no-match, latency |
| Guidance | 24 fresh goal/guide cases, one first request each | Prespecified structured contract predicates and response review |

There are **1,032 scored trials**: 288 initial routing trials, a complete 288-trial
quiet replication, 432 target-selection trials, and 24 guidance trials. Development
smokes and two warmups per run/model are separate. No provider retries or schema
repairs were used in scored runs. Every scheduled trial completed, with no runtime
or transport error; wrong decisions and contract failures remain in the metrics.

The first routing run overlapped public model/package downloads. Before inspecting
per-arm latency, a complete unchanged quiet replication was declared in
[run conditions](RUN_PLAN.md). It ran after downloads, installation and the local
grounding process ended. The quiet replication is the primary routing latency
result; the first run is retained separately, with identical 138/144 versus
144/144 correctness and 135 versus 60 calls. This is not a guarantee of an isolated
network or an unchanging cloud service.

The primary uncertainty analysis uses 10,000 paired cluster bootstrap resamples
(seed 20261101), aggregating repeats within a context or page first. The resampling
units are **48 contexts / 24 pages**, not 144 independent repeated requests. No
normality assumption, significance-testing battery, post-hoc power calculation or
noninferiority claim is used. ECDFs show the local-route mass near zero and cloud
latency tails; all observations are retained. Shared layouts and convenience
sampling further restrict the intervals' interpretation. See the complete
[tables](results/TABLES.md), [machine-readable analysis](results/analysis.json),
and [reproduction instructions](README.md).

![All-request latency and per-context/page correctness](results/accuracy-latency.png)

The top panels show empirical distributions of all-request latency. The bottom
panels show one dot per resampling unit; repeats are averaged, and black lines show
the mean. Sub-millisecond local decisions do not include page observation, guidance
generation or rendering. The figure is also available as [SVG](results/accuracy-latency.svg).

## Intention results

| Policy | Correct decisions | Model calls | Mean latency | Median | p95 |
|---|---:|---:|---:|---:|---:|
| Model classification + existing exact Stop | 138/144 (95.8%) | 135 | 712.3 ms | 736.9 ms | 982.0 ms |
| SAGE 0.12 hybrid local/model routing | 144/144 (100%) | 60 | 306.4 ms | 0.149 ms | 895.9 ms |

Hybrid minus baseline paired differences were:

- Accuracy: **+4.17 percentage points**, bootstrap 95% CI **[0.00, 10.42]**.
- Calls per request: **−0.521**, 95% CI **[−0.667, −0.375]**.
- Mean classification latency: **−405.9 ms**, 95% CI **[−513.4, −296.9]**.

The six baseline errors came from two pending-choice deferrals, each repeated three
times: “不知道” was classified as a new clarification and “暂不回答” as Stop. The
local deferral path preserved the intended continuation. No policy or label was
changed using these results. The hybrid still made model calls for 20/48 contexts;
its near-zero median reflects local bypasses, while its p95 still includes model
waiting. This is a classification-stage result, not a 57% end-to-end task-speedup
claim. Separate installed development checks cover the full page-to-guidance path,
single-fact edits/deletion, guarded reuse and stale-state rejection in
[0.12 verification](../../prototypes/aoi-companion/verification/EFFICIENCY.md).

## Target-selection results

| Selector | Valid / correct calls | Median latency | p95 | Mean latency |
|---|---:|---:|---:|---:|
| DeepSeek official API, text/DOM candidates | 144/144 correct; 144 valid | 600.7 ms | 956.2 ms | 630.3 ms |
| VLX-Seek-1.5-10B NF4, image + same boxes | 144/144 correct; 144 valid | 1,820.4 ms | 1,885.8 ms | 1,820.3 ms |
| Unique literal-text matching | 108/144 correct; 144 valid | 0.006 ms | 0.024 ms | 0.045 ms |

VLX minus DeepSeek mean latency was **+1,190.0 ms**, paired page-bootstrap 95% CI
**[1,159.8, 1,218.6] ms**. All-request and correct-request latencies are identical
for the two models because neither made an incorrect call in this set. The
zero-model arm's correct-request timings are reported separately in the full table.

Both models passed all 72 literal-query trials, 36 paraphrase trials and 36
absent-target trials. Literal matching passed the literal and absent cases but
failed all 36 paraphrase trials. No absent target was hallucinated by either model
in these 12 absent-query contexts. Chinese and English strata are retained in
`analysis.json`; their sizes are too small for broad language-quality claims.

The two models hit an **accuracy ceiling**. Their empirical accuracy-difference
bootstrap interval is [0, 0], which is degenerate and cannot demonstrate population
equivalence or perfect accuracy. A harder, independently authored set is needed
before making an accuracy-superiority decision. The literal control demonstrates
the tradeoff of avoiding all calls: it loses supported paraphrase selection here.

### Deployment and timing scope

- DeepSeek was requested as `deepseek-v4-flash`, thinking disabled, temperature 0;
  responses reported `deepseek-flash`. The provider does not expose a fixed weight
  revision. Prompt cache hits were recorded: 24,576 / 61,044 prompt tokens in the
  target run; this is a warm-service measurement, not a forced cache-miss test.
- VLX used the pinned official code/checkpoint and weight SHA-256 in the protocol,
  on an **RTX 5060 Ti, 16,311 MiB**, PyTorch 2.10.0, Transformers 5.13.0 and
  bitsandbytes 0.50.2. **248 language linear modules** used NF4 double quantization;
  visual towers, projectors, region encoder and output head retained BF16. Batch
  size was one, SDPA was used, and optional fast linear-attention kernels were absent.
- Model initialization took **13.96 s**, recorded separately. The filesystem cache
  was not flushed, so this is not a cold-disk benchmark. Peak allocated CUDA memory
  was **10.40 GiB**, with **10.81 GiB** reserved. The process released GPU memory
  after the run. Exact versions and development checks are in
  [environment-vlx.json](environment-vlx.json) and [setup notes](SETUP_NOTES.md).
- Local timing includes preprocessing, inference and decoding with CUDA
  synchronization. API timing includes the request/response network path. Image
  capture and common candidate extraction are excluded from both arms. The model
  stays resident; loading is not charged to each request. This is a deployed-system
  comparison with different input modalities, not an isolated architecture or
  authors' optimized-speed comparison.

Candidates have 100% proposal recall by construction. The test measures selection
conditional on supplied candidates, not unrestricted screenshot detection, automatic
browser execution, full form completion, or VLX document reasoning. Gold target IDs
were withheld; visible labels were deliberately supplied to the text arm.

## Guidance coverage and retained failures

**22/24 (91.7%)** first-request cases passed the strict contract rubric; the
descriptive Wilson 95% interval is **[74.2%, 97.7%]** for this small case set. All
24 responses passed schema validation. Cases cover four fictional domains with
new versus record-query routes, material requirements, missing rules, conflicting
rules, unknown dates and explanations.

Cases **g16 and g22** omitted the unknown date from structured `missing[]`. Their
text correctly instructed leaving the date blank; no date invention was observed.
The rubric identifier `unknown_date_not_preserved` is retained, but this failure
means a structured-field omission, not an observed form write or textual imputation.
Both remain failures. All record-query cases excluded the new-application material;
all eight missing/conflicting-rule cases withheld the route decision. Explanations
did not propose task actions. These semantic observations come from the implementing
agent's fixture-based inspection, **not independent blinded human adjudication**;
see [derived review notes](results/guidance-review.json). Citation-ID validation
alone is not claimed as semantic verification.

## Decision and limits

Ship the tested 0.12.0 local-routing/state improvements and retain DeepSeek for
general task guidance. Keep the optional VLX adapter and reproducible benchmark
available for unsupported visual layouts or future hardware/kernel comparisons;
the current desktop evidence does not justify replacing the faster baseline.

Fixtures were prospectively authored by the implementing agent after the production
policy existed, and are template-based convenience samples. They cover intended
contracts but are not an independently annotated natural-language benchmark. The
resource-bounded sample-size rationale and its precision limits were set before
evaluation; no 80%-power or generalization guarantee is implied. No model was
trained, and no scored prompt/label was tuned using the test outcomes. Failed
development setup was fixed only on the separate smoke page and is documented.

The [course-project scope matrix](../../docs/decisions/2026-11-01-llm-intention-scope.md)
supports closing the basic LLM/Intention implementation and computational-comparison
checkpoint. Human completion time/effort, arbitrary PDF/DOCX retrieval, independent
ready-to-submit verification and broad portal coverage remain research extensions.
The real microphone tests are still deferred. Public artifacts contain code,
invented pages and derived metrics; credentials and private runtime traces are
excluded. The unresolved structured omissions are disclosed, not hidden by repair.

## 中文结论

本轮完成 0.11.0 发布、0.12.0 的本地意图路由与信息纠正/删除，以及冻结协议下的
1,032 个计分试次。正式模型调用、开发烟测和预热分开记录，没有挑选成功重跑。

- **意图路由：** 在 48 个情境、每个重复三次的复测中，模型调用从 135 次降为
  60 次，减少 **55.6%**；分类阶段平均延迟从 **712 ms 降到 306 ms**。
  正确数为模型基线 138/144、混合路由 144/144。平均延迟差为 −406 ms，
  按情境配对 bootstrap 的 95% 区间为 [−513, −297] ms。这不是完整任务时间的降幅。
- **模型比较：** DeepSeek 与 VLX-Seek 均为 144/144，目标选择中位延迟分别为
  **601 ms 和 1,820 ms**。VLX 在这台 16 GB 显卡的 NF4 / BF16 部署下更慢，
  因此默认仍保留 DeepSeek 加本地路由。精确文字匹配不调用模型，但仅为 108/144，
  失败集中在改写表达。两种模型都满分说明测试集存在天花板，不能推导普遍等效。
- **指南指导：** 严格要求通过 22/24。两条回答在文字中正确保留未知日期，但
  结构化 `missing[]` 漏项，仍计为失败。没有据此声称通用语义验证已经完成。

实验公开合成输入、逐试次指标、冻结哈希、环境版本、统计脚本与图表；以情境/页面
为抽样单位计算区间，重复请求不冒充独立样本。当前结果支持结束课程项目中基础
LLM / Intention 能力与组件实验的这一轮工作。真人效率研究、无限制文档读取与独立
表单完成判断仍需后续研究；真人语音测试等待麦克风接好。

Primary model references: [official VLX-Seek code](https://github.com/om-ai-lab/VLX-Seek/tree/710d4b1b8f267bbc68b0d52986e155dbc1f5236e),
[official inference guide](https://github.com/om-ai-lab/VLX-Seek/blob/710d4b1b8f267bbc68b0d52986e155dbc1f5236e/docs/inference.md),
[pinned checkpoint](https://huggingface.co/omlab/VLX-Seek-1.5-10B/tree/6d1925f932ee6f0a8790b15420f403ee8f8e8f6a).
