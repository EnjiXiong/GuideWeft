# SAGE research harness (candidate)

独立研究目录；不改动已安装的 SAGE 0.17.0。当前交付：12 dev + 24 候选 test、四个数值条件、追加式日志、独立结构/终态评分器、盲审导出和冻结校验。**任务答案尚未独立人审；mock 检查不是模型实验，更不是真人结果。**

研究范围、各条件的实际差异和分析限制见 [PROTOCOL.md](PROTOCOL.md)。四方向验收见 [Vision](https://github.com/EnjiXiong/sage/issues/1)、[Speech](https://github.com/EnjiXiong/sage/issues/2)、[LLM](https://github.com/EnjiXiong/sage/issues/3)、[Intention](https://github.com/EnjiXiong/sage/issues/4)。

当前[软件验证记录](verification/SOFTWARE_CHECKS.md)：26 项测试通过，48 条开发集 mock 回放、336 个事件输出完整记录。288 条正式模型回放仅生成排程，尚未执行；正式参与者为 0。

Requires Node ≥22 for this standalone harness; production deployment retains its own Node requirement. No dependencies or installation are needed. Run from this directory:

```sh
npm run validate
npm test
npm run smoke
node cli.mjs schedule --out .runtime/planned-288.json
node cli.mjs score --run .runtime/smoke
npm run preview
```

Run directories and schedule/freeze files must be new; they are never overwritten. A second smoke should use `node cli.mjs run --mode smoke --out .runtime/smoke-2`. Run outputs are gitignored and private by default. The preview is local, uses generic mock output, and is for workflow inspection only.

For deliberate **development** model calls, set `SAGE_RESEARCH_API_KEY` and `SAGE_RESEARCH_MODEL` in your shell without committing them. An optional `SAGE_RESEARCH_ENDPOINT` must be HTTPS; default is the DeepSeek chat endpoint used by the current application. Keys are never read from app settings or written to logs. Calls use temperature 0, disabled thinking, 1600 max output tokens, no retries; an incompatible provider is an error, not silently changed settings.

```sh
node cli.mjs run --mode development --split development --out .runtime/dev-001
```

Before a formal model run, follow the [independent review worksheet](review/REVIEWING_zh.md). An independent human solves/reviews each candidate task and rubric, resolves ambiguities, updates approved aliases in `tasks/catalog.mjs`, rebuilds using `npm run build:tasks`, and completes a **separate copy** of `review/review-template.json`. Preserve their original decisions and notes. Every test row requires an approved decision, reviewer ID, human attestation and matching task/gold hashes. The committed template intentionally remains pending.

```sh
node cli.mjs freeze --review .runtime/human-review.json --model EXACT_MODEL --out .runtime/freeze.json
node cli.mjs verify-freeze --freeze .runtime/freeze.json --model EXACT_MODEL
node cli.mjs run --mode formal --split test --repeats 3 --freeze .runtime/freeze.json --out .runtime/formal-001
```

Set the environment model to the same frozen identifier for execution. Changed code, protocol, data, gold or model invalidates the freeze. The gate is a consistency check for a genuine human review record, not independent review performed by this software. After model runs, the response packets require separate human semantic/source-support assessment; automated pass counts alone do not establish correctness.

Files:

- `tasks/`: public synthetic observations; `catalog.mjs` is authoring-only.
- `gold/`: evaluator-only provisional rubrics, never supplied to providers.
- `lib/adapter.mjs`: actual production controller/task-flow with research arm configuration.
- `lib/journal.mjs`: append-only records, integrity checks and interval accounting.
- `lib/scorer.mjs`: independent contract/terminal scoring; no controller/provider imports.
- `lib/runner.mjs`: full denominator, failures, raw outputs and condition-masked review packets.
- `test/`: meaningful oracle, cancellation, no-gold-leak and freeze tests.

Next required work: independently adjudicate gold; incorporate tonight's collaborator feedback into application work separately; freeze and run the real numerical comparison; audit six full human tasks and A/B/C desktop parity, then pilot and formal study at ≤12 participants. The proposed 288 trajectories and participant counts are planned, not collected.
