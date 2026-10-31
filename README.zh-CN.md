> 当前开发版本为 Ubuntu 0.7.0，已接入 WebEyeTrack 的模型、状态控制与页面坐标校验；默认仍使用鼠标模拟关注，真人眼动精度待摄像头到位后验证。安装以英文 README 为准；下文保留早期 Windows 版本说明。

> **2026-11-01：当前方向已更新。** 以正确完成任务的效率为主，支持目标、网站与可选指南、适时方框提示和入口导航；角色形象与用户摄像头可选。详见任务完成方向决策 docs/decisions/2026-11-01-task-completion.md。旧设计文档保留历史背景，冲突的验收目标以新决策为准。

# SAGE

[English](README.md) | 简体中文

**SAGE-Web — Source-grounded, Attention-aware Guidance Engine for the Web.**

AIAA 3800 Human-Centered AI 课程项目。帮助新手认识陌生、复杂的网页，发现与自己有关的功能，并一步步完成当前任务。内网系统没有公开文档时，也应能从可见页面开始引导；页面没有提供的业务规则不能靠猜测或真实操作试错补齐。

当前进度是 **DeepSeek Harness 桌面插件原型 0.2.2**：大肥鱼角色通过鼠标停留读取当前浏览器区域，使用 Harness 中已配置的 DeepSeek 模型给出简短指导，并支持输入追问。摄像头眼动、语音和完整 intention 模块仍在规划中。

## 当前能力

- 单实例桌面角色，读取前台 Chrome / Edge 的可访问文字和少量可见页面标签；Chrome 已实测，Edge 尚未完整验证。
- 根据任务与上下文给出下一步；关键意图不清楚时，先问一个短问题。
- 文字追问、当前目标设置、自动/手动指导、暂停与取消。
- 已完成的回复在鼠标移开、换区域或等待新回复时继续保留；追问沿用这条回复对应的上下文。
- Harness 会话输入区的“打开角色 / 结束角色”控件。该插槽在已有会话中提供，空白首页不显示；宿主接口已验证，实际会话内按钮的视觉检查仍待完成。
- 可选 Playwright MCP 浏览器执行后端已完成协议和隔离练习页验证。**角色目前只提供指导，尚未接通委托接管；安装后端不等于已经能可靠操作真实业务页面。**

## 安装与运行

这是源码原型，当前支持 Windows 桌面。已验证环境为 **DeepSeek Harness Desktop 0.2.1-rc.2**；其他版本需检查兼容性。需要 Windows 上的 Node.js 22 或更新版本、Git/GitHub CLI，以及 Windows .NET Framework 4.x 的 WPF 编译器。原型不需要单独的 API key 配置文件。

### 1. 获取代码并配置 Harness

本仓库为 private，需具有访问权限。在 Windows PowerShell 中运行：

```powershell
gh auth login
gh repo clone EnjiXiong/sage
cd sage\prototypes\aoi-companion
```

在 Harness 自身的设置界面配置 DeepSeek，并选为默认模型。**API key 只交给 Harness 保存，不要粘贴进代码、README、issue 或截图。**

### 2. 编译角色并安装插件

先从系统托盘完整退出 Harness。若使用普通 Windows Node，请把下面的安装目录占位符替换为实际路径；使用 Harness 自带 Node 时，管理脚本可自动定位安装目录。

```powershell
$env:DSH_DESKTOP_DIR = 'C:\Path\To\DeepSeek'
node scripts/build-native.mjs
node scripts/manage-plugin.mjs add
node scripts/manage-plugin.mjs start
```

在 Harness 插件管理中启用 **SAGE · 大肥鱼关注助手**。原生可执行文件在本地编译，不提交到 Git。仓库已包含构建好的 Host 模块和 prior，首次安装无需安装 npm 运行时依赖。

代码也可保留在 WSL 中，但 `build-native.mjs` 和 `manage-plugin.mjs` 必须由 **Windows Node** 运行，路径使用 Windows 可访问的 WSL UNC 路径；不能直接用 Linux Node 编译 WPF。

### 3. 使用

1. 在浏览器正文、链接或按钮上停留约 1.5–2 秒，角色会读取附近可访问文字并给出指导。
2. 在角色输入框说明想做什么，或回答澄清问题，按 Enter 发送。
3. 鼠标移开后文字保留；输入时不会被自动回复覆盖。原片段可用于续问 10 分钟，过期后文字仍在，需要重新选区并点“帮我看看”更新依据。
4. `⋯` 可设置目标、打开实验页或手动提供区域文字。“自动”切换自动指导，`Ⅱ` 暂停，`×` 结束角色。

自动请求至少间隔 15 秒，同一区域 10 分钟内不重复自动请求。主动暂停、结束或重设目标会清空回复；当前记忆仅在本次运行中保留。页面本身的输入值、密码和地址栏不作为关注文字读取。自动指导会把选定文字、有限页面标签和短期对话交给所配置的 DeepSeek 服务。

### 可选：浏览器接管实验

参阅 [浏览器执行后端说明](prototypes/aoi-companion/BROWSER_CONTROL.md)。它包含固定依赖版本、安装命令和现有标签页的扩展连接方式。先在隔离练习页验证；真实标签页接入、DeepSeek 工具决策、委托范围和统一停止机制仍属于后续工作。角色的“结束”当前只停止观察和指导。

### 更新与卸载

修改 Host 源码后，在原型目录构建新入口：

```text
npm install --prefix .runtime/build-tools --no-save --no-package-lock esbuild@0.25.12
npm run build:host
```

随后在 Harness 插件管理中关闭、再开启 SAGE 插件包。修改原生代码时，先结束角色、重新运行 `build-native.mjs`，再打开角色。`prompts/guidance.txt` 每次请求重新读取，修改它不需要重启；要保留到下次构建，应同时更新 `lib/attention.mjs` 中的 `SYSTEM_PROMPT`。

卸载时先完整退出 Harness，再运行：

```text
node scripts/manage-plugin.mjs remove
```

若另装过浏览器后端，可单独运行 `node scripts/manage-plugin.mjs remove-browser`。

## 文档与分工

以 [英文 agent specification](docs/design/SAGE-Web_agent_spec_en.md) 为详细设计和规划依据；[中文 PDF](docs/design/SAGE-Web_项目设计与执行方案_zh.pdf) 是团队阅读版。后续确认的 DeepSeek Harness、角色交互、回复保留和委托接管范围记录在 [当前范围与实现状态](docs/decisions/2026-10-22-prototype-scope.md)，阅读旧方案中的操作边界时请一并参考。

四个方向的目标清单在 [Issues](https://github.com/EnjiXiong/sage/issues)：**视觉、语音、LLM、intention / 自适应引导**。每个方向都应接入同一个产品。正式体验优先覆盖 API 文档入门和一个模型平台；Canvas 用于基础测试，报销系统是后续扩展。

| 方向 | 目标清单与粗略路线 |
|---|---|
| 视觉 | [#1 摄像头关注估计、页面 AOI 与指向一致性](https://github.com/EnjiXiong/sage/issues/1) |
| 语音 | [#2 可纠正的语音输入、简短播报与随时打断](https://github.com/EnjiXiong/sage/issues/2) |
| LLM | [#3 面向新手的有依据指导与明确委托后的浏览器接管](https://github.com/EnjiXiong/sage/issues/3) |
| Intention | [#4 帮助模式、适度主动提示与可纠正的进度记忆](https://github.com/EnjiXiong/sage/issues/4) |

- [原型使用与开发说明（中文）](prototypes/aoi-companion/README.zh-CN.md)
- [当前 agent 开发约定](prototypes/aoi-companion/AGENT_NOTES.md)
- [已完成的验证与尚未验证的能力](prototypes/aoi-companion/verification/RESULTS.md)

## 开发检查

在原型目录运行 `npm test`，不需要 npm 运行时依赖。上次运行通过 20 项检查，覆盖关注输入、自动触发、取消、会话、回复保留、模型流和回环接口。Windows 构建和实机检查的方法见原型说明；报告中区分了真实 DeepSeek 调用与离线 fixture。

运行 `node scripts/demo.mjs` 可启动明确标注的离线实验页；它不调用真实模型，也不能作为实时能力的验证。

运行时目录、服务令牌、凭据文件、依赖目录、原生二进制和机器诊断均被 Git 忽略。本仓库不包含 Harness 的个人 profile、浏览器登录数据或 API key。不要提交 `.runtime/`、`.dsh/`、`.env` 或完整调试日志。

## 素材与许可

大肥鱼素材来自 [YunYueSama/codex-deepseek-pet](https://github.com/YunYueSama/codex-deepseek-pet)，固定 revision `7661c8b304c5400701f91da01b1a643a207331de`；图片字节未改动。保留了 [完整上游许可](prototypes/aoi-companion/assets/UPSTREAM-LICENSE.txt) 和 [素材来源说明](prototypes/aoi-companion/assets/UPSTREAM-ASSET-LICENSE.md)。该素材许可不代表本项目代码采用相同许可。
