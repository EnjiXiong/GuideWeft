> **台式机 0.23.0：** 独立后台连接服务保留 Chrome 授权连接。真实环境连续两次重启 SAGE/Harness，均复用同一条浏览器连接并恢复 PBMS 指导；260 项软件测试通过。首次迁移及 Chrome/连接服务本身重启仍可能需要原生授权。[验收与范围](prototypes/aoi-companion/verification/CHROME_CONNECTION_REUSE.md)。

> **台式机 0.22.2：** 接续指导使用实际勾选、必填、空值状态和页面读取覆盖情况；回答澄清后重新观察并自动定位。244 项软件测试通过。真实 0.22.1 已定位发票页签和空描述，并拒绝误报完成。独立新流程两种指南条件均到达正确资料/核对状态，但均未满足明确结束提示标准。0.22.2 补上问答完成断言和无关修改请求的检查，真实误报完成和直接询问状态两条路径均保留未完成项。[证据与待办](prototypes/aoi-companion/verification/EMBEDDED_FORMS.md)。

> **0.17.0：** 在 SAGE 内、离开文字编辑后，Enter 确认当前步骤已完成并继续，R 重新指引。菜单只优先显示常用操作。本轮同时发布无摄像头遗漏检查、区域关注热图及完整开发实测记录。[发布记录](docs/releases/0.17.0.md) · [快捷键验证](prototypes/aoi-companion/verification/KEYBOARD.md)。

> **台式机 0.16.1：** 真人区域检查未区分核对过的左右内容与未核对的中间内容；完整核对对照未完成。已增加防打扰保护：没有持续的内容区记录时，不生成注视复查建议；保留原始热图。页面漏填检查通过。详见[记录与限制](prototypes/aoi-companion/verification/ATTENTION_REGION_LIVE.md)。

> **台式机 0.16.0：** 按需区域关注热图（更多 → 关注热图），结合实际填写状态进行可选复查。六点位置设置与旧的点位验收分开；不新增模型调用。该里程碑的软件检查通过；后续真人区域结果见上方记录。详见[验证与范围](prototypes/aoi-companion/verification/ATTENTION_HEATMAP.md)。

> **台式机 0.15.0：** 支持标准表单的必填空项、校验错误和附件选择检查，复用现有任务卡显示复查结果。输入／说“帮我检查一下”，或在“···”选择“检查遗漏”。注视仅可选地辅助待复查项排序，不要求眼动指令，也不新增检查模型调用。详见[设计](docs/decisions/2026-11-03-task-review.md)与[验证](prototypes/aoi-companion/verification/TASK_REVIEW.md)。

> **台式机 0.14.0：** 移除空闲标语、欢迎段落和常驻操作说明。SAGE 窗口内、非文字编辑时，按住 Space 录音，松开转写；文字仍需确认发送。详见[设计](docs/decisions/minimal-ui-hold-speech.md)与[验证](prototypes/aoi-companion/verification/HOLD_SPEECH.md)。

> **台式机 0.13.0：** 已检查摄像头麦克风、耳机输出和摄像头访问，完成三句真人转写。主动录音时预唤醒官方识别模型，显示实际输入设备，处理静音与超时，并提示核对混合术语；不新增按钮，也不自动改写转写。详见[设计](docs/decisions/2026-11-02-speech-hardware.md)与[验证](prototypes/aoi-companion/verification/SPEECH_HARDWARE.md)。

> **0.12.0：** 明确请求采用本地意图处理，页面证据未变化时复用近期指导；支持单条任务信息的纠正与删除。复杂表达仍交给模型。详见[设计](docs/decisions/2026-11-01-efficient-task-turns.md)与[验证](prototypes/aoi-companion/verification/EFFICIENCY.md)。

# SAGE

[English](README.md) | 简体中文

**SAGE-Web — Source-grounded, Attention-aware Guidance Engine for the Web.**

AIAA 3800 Human-Centered AI 课程项目。用户提供任务目标、网站和可选指南，SAGE 找到当前页面，说明现在需要做什么、准备哪些材料，并在合适时机用方框或入口导航提示下一步。主要目标是提高正确完成任务的效率。

**当前 Ubuntu 实现保留可拖动悬浮任务条。** 默认收起，拖动标题即可移动，展开后只突出当前步骤和主要操作。语音入口常驻，设置及次要操作放在“···”中。详见[界面决策](docs/decisions/2026-11-01-task-hud.md)与[验证记录](prototypes/aoi-companion/verification/HUD.md)。官方本地语音输入与可打断的简短 TTS 继续沿用。 当前平台为 Ubuntu、DeepSeek Harness 0.2.1-rc.3、Node 24、GTK 和 Chrome。安装以[英文指南](prototypes/aoi-companion/README.md)为准。

**0.11.0：** 任务中可以直接说明新的目标；明确改目标会清除旧任务信息与进度，再读取当前页面。普通追问、假设句和网页引述不会自动改目标；含糊的改动先问清楚。详见[意图决策](docs/decisions/2026-11-01-task-intention.md)及[验证](prototypes/aoi-companion/verification/INTENTION.md)。0.11.0 代码与验证文档同步发布。

**LLM / Intention 基础能力与对比实验：** 见[范围和证据](docs/decisions/2026-11-01-llm-intention-scope.md)及[中英文实验报告](experiments/task-efficiency-20261101/REPORT.md)。实验分别衡量意图路由的调用与等待、DeepSeek / VLX-Seek 的页面目标选择，以及指南指导的结构化要求。公开冻结协议、合成页面、逐试次指标和失败记录；真人任务效率、任意文档检索和独立表单完成验证仍属后续研究。

**补充独立规划对照：** [72 轮任务级报告](experiments/planning-control-20261101/REPORT.md)比较 DeepSeek 看图规划＋VLX 定位、VLX 独立规划＋相同定位器，以及 VLX 一次决定动作和位置。正确终态分别为 24/24、0/24、0/24；后两组 DeepSeek 调用均为 0。主要失败是未填完就宣告完成，不能将快速失败视为效率优势。该结果限于当前 10B NF4 配置与合成任务，不能推广为所有小视觉模型都不行。LLM / Intention issues 继续打开，独立规划与恢复尚待完善。

## 使用方式

1. 点击 **展开 → 开始任务**，填写目标、网站地址和可选的指南标题/片段。当前支持最多 3,000 字的文本或 Markdown 片段。
2. 查看当前步骤、需要准备的材料、缺失信息和依据。主按钮随当前目标显示 **定位填写位置 / 定位当前步骤** 或 **打开所需页面**；依据按需展开。
3. 完成后点击 **我已完成**。这表示用户确认完成，尚不等于系统独立验证了表单或业务结果。
4. 语音准备完成后，点击 **录音**，说完点击 **完成录音**。识别文字进入输入框，修改后再 **发送**。点击 **展开 → 开始任务**也可把输入框中的文字带入任务目标。
5. **朗读步骤**只播报一句简短指导。**停止播报** 或“···”中的 **仅停止语音**、开始新录音或切换任务会打断旧语音。设置中的 **自动短播报（在线）**默认关闭；文字始终保留。

**停止**会取消当前任务和语音；暂停与结束也会停止相关工作。Esc / Ctrl+Alt+S 在 SAGE 窗口有焦点时有效。Ctrl+M 可展开或收起；收起不丢草稿，拖动不改变所关联页面。角色形象可在设置中显示，任务窗口默认不需要角色或摄像头。

## 语音与数据

输入复用 Harness 官方 Voice Input / SenseVoiceSmall 本地识别。麦克风仅在主动开始录音后打开，每次最多 30 秒；音频在内存中处理。转写不会自动发给 LLM。若用户同时修改输入，转写保留供手动插入，不覆盖草稿。

输出使用社区 edge-tts 7.3.1，属于在线 Edge TTS，并非 DeepSeek 官方 TTS。它只接收当前步骤的一句简短文字。详见[语音设置与范围](docs/decisions/2026-11-01-speech.md)和[验证记录](prototypes/aoi-companion/verification/SPEECH.md)。

DeepSeek API key、Harness 凭据、本地桥接 token、模型缓存、浏览器配置和运行记录保存在 Git 仓库之外。语音依赖使用独立 Python 环境。不要提交真实指南、参与者录音、完整调试日志或私有运行数据。

## 已有基础与待验证范围

- 保留目标与页面证据结合的指导、必要时的短澄清、可编辑用户信息和任务历史。
- WebEyeTrack 模型加载、状态控制和页面坐标检查已接入；默认仍是鼠标模拟关注。摄像头可访问；已完成真人点位诊断及区域核对测试。点位诊断未达到旧的定位门槛；区域测试也未区分核对过和跳过的区域，完整核对对照未完成。详见[区域记录](prototypes/aoi-companion/verification/ATTENTION_REGION_LIVE.md)。
- 任务卡路径由用户填写和上传。保留的显式网页操作实验仅预览已知普通字段；未知值保持空或默认，保存和提交被禁用。
- 已用摄像头麦克风完成一位用户的三句转写，中文和英文句准确，混合句有两处术语错误；耳机提示的清晰度与音量得到用户确认。耳麦输入插孔仍未检测到。更多口音、噪声、纠错成本和真人任务效率仍待评估。完整文档读取、语义级表单完成验证、自动语音打断和声音克隆尚未实现。

## 项目资料

- [当前任务完成方向](docs/decisions/2026-11-01-task-completion.md)
- [下一步工作](docs/NEXT_STEPS.md)
- [英文设计与实现规范](docs/design/SAGE-Web_agent_spec_en.md)
- [文档索引与历史中文 PDF](docs/README.md)
- [0.8.0 任务验证](prototypes/aoi-companion/verification/TASK_FLOW.md)
- [GitHub 四个方向](https://github.com/EnjiXiong/sage/issues)

历史 PDF 和 Windows 原型说明保留设计背景；当前目标和验收以 11 月 1 日的任务完成决策及后续语音记录为准。
