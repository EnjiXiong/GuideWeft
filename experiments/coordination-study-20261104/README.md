# SAGE diagnostic replay harness

**现行主评估已改为[整个系统的效果与体验研究](../system-study-20261104/README.md)。** 本目录保留作开发诊断；四条件、288条回放、三条件真人研究和独立模态子实验均不再是必做验收。主研究为 M（当前工作流）vs S（稳定 SAGE），每人两任务、最多25分钟，客观结果和满意度取自同一次 session。

独立研究目录；不改动已安装的 SAGE 0.17.0。当前交付：12 dev + 24 候选 test、四个数值条件、追加式日志、独立结构/终态评分器、盲审导出和冻结校验。**任务答案尚未独立人审；mock 检查不是模型实验，更不是真人结果。**

旧回放条件的差异和分析限制见[已被替代的协议](PROTOCOL.md)。四方向现在共同服务系统验收：[Vision](https://github.com/EnjiXiong/sage/issues/1)、[Speech](https://github.com/EnjiXiong/sage/issues/2)、[LLM](https://github.com/EnjiXiong/sage/issues/3)、[Intention](https://github.com/EnjiXiong/sage/issues/4)。

历史[软件验证记录](verification/SOFTWARE_CHECKS.md)：26 项测试通过，48 条开发集 mock 回放、336 个事件输出完整记录。原288条排程尚未执行，现已降为可选诊断；正式参与者为0。原始检查对应旧 commit，后续协议/代码变化不能被当成原次验证的一部分。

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

Only if a frozen **diagnostic** model run is useful, follow the [independent review worksheet](review/REVIEWING_zh.md). An independent human solves/reviews its candidate tasks/rubrics, resolves ambiguities, updates approved aliases in `tasks/catalog.mjs`, rebuilds using `npm run build:tasks`, and completes a **separate copy** of `review/review-template.json`. Preserve their original decisions and notes. Every diagnostic test row requires an approved decision, reviewer ID, human attestation and matching task/gold hashes. The template remains pending. The legacy command name `formal` is retained for compatibility; it does not launch the new system/user study.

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

Next required work follows the [system protocol](../system-study-20261104/PROTOCOL.md): incorporate collaborator feedback, prepare two matched complete tasks with independent terminal rubrics, stabilize the application and validate the short session. Reviewing all 24 diagnostic gold cases is not a dependency of the new main study. The old preview remains software-only and does not implement the stable desktop comparison or participant logging.
