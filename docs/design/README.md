# Design documents

The default design reference is the [English product and implementation specification](SAGE-Web_agent_spec_en.md). It covers the product rationale, intended experience, vision, speech, LLM and intention modules, proposed interfaces, milestones and evaluation.

Read [current scope and prototype status](../decisions/2026-10-22-prototype-scope.md) alongside it. That note records decisions made after the original proposal, including the DeepSeek Harness prototype and exploration of explicitly delegated operation. Planned capabilities in the proposal are not claims about the current build.

## Language versions

| Language | Document | Role |
|---|---|---|
| English (default) | [SAGE-Web agent specification](SAGE-Web_agent_spec_en.md) | Detailed planning and implementation reference. |
| Chinese (optional) | [Project design and execution guide (PDF)](SAGE-Web_项目设计与执行方案_zh.pdf) | Team reading version of the October 18 planning revision. |

The documents serve different audiences; the English specification contains more implementation detail. Use the current scope note and verification record to assess what has actually been built.

## Chinese PDF source

The original [LaTeX source](source/SAGE-Web_项目设计与执行方案_zh.tex) and [build script](source/build_pdf.sh) are retained. Rebuilding requires XeLaTeX and the fonts declared in the source. Run the script from a compatible Linux/WSL environment:

```sh
bash docs/design/source/build_pdf.sh
```

The command above assumes the repository root as the working directory. Build intermediates are ignored; the existing PDF remains available without rebuilding it.

[All documentation](../README.md) · [Installation](../../README.md#installation-and-use)
