> **0.17.0 publication:** [Release record](releases/0.17.0.md) publishes the full 0.15–0.16.1 implementation and experiment record, together with [window-local task keys](decisions/2026-11-04-keyboard-flow.md) and [verification](../prototypes/aoi-companion/verification/KEYBOARD.md). Historical records retain their observation date and tested build.

> **4 November live check:** [Region results and 0.16.1 anti-nuisance safeguard](../prototypes/aoi-companion/verification/ATTENTION_REGION_LIVE.md). Mapping utility remains unresolved; all-reviewed control not completed.

> **4 November:** [Region heatmap implementation and verification](../prototypes/aoi-companion/verification/ATTENTION_HEATMAP.md) follows the [revised acceptance decision](decisions/2026-11-03-attention-heatmap.md). Human region utility remains open.

# GuideWeft documentation

English is the default language for repository documentation. Start with the detailed English specification, then read the scope update to distinguish the proposed course product from the current prototype.

## Design and current status

| Document | Purpose |
|---|---|
| [Paired human gaze diagnostic](../prototypes/aoi-companion/verification/VISION_PAIRED_LIVE.md) | One frozen paired acquisition; all three variants failed, with full aggregate results and limits. |
| [Calibration diagnosis](../prototypes/aoi-companion/verification/VISION_DIAGNOSTICS.md) | Camera-free sampling/filter/mapping checks, installed fixes and the frozen next human diagnostic. |
| [Task review and optional gaze](decisions/2026-11-03-task-review.md) | Desktop 0.15.0: supported form-state checks, quiet review policy and optional passive gaze. |
| [Task-completion direction](decisions/2026-11-01-task-completion.md) | Efficiency-first scope and the published 0.8.0 task-flow checkpoint. |
| [Minimal UI and Space recording](decisions/minimal-ui-hold-speech.md) | Desktop 0.14.0: remove standing tutorials, hold-to-talk lifecycle, focused-window scope and speech priorities. |
| [Speech hardware checkpoint](decisions/2026-11-02-speech-hardware.md) | Desktop 0.13.0: physical device access, scripted dictation, standby wake-up, review cues and output timing limits. |
| [Speech increment](decisions/2026-11-01-speech.md) | Desktop 0.9.0 official local input, short online TTS, setup and verification. |
| [Efficient task turns](decisions/2026-11-01-efficient-task-turns.md) | Published 0.12.0 local routing, individual fact edits, guarded reuse and actual-call counters. |
| [LLM/Intention checkpoint](decisions/2026-11-01-llm-intention-scope.md) | Basic-capability acceptance evidence and explicit future-research boundaries. |
| [Independent visual planning](../experiments/planning-control-20261101/REPORT.md) | 72 task-level episodes; matched planners and a zero-DeepSeek joint arm, terminal-state audit, full failures and limits. |
| [Computational comparison](../experiments/task-efficiency-20261101/REPORT.md) | Frozen routing, DeepSeek/VLX-Seek target selection and guide-contract experiment; bilingual report and reproducible artifacts. |
| [Product and implementation specification](design/SAGE-Web_agent_spec_en.md) | Primary planning reference: user experience, four modules, shared contracts, milestones and evaluation. |
| [Current scope and prototype status](decisions/2026-10-22-prototype-scope.md) | Subsequent decisions about DeepSeek Harness, the desktop character, retained replies and explicitly delegated operation. |
| [Selective clarification and continuous guidance](decisions/2026-10-27-selective-guidance.md) | Version 0.6.0 interaction changes, AIAA4435 evidence and limitations. |
| [Document-guided portal scenario](scenarios/document-guided-portals.md) | Human-operated workflows, source-to-page guidance, and API-backed guidance and optional future local processing. |
| [Design document index](design/README.md) | Design versions, language alternatives and the Chinese PDF source. |

The [LLM/intention P0 contract](../prototypes/aoi-companion/LLM_INTENTION_P0.md) and [P0 verification record](../prototypes/aoi-companion/verification/P0.md) describe the 0.5.0 foundation. The [0.6.0 verification record](../prototypes/aoi-companion/verification/UX.md) covers selective clarification and editable session progress. The [Ubuntu migration milestone](decisions/2026-10-24-ubuntu-companion.md) remains historical context.

## Install and develop

| Document | Purpose |
|---|---|
| [Installation and use](../README.md#installation-and-use) | Ubuntu requirements, setup and current usage; historical Windows reference. |
| [Companion guide](../prototypes/aoi-companion/README.md) | Interaction, development commands and data handling. |
| [Agent development contract](../prototypes/aoi-companion/AGENT_NOTES.md) | Current component boundaries, state handling and Host integration. |
| [Browser-control integration](../prototypes/aoi-companion/BROWSER_CONTROL.md) | Official Chrome backend, restricted delegation, confirmation and Stop. |
| [Verification record](../prototypes/aoi-companion/verification/LINUX.md) | Completed checks, their scope and unverified behavior. |

The [next-stage priorities](NEXT_STEPS.md) describe the recommended sequence and acceptance targets after this checkpoint.

## Workstream checklists

- [Vision/AOI: task omission checks and timely reminders](https://github.com/EnjiXiong/GuideWeft/issues/1)
- [Speech: input, playback and interruption](https://github.com/EnjiXiong/GuideWeft/issues/2)
- [LLM: grounded guidance and delegated browser control](https://github.com/EnjiXiong/GuideWeft/issues/3)
- [Intention: help policy and progress](https://github.com/EnjiXiong/GuideWeft/issues/4)

## Chinese alternatives

- [Repository README in Chinese](../README.zh-CN.md)
- [Companion guide in Chinese](../prototypes/aoi-companion/README.zh-CN.md)
- [Chinese team guide (PDF)](design/SAGE-Web_项目设计与执行方案_zh.pdf), planning revision 0.2 from October 18, 2026. Read it together with the later scope update.

The Chinese PDF is retained as a team reading version. The English Markdown specification remains the primary detailed reference for development.
