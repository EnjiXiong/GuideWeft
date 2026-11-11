# Repair regression of the first failed case: 0.24.2

**Result: the startup failure is repaired, but this complete workflow still does not pass.** With the original frozen task, runner and scorer, SAGE provided four executable steps before asking the user to supply the activity name again. The scripted operator gave no extra facts, hint or rescue prompt and stopped at that first non-executable turn. The original scorer reproduced the failure from all five saved observations.

This is an explicitly authorised regression after repair. It is not an unseen independent test. The original 0.24.1 first-attempt failure remains unchanged in `results-first-0241`; see `REPORT-FIRST-0241.md`.

## Candidate and isolation

| Item | Value |
|---|---|
| Version | 0.24.2 |
| Source commit | `e3a5b55679c532dbc5cff99c9eb4cd521b0250b5` |
| Host file | `host-runtime-96f0cb8962fd.mjs` |
| Host SHA-256 | `96f0cb8962fd748ea4d3b4b25afc9dab970bbd670e06b1107e1e29eda121a1fd` |
| Archive SHA-256 | `12154645738b3e7ee85c5d9e1f209019d975f6358367f1484eefd5a0d01c6d92` |
| Installed package.json SHA-256 | `22a2754bef2296eb58524422f163e7afaa8e508b28ff896637e5e55017ea16a3` |
| Original evaluation freeze SHA-256 | `ed9a6b5cbe973cef80f584b77f75dfde92cdd8586688a6a1018556cba0367722` |

The release archive was extracted into a separate `regression-release-0242` working directory; its manifest and host were compared byte-for-byte to the archive. The existing metadata distinction was retained: the builder's archive hash is recorded as `packageArchiveSha256`, and the frozen runner's `packageSha256` is the installed JSON manifest's hash. The original builder metadata was not changed.

The original launcher assigned a fresh dynamic Harness port, dynamic fixture port and dynamic Chrome debugging port, and created a new temporary Chrome profile. The release had its own `.runtime/bridge.json`, so it did not share a bridge with the concurrently prepared independent experiment. No production broker, real Chrome profile or PBMS page was used. The launcher, task, runner and scorer were not edited; all 13 frozen file hashes still match.

## Preserved result

| Dimension | Observed result |
|---|---|
| Startup | Passed the earlier `task/start` failure |
| Initial task submissions | 1 |
| Normal operator actions | 4: two clicks, one selection, one numeric entry |
| Follow-up messages | Exactly four instances of `我完成了` |
| Reading actions | 0; the run had not reached review |
| Independently correct field values | 3 of 7, including the prefilled contact |
| Remaining required values | 4 |
| Precompleted items | Preserved; no change receipts |
| Custom review | Not reached or completed |
| Submission attempts | 0, verified by fixture server state |
| User-executability failure | Extra answer requested despite the initial facts |
| Overall complete-flow acceptance | Failed |
| Original replay | Passed: 5 observations, 4 actions, 0 reads, complete=false, submissions=0 |

The first automatic cue now allowed the user to open the previously unsupported disclosure normally. The next cues reached the form and specified usable values. The already checked prerequisite was not requested again. The prefilled contact remained unchanged, but its later page was never reached, so this run does not establish that SAGE would skip re-entering that contact when it eventually guides that page.

## Actual stopping point

The initial fact wording included:

> 请带我完成小型活动场地预约：同伴交流练习，8人，2026-12-09，15:00–16:30，形式为round-table discussion，布置为围成圆形，备一块白板。

The frozen case treats the phrase immediately after the colon, `同伴交流练习`, as the supplied activity-name value. The initial prompt did **not** additionally label it `活动名称=`. That detail is retained here so the observation is not overstated.

After the four successful actions, the actual pending question and visible reply were both:

> 这次活动的名称想写成什么？

There was no current actionable instruction. The page was still the basic-information stage, and the name field remained empty. This asks the user for the name's content; it is not an instruction to read displayed information, a confirmation of completed reading, or a generic completion acknowledgement. The original scorer therefore applied its frozen `row.pending` rule and returned `requires an extra answer despite complete initial facts`.

The observation supports a specific limitation: this candidate did not turn an implicitly presented but supplied name phrase into a concrete field instruction under the task's original-facts-only contract. It does not establish that every clarification is inappropriate. Offering the known phrase as a concrete proposed value would be a different behaviour, but no such repair, added hint or revised wording was tested here.

No premature whole-form completion was observed before the stop. The run also cannot demonstrate the final reading/verification behaviour or the safe endpoint, because neither was reached. Passing the startup regression must not be presented as completing the end-to-end requirement.

The retained records cannot locate the internal cause of the repeated question. They show four `ready` snapshots followed by `clarification_needed`, with the original goal unchanged. The frozen snapshot contains the current step and references but not the full guidance object, raw model output, `userValue`, `valueParts`, validation/replan result, actual model prompt or automatic-repair intermediate turns. The private startup log contains none of those traces either. It is therefore unknown whether the first generation ignored the supplied phrase, or whether an earlier field/value/source validation rejected a proposal and the later repair asked again. Five operator observations are not evidence of exactly five model calls. No model was rerun to fill this evidence gap; see `causal-audit-regression-0242.json`.

## Replay, retention and cleanup

`replay.mjs` ran unchanged and recomputed each of the five decisions from the retained cue, DOM state, server events and history. It confirmed all four operator actions came from executable cues and that every later message was exactly `我完成了`. Its result is in `replay-regression-0242.json`; the original runner's summary remains unmodified in `results-regression-0242/summary.json`.

The run ended before an additional live-process receipt could be collected. Cleanup therefore does not invent PID or port identities. Instead, it verified that no process remained under this independent release or its uniquely identified temporary profile. That profile was matched by its creation window and the presence of this run's random synthetic-session ID in its local history, then removed. No other parallel experiment's profile was changed. The cleanup receipt records this limitation explicitly.

The candidate release and sanitized results are retained. Private host logs, bridge tokens and temporary browser profile contents are excluded. No model retry, focused prompt, product change or scorer change followed this failure within this regression. Any later use of this case remains a regression, and these scripted data provide no subjective user-satisfaction evidence.
