# SAGE：整个系统的效果与体验评估

**2026-11-04 instructor 反馈后的现行方案。** 研究对象是用户实际使用的 SAGE 系统；验收围绕正确完成、时间与返工成本、满意度。单个模块的既有技术不作为原创算法贡献，也不要求四方向各做一套实验。

核心证据来自**一次简短的两条件任务研究**：现有工作流 M vs SAGE S，每人各完成一个不同的匹配任务，同一次 session 采集客观结果与主观体验。目标 20–25 分钟，总招募资源上限约12人。另由团队做 8 个端到端场景、每场景2次的系统可靠性检查；不占用正式参与者时间。

- [现行研究协议](PROTOCOL.md)：贡献、比较对象、指标、分析边界和报告安排。
- [主持与问卷工作单](SESSION_zh.md)：最多25分钟，每条件3个短题，无强制 think-aloud。
- [两份完整任务](TASKS_zh.md)：X国内软件服务/Y境外软件服务，配对负担、接入合同和pilot修订规则。
- [参与者材料入口](participant/index.html)：两份任务卡、8份虚构文件、共同指南及可复制SAGE目标；HTML只展示材料，不是完整报销表单。
- [独立评分工作单](assessor/RUBRIC_zh.md)：12项终态、等价解、错误/缺失处理；另有[Word来源映射](assessor/SOURCE_AUDIT_zh.md)。这两项只提供给评分者。
- [机器可读设计](design.json)及[分配校验](allocation_checks.json)：仅规划材料，没有参与者记录。
- [结果记录模板](templates/)：空表头，不能当作已采集数据；原 replay logger 不直接用于真人数据。

用系统 Python 重建分配表和空模板：`python3 build_materials.py`。脚本只使用标准库；校验人数、每人两次尝试、不重复任务、条件顺序和任务分配。`allocation_8.csv` / `allocation_12.csv` 达到完整四序列平衡；6/10人版本保持条件顺序与条件×任务平衡，但时期×任务无法同时完全平衡，校验文件明确披露。正式人数和排程要在看结果前确定，不能按显著性决定何时停止。

原 [coordination harness](../coordination-study-20261104/README.md) 的任务片段、四条件回放、日志、评分器和软件检查保留作开发诊断。**288条回放、A/B/C三条件、每人六个任务、独立 speech/gaze 子研究均不再是本轮必做验收。** 现有预览和36个微场景不能冒充已完成的端到端真人任务。

当前尚无新模型结果或参与者数据。本轮已补齐Word依据的任务卡、材料、目标、独立评分草案与具体主持稿；应用代码和部署保持原状。接下来收集collaborator反馈、完成研究页面和实际SAGE接入、必要的应用修复、独立答案审查及≤25分钟pilot，再冻结正式研究。结构匹配不等于已实证等难。

重建任务包：`python3 build_task_pack.py`。只向参与者提供`participant/`，不能把`assessor/`或整个仓库交给SAGE作为指南。共同指南1142字符，SAGE目标124/131字符，适配现有3000/200字符输入限制；英文品牌使两题事实加材料长度相差约8.6%。

独立评分：按工作单保存冻结终态并由人复核，填写`assessor/terminal-template.json`后运行`python3 score_terminal.py evidence.json`。程序核对证据文件哈希、实际字段、服务确认、保存的票据/邮件以及12项规则，不调用SAGE或用LLM自评；人类仍需核实证据来源和文本语义。缺证据或人类判定未完成时返回`needs_review`，不伪造分数。文件引用相对于证据JSON所在目录，结果数据保存在`.runtime/`而非Git。

运行受影响的软件验证：`python3 -m unittest -v test_materials.py`。所有测试输入明确为`software_test`，不能当作pilot或正式用户记录。`templates/`和审查签署表只有空表头。
