# Whole-task results

The resampling unit is a task configuration (n=12), with two episodes per arm; configurations share templates and are not a random sample of web tasks. No local-only episode made a DeepSeek call. Successful-only time is conditional and may describe different task subsets. Failure-penalized time assigns 150 s to every failure; it is not observed waiting.

All observed task clusters have the same success contrast. Consequently the empirical bootstrap success intervals collapse to a point; this does not mean zero uncertainty about unseen tasks or true population success. Stage totals also reflect different trajectory lengths and cannot establish intrinsic per-call model speed.

| Arm | Success | API calls | Local calls | All-attempt median s | Successful median s | Penalized mean s |
|---|---:|---:|---:|---:|---:|---:|
| deepseek_plan | 24/24 | 122 | 94 | 13.660 | 13.660 | 12.323 |
| vlx_plan | 0/24 | 0 | 52 | 4.746 | — | 150.000 |
| vlx_joint | 0/24 | 0 | 47 | 4.625 | — | 150.000 |

| Contrast | Endpoint | Difference | Paired task-bootstrap 95% CI |
|---|---|---:|---:|
| vlx_plan_minus_deepseek_plan | success | -100.000 pp | [-100.000, -100.000] |
| vlx_plan_minus_deepseek_plan | latencyMs | -8.887 s | [-12.131, -5.191] |
| vlx_plan_minus_deepseek_plan | failurePenalizedMs | 137.677 s | [134.495, 141.342] |
| vlx_plan_minus_deepseek_plan | planningMs | -2.619 s | [-3.750, -1.332] |
| vlx_plan_minus_deepseek_plan | groundingMs | -5.665 s | [-7.588, -3.479] |
| vlx_plan_minus_deepseek_plan | jointMs | 0.000 s | [0.000, 0.000] |
| vlx_joint_minus_deepseek_plan | success | -100.000 pp | [-100.000, -100.000] |
| vlx_joint_minus_deepseek_plan | latencyMs | -7.790 s | [-10.627, -4.512] |
| vlx_joint_minus_deepseek_plan | failurePenalizedMs | 137.677 s | [134.495, 141.342] |
| vlx_joint_minus_deepseek_plan | planningMs | -4.846 s | [-5.964, -3.569] |
| vlx_joint_minus_deepseek_plan | groundingMs | -6.646 s | [-8.503, -4.509] |
| vlx_joint_minus_deepseek_plan | jointMs | 4.242 s | [3.573, 4.910] |
