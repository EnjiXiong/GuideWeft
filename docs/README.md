# SAGE documentation

English is the default language for repository documentation. Start with the detailed English specification, then read the scope update to distinguish the proposed course product from the current prototype.

## Design and current status

| Document | Purpose |
|---|---|
| [Product and implementation specification](design/SAGE-Web_agent_spec_en.md) | Primary planning reference: user experience, four modules, shared contracts, milestones and evaluation. |
| [Current scope and prototype status](decisions/2026-10-22-prototype-scope.md) | Subsequent decisions about DeepSeek Harness, the desktop character, retained replies and explicitly delegated operation. |
| [Design document index](design/README.md) | Design versions, language alternatives and the Chinese PDF source. |

## Install and develop

| Document | Purpose |
|---|---|
| [Installation and use](../README.md#installation-and-use) | Windows requirements, setup, update and removal. |
| [Companion guide](../prototypes/aoi-companion/README.md) | Interaction, development commands and data handling. |
| [Agent development contract](../prototypes/aoi-companion/AGENT_NOTES.md) | Current component boundaries, state handling and Host integration. |
| [Browser-control integration](../prototypes/aoi-companion/BROWSER_CONTROL.md) | Optional backend setup, tested behavior and remaining takeover work. |
| [Verification record](../prototypes/aoi-companion/verification/RESULTS.md) | Completed checks, their scope and unverified behavior. |

## Workstream checklists

- [Vision: webcam attention and page AOIs](https://github.com/EnjiXiong/sage/issues/1)
- [Speech: input, playback and interruption](https://github.com/EnjiXiong/sage/issues/2)
- [LLM: grounded guidance and delegated browser control](https://github.com/EnjiXiong/sage/issues/3)
- [Intention: help policy and progress](https://github.com/EnjiXiong/sage/issues/4)

## Chinese alternatives

- [Repository README in Chinese](../README.zh-CN.md)
- [Companion guide in Chinese](../prototypes/aoi-companion/README.zh-CN.md)
- [Chinese team guide (PDF)](design/SAGE-Web_项目设计与执行方案_zh.pdf), planning revision 0.2 from October 18, 2026. Read it together with the later scope update.

The Chinese PDF is retained as a team reading version. The English Markdown specification remains the primary detailed reference for development.
