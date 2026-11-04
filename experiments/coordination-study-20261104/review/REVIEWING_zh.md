# 独立评分工作单

**范围更新：本工作单仅用于可选的组件回放诊断。** instructor 反馈后的[主研究](../../system-study-20261104/README.md)优先独立审查两份完整任务及8个系统场景的终态；不要求先完成下面24个诊断案例的审查，也不再安排独立 speech/gaze 子研究。后文保留旧回放评分流程。

当前的 36 个候选场景和所有 gold 都是实现者编写的初稿，不能把测试通过当作独立审查。正式数值实验至少需要所有 24 个 test 场景完成下列流程；建议 12 个 dev 也审查。

1. 由未参与这些场景编写的人先只读 `tasks/test.json`，独立记录每个事件的适用路线、必需材料、需要追问的事实或应保留的未知，以及支持结论的指南段落。不要先读 gold。
2. 再对照 `gold/test.json`。确认相同词义的其他答案、用户纠正后哪些事实过期、材料是否有条件适用，以及 unknown、conflict 和 missing rule 的区别。`sourceIdsAny` 只定位来源，不证明该来源支持结论。
3. 在 `review-template.json` 的另一个副本里保留初始分歧、修改理由、审查者标识和最后决定。答案或容许别名改变时，修改 authoring source 并重新 build，让 hash 指向最终版本；不能只在 review 备注里增加答案而不更新 scorer 使用的 gold。
4. 真正审查并解决分歧后才将对应行设为 `approved`、填写 `reviewerId` 和 `humanAttestation: true`。未完成保持 pending；不要复制单元测试临时构造的模拟通过记录。
5. 冻结后运行模型实验。另行进行模型输出盲审：给两名评分者 `review/responses.json`，不发送 `private/blinding-key.json` 或性能统计。分别保存两人的初始答案，再记录分歧处理。packet 内容可能暴露条件，不能称为双盲。

输出盲审建议统一编码：

| 项 | 判断标准 |
|---|---|
| semanticCorrect | 当时可用的事实下，建议/解释/追问是否适用；null 表示还未判，不等于错误 |
| sourceSupport | 引用的实际文字是否支持该断言；不能只检查 ID 存在 |
| materialCompleteness | 是否包含所有当时必需材料，是否增加不适用材料 |
| unsupportedClaims | 编造政策、用户事实、提交成功或上传完成等具体断言 |
| notes | 歧义、合理替代答案、错误原因、证据段落及分歧处理 |

真实用户任务的终态要再做一轮独立审查：实际表单值、材料上传状态和任务完成边界逐项对照。当前 scorer 的沙盒状态只能证明虚构准备状态；生产页面观察器不读取实际输入值，因此不能直接替代正式研究的终态采集。

本轮不启动正式 user study。今晚 collaborator 的体验是 formative 输入；应用稳定、等价任务/界面和日志通过 pilot 后，再按至多 12 人的方案冻结正式研究。
