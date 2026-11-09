> **台式机 0.23.0：** 独立后台连接服务保留 Chrome 授权连接。真实环境连续两次重启 SAGE/Harness，均复用同一条浏览器连接并恢复 PBMS 指导；260 项软件测试通过。首次迁移及 Chrome/连接服务本身重启仍可能需要原生授权。[验收与范围](verification/CHROME_CONNECTION_REUSE.md)。

> **台式机 0.22.2：** 接续指导使用实际勾选、必填、空值状态和页面读取覆盖情况；回答澄清后重新观察并自动定位。244 项软件测试通过。真实 0.22.1 已定位发票页签和空描述，并拒绝误报完成。独立新流程两种指南条件均到达正确资料/核对状态，但均未满足明确结束提示标准。0.22.2 补上问答完成断言和无关修改请求的检查，真实误报完成和直接询问状态两条路径均保留未完成项。[证据与待办](verification/EMBEDDED_FORMS.md)。

**0.20.0** 在文档指导任务中检查当前页面的折叠菜单，用栏目下已载入的入口核对办理路径。定位框落在可见栏目上，用户展开后 SAGE 会重新读取页面。[台式机验证](verification/FORM_GUIDANCE.md)

**0.19.0** 按当前页面的原文和分组指出控件。指南的语言、位置或名称与网页不同时，SAGE 会重新定位或说明还缺少哪项页面依据。[台式机复测](verification/FORM_GUIDANCE.md)

**0.18.0** 支持从 Ubuntu 桌面启动 SAGE，在“开始任务”中导入任务包。网页定位框会跟随目标，点击后收起。[使用与验证](verification/DESKTOP_ONBOARDING.md)

> **2026-11-05 / 0.17.1：** 修复 Chrome 重启后的连接恢复、已打开页面绑定，以及未命名输入框导致的整页读取失败。PBMS 的脚本菜单可被识别和定位；脚本不会作为链接执行。[验证与边界](verification/REAL_PORTALS.md)。

> **2026-11-04 / 0.17.0：** 点击 SAGE 标题或用 Tab 将焦点移到标题后，Enter 确认完成并继续，R 重新指引。文字输入、按钮、菜单和对话框保留原有键盘行为；网页中不拦截按键。「更多」优先显示三项常用操作，其余收进「设置与工具」。[设计](../../docs/decisions/2026-11-04-keyboard-flow.md) · [验证](verification/KEYBOARD.md) · [发布记录](../../docs/releases/0.17.0.md)。

> **台式机 0.16.1：** 真人区域检查未区分核对过的左右内容与未核对的中间内容；完整核对对照未完成。已增加防打扰保护：没有持续的内容区记录时，不生成注视复查建议；保留原始热图。页面漏填检查通过。详见[记录与限制](verification/ATTENTION_REGION_LIVE.md)。

> **台式机 0.16.0：** 按需区域关注热图（更多 → 关注热图），结合实际填写状态进行可选复查。六点位置设置与旧的点位验收分开；不新增模型调用。该里程碑的软件检查通过；后续真人区域结果见上方记录。详见[验证与范围](verification/ATTENTION_HEATMAP.md)。

> **台式机 0.15.0：** 支持标准表单的必填空项、校验错误和附件选择检查，复用现有任务卡显示复查结果。输入／说“帮我检查一下”，或在“···”选择“检查遗漏”。注视仅可选地辅助待复查项排序，不要求眼动指令，也不新增检查模型调用。详见[设计](../../docs/decisions/2026-11-03-task-review.md)与[验证](verification/TASK_REVIEW.md)。

> **台式机 0.14.0：** 移除空闲标语、欢迎段落和常驻操作说明。SAGE 窗口内、非文字编辑时，按住 Space 录音，松开转写；文字仍需确认发送。详见[设计](../../docs/decisions/minimal-ui-hold-speech.md)与[验证](verification/HOLD_SPEECH.md)。

> **台式机 0.13.0：** 已检查摄像头麦克风、耳机输出和摄像头访问，完成三句真人转写。主动录音时预唤醒官方识别模型，显示实际输入设备，处理静音与超时，并提示核对混合术语；不新增按钮，也不自动改写转写。详见[设计](../../docs/decisions/2026-11-02-speech-hardware.md)与[验证](verification/SPEECH_HARDWARE.md)。

> **0.12.0：** 明确请求采用本地意图处理，页面证据未变化时复用近期指导；支持单条任务信息的纠正与删除。复杂表达仍交给模型。详见[设计](../../docs/decisions/2026-11-01-efficient-task-turns.md)与[验证](verification/EFFICIENCY.md)。

> **台式机 0.11.0：** 任务中可直接改目标；普通推进、只需解释、明确换目标、含糊改动和停止请求分开处理。新目标必须来自当前用户原话；解释不会产生任务操作，也不会误答尚待选择的问题。详见[决策](../../docs/decisions/2026-11-01-task-intention.md)及[验证](verification/INTENTION.md)。0.11.0 代码与验证文档同步发布。

> **2026-11-01 / 台式机 0.10.0：** 默认显示可拖动悬浮条，展开后显示当前步骤和随场景变化的主要操作；录音常驻，次要操作放在“···”。详见[界面决策](../../docs/decisions/2026-11-01-task-hud.md)及[验证](verification/HUD.md)。0.10.0 代码和文档同步发布。以下段落保留历史状态。

> 历史里程碑：Ubuntu 0.7.0，已接入 WebEyeTrack 的模型、状态控制与页面坐标校验；默认仍使用鼠标模拟关注，当时真人眼动精度尚未验证。摄像头现已可访问；真人点位诊断与区域核对结果见[最新记录](verification/ATTENTION_REGION_LIVE.md)。安装以英文 README 为准；下文保留早期 Windows 版本说明。

> **2026-11-01 / 台式机 0.9.0：** 已接入官方本地语音识别与可打断的简短在线 TTS。点击“录音”，说完点“完成录音”，检查文字后“发送”；“朗读当前步骤”播报当前建议，“停止语音”或开始新录音可打断。详见[语音说明](../../docs/decisions/2026-11-01-speech.md)与[验证记录](verification/SPEECH.md)。下文的 0.8.0 等记录保留历史状态。


> **1 November 2026 / 0.8.0:** The desktop now opens a compact task window. Use 开始任务 for goal + URL + optional titled guide excerpt, 方框定位 for a current target, 打开此入口 for an observed ordinary link, and 我已完成，继续 for attributed user confirmation. Show/hide the whale under settings. Speech and independent form verification remain open. Read the current task-completion decision and verification/TASK_FLOW.md; older instructions below describe the retained 0.7.0 capability.

# SAGE · 大肥鱼网页协作助手

[English](README.md) | 简体中文

帮助新手认识陌生网站、找到相关功能，并根据当前任务一步步推进。没有操作文档，也能先从眼前页面开始。角色不应只复述鼠标下的文字。

当前原型版本 0.2.2 使用 DeepSeek Harness 已配置的默认 DeepSeek 模型，无需另填 API key。摄像头眼动之后接入，现在继续用鼠标停留模拟关注。

## 使用

在插件管理中启用 **SAGE · 大肥鱼关注助手**。会话内输入框下方提供 **打开角色 / 结束角色**；尚未创建会话的空白首页没有这个会话插槽。结束角色会关闭窗口、停止观察并取消尚未完成的指导。

1. 在 Chrome / Edge 打开实际要使用的网页，把鼠标停在正文、链接或按钮上约 1.5–2 秒。
2. 大肥鱼自动读取附近文字和少量可见页面标签，结合最近对话给出当前有用的一步。存在关键歧义时，只问一个必要问题。
3. 在角色下方输入框回答或说明目标，按 Enter 或点“发送”。默认每轮 1–2 句，不一次展开整个教程。
4. 可在 `⋯ → 设置 / 清空当前目标` 固定一句任务目标，例如“第一次用这个平台，想找中文文本分类模型”。
5. “自动：开 / 关”切换自动指导；关闭后仍可点“帮我看看”主动提问。`Ⅱ` 或 `Ctrl + Alt + P` 暂停；`Ctrl + Alt + G` 主动提问。

**回复会留在文本框中。** 鼠标移开、换区域或等待下一条回复时，上一条完整回复继续显示；新回复完成后才替换。新请求失败也保留原文。输入框获得焦点后，自动回复暂停替换，你可以安心阅读和输入。

输入追问会沿用当前显示的回复所对应的页面片段，不会因为鼠标移到了另一页就改变话题。追问发出后，移开鼠标也不会取消它。页面片段可用于续问 10 分钟；过期后文字仍保留，需要重新选定区域并点“帮我看看”才能更新依据。

自动请求至少相隔 15 秒，同一区域在 10 分钟内不重复自动请求。换区域或离开浏览器会取消尚未完成的普通区域请求。主动暂停、结束角色或重新设置目标会清空回复；暂停或结束也会清空短期对话。明确设置的目标可另行清空。

`⋯` 中保留关注实验页及可选的手动输入。实验页使用自身卡片选择和手动提问，不与原生网页观察同时采集。

## 能力边界

读取使用 Windows 无障碍文本接口，不需要网站提供公开文档。输入值、密码和地址栏不采集。区域最多 2,400 字，可见结构摘要最多 12 条标签，并不保证完整。纯图片、canvas、部分 PDF 或自定义控件可能读不到；读不到时会提示。Chrome 已实测，Edge 尚未做完整实测。没有摄像头、截图理解或后台浏览记录采集。

指导应区分页面事实、用户目标和待确认的信息。内网规则没有显示时，不通过轮流点击真实业务选项来猜。普通功能探索与财务、提交等高后果流程采用不同策略。

**当前角色仍是指导模式，尚不执行网页操作。** 明确委托后的接管使用独立浏览器执行会话；官方已有可接入的后端，调查和接入方案见 [BROWSER_CONTROL.md](BROWSER_CONTROL.md)。后端未接通前，不能声称已替用户操作。

截图中的“三条腿”来自两个朝向不同的角色窗口重叠。现在正式角色限制为单实例，验证窗口放在左上角。原图的两条腿和鱼尾保留。

## 开发

要求 Windows、Harness Desktop、Windows 自带 .NET Framework。使用 Windows Node 在本目录运行：

```text
node scripts/build-native.mjs
node scripts/manage-plugin.mjs add
node scripts/manage-plugin.mjs start
```

管理脚本从 Harness 附带 Node 的位置查找安装目录；其他 Node 可用 `DSH_DESKTOP_DIR` 指定。安装/移除使用官方 Desktop CLI，操作前完整退出 Harness。文件可保留在 WSL 项目中。

Host 源码改动后需生成完整模块，避免宿主继续使用缓存的旧依赖。在 WSL 项目目录运行：

```text
npm install --prefix .runtime/build-tools --no-save --no-package-lock esbuild@0.25.12
npm run build:host
```

构建会更新入口和插件补丁。通过 Harness 插件管理关闭、再开启这个插件包，随后检查状态接口的 `protocolVersion` 是否为 3。原生窗口代码改动前先结束角色，再用 Windows Node 编译并重新打开。已经构建好的包运行时不需要 esbuild。

引导用的 prior 位于 `prompts/guidance.txt`，每次请求重新读取，调整文字无需重启。要保留到下次构建，应同步修改 `lib/attention.mjs` 中的 `SYSTEM_PROMPT`；构建会从该常量重新生成 prior 文件。

```text
npm test
node scripts/demo.mjs
node scripts/manage-plugin.mjs remove
```

离线模式明确标注“离线演示”。实际验证与剩余限制见 [verification/RESULTS.md](verification/RESULTS.md)，开发约定见 [AGENT_NOTES.md](AGENT_NOTES.md)。

## 数据和素材

自动模式下，稳定停留会把区域、标题、有限页面标签和短期任务对话交给 DeepSeek；关闭自动后只在主动提问时调用。最多保留最近 3 轮对话与 3 个区域摘要，不读取其他 Harness 聊天。目标和上下文只在本次运行的内存中；辅助模型会话不启用磁盘持久化。连续鼠标坐标不写入会话。

桥接只监听回环地址，每次启动生成新口令。Harness 内按钮使用宿主已有认证 RPC，不把桥接口令或 API key 交给前端组件。

形象来自 [YunYueSama](https://github.com/YunYueSama/codex-deepseek-pet)，固定版本 `7661c8b304c5400701f91da01b1a643a207331de`。原图字节未修改，只做运行时选帧、缩放和翻转。完整许可及第三方参考说明保留在 `assets/UPSTREAM-LICENSE.txt` 和 `assets/UPSTREAM-ASSET-LICENSE.md`。


视觉输入预处理与时序、坐标修复见[软件检查记录](verification/VISION_INPUT_AUDIT.md)。离线对照通过；修正后的[真人复测](verification/VISION_INPUT_LIVE.md)未通过旧的点位定位门槛。独立的区域热图路径已接入，但[真人区域记录](verification/ATTENTION_REGION_LIVE.md)未区分已核对和跳过的内容；它不意味着点位定位 已通过验证。
