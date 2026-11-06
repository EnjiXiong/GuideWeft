# Guide-backed instructions on the current form · 0.19.0

When a guide and the current page disagree, the guide describes the task and its documented requirements. Chrome supplies the label, role and visible grouping for each on-page action. SAGE keeps the site's original language in the instruction and explains the action in Chinese.

The reader distinguishes visible captions from accessibility names, including visible aria-labelledby text and an empty field's visible placeholder. It reads visible controls inside same-origin frames and navigation outside main. HTML name/id attributes cannot supply an instruction label. The model can map a translated or renamed function to an observed control. The host binds the rendered step to its cited page target, rechecks it before display, and retires the step if the control changes in place. A partial page observation supports an evidence gap, not a conclusion that a feature has been removed. Same-caption controls can be identified by a visible group, while indistinguishable targets are held. Document-backed preparation and business-rule questions retain their separate paths.

## Development checks on the Ubuntu desktop

On 6 November 2026 we ran the configured DeepSeek model through the SAGE task API and Chrome 155 using an isolated browser profile and invented forms. The three guide excerpts were held fixed between versions. These are engineering cases chosen for B01. They do not estimate general accuracy or participant satisfaction.

| Guide and live form | Pass criterion | Final 0.19.0 run |
|---|---|---|
| The guide names 支付流水 in the upper right. The page has Payment records under Expense history. | The step uses the English page label and the highlight reaches it. Relabel it in place after display. | Passed. The old step was withdrawn and task progress stayed unconfirmed. |
| The guide names 雇主单位 in the lower left. The current form has two 所属机构 fields, under 收款人 and 出差人. | The instruction names 出差人 and the measured center of the actual highlight lands in that fieldset. | Passed. |
| The guide names 流转轨迹 on the left. Only contact fields are visible. | Explain the missing evidence and emit no actionable step or target. | Passed. |

A 0.18.0 run on the contact-only page still directed the user to look on the left for 流转轨迹. In another 0.18.0 run the same-caption case stopped without a target. A comparison run and an early candidate run each encountered a model service error. The final candidate completed all three cases in a single run. The checks generated no form writes.

The real Chrome reader check additionally covers an icon-only accessibility name, hidden and technical-only labels, a same-origin embedded field, duplicate unqualified controls, and a changed label. The click-through/persistence and review regressions passed. The Node suite passed all 145 tests.

Run npm test, scripts/check-portal-reader.mjs with SAGE_TEST_CHROMIUM set, and scripts/check-form-guidance-installed.mjs with an isolated idle test bridge. The last check uses the actual model and measures the fixture overlay. Keep formal study cases separate. The following check uses the real PBMS page. See [issue #7](https://github.com/EnjiXiong/sage/issues/7) for ongoing user feedback.


## Real PBMS home page, 6 November 2026

**Outcome: the installed 0.19.0 system pointed to the wrong control.** The check used the signed-in Chinese PBMS site in Chrome on the Ubuntu desktop and the original August 2026 Word guide. Its file hash matched the original in the desktop task-pack manifest. The task was limited to locating the first menu. The operator used no form-entry, record-creation, save or submission action.

| Observation | Result |
|---|---|
| Guide and independently established target | The instruction and illustration on p. 5 use `Student Travel → New`. On the live Chinese home page the corresponding collapsed navigation header was “学生报销”. Its own menu contained “新建BR”. |
| Input to SAGE | The guide excerpt was the original sentence from p. 5. The goal was “我准备办理本科毕设费用报销。请根据原指南，只指出在当前首页应该先展开哪个栏目，并定位给我看。不要点击网页、创建单据或提交。” Neither input supplied the Chinese header or its position. |
| First completed guidance after connection | The installed application's displayed step and reply were both “点击「常用」。” Its reference was “常用”, an already-selected tab. Guidance status was `insufficient_evidence`, yet the task had an actionable target. No completion was recorded. |
| Automatic cue | An independent hit test on the actual outline found its center at viewport CSS coordinates (28.0, 115.5), over an icon inside the “常用” tab. The correct expandable header occupied x=1–174, y=1132–1159. The center missed it, the header stayed collapsed, and the same wrong cue was present at the second observation. The operator did not press Locate, click either target or substitute an overlay. |
| Page evidence | The installed SAGE observation contained 12 candidates and no “学生报销”. Running the shipped reader directly on the same page reproduced that omission. The visible header was a clickable accordion title built from div elements without a control role. The child menu was collapsed at the time of guidance. |

The tester first navigated a duplicate page during connection setup. Chrome confirmation also timed out before the successful SAGE attachment. Those setup attempts produced no model step. The table records the first completed model response. The collaborator was absent, so this record contains no participant observation or satisfaction rating. The original Word and private page captures stay out of the public repository.

A regression should require the displayed Chinese header and an outline landing on that header on the collapsed menu. An already-selected parent tab cannot advance this step. If the system cannot identify a relevant actionable control, the task should keep the evidence gap visible and withhold the unrelated click instruction.


## Read-only navigation exploration in 0.20.0

For a document-guided task, the observer inspects the navigation labels already loaded under each supported, visible disclosure header. It recognizes native details, explicit ARIA control relationships and the legacy accordion pattern used by PBMS. The model compares the purpose of these routes with the goal and guide. Only the visible control gets a page-target ID. A cited child must belong to that header. The outline and task card are revalidated against changes in the caption, disclosure state and cited child. User expansion triggers a fresh observation. Inspecting an unavailable or lazy-loaded branch can yield no child evidence.

**Development checks on the Ubuntu desktop.** Two synthetic pages used identical visible workspace names and the same obsolete guide. The attendance-receipt destination was under the first workspace on one page and the second workspace on the other. The configured DeepSeek model selected the appropriate header on both pages and the actual outline hit each header. In the first candidate, one reply selected the correct header but omitted its child clue, failing the predeclared full check. The final renderer reports the single observed destination when the model omits that optional label. Both swapped cases and the three earlier language, section and missing-control cases passed together on the final build. These are chosen engineering regressions.

The browser check also exercises ARIA, native and legacy disclosures, excludes hidden or disabled entries and form values, keeps collapsed children out of the clickable list, and rejects a stale child match. The task-flow check exercises observing the just-expanded branch while preserving unconfirmed progress. All 148 Node checks passed.

### Repeat on the signed-in PBMS desktop

The operator used the original Word sentence and exactly the same Chinese locate-only goal as in the 0.19.0 failure above. The inputs contain neither current Chinese menu label. Chrome authorization initially timed out, one model request failed during connection setup, and the portal required institutional two-factor sign-in. The user signed in. Setup and sign-in responses were excluded from the signed-in task observation.

On the authenticated Chinese home page, the first completed 0.20.0 task response was **“要展开的栏目是「学生报销」。栏目内列有「新建BR」。”** The current-step card, spoken-text source, cited header and checked child agreed. The header was still collapsed. The operator did not click Locate or either menu item. An independent capture of the physical Ubuntu screen showed the application's blue outline around the entire “学生报销” row, including its expansion chevron. Its bounds in physical screen pixels were (123, 1301) to (296, 1328), exclusive at the right and bottom, on a 2560 × 1440 screen. Only the cropped cue is kept in the private desktop verification directory.

The task reported zero confirmed business steps. No record was created, filled, saved or submitted. This is a repeat of one known failure on the real site. The test measured system output and its displayed position. A collaborator's independent recognition, completion time and satisfaction have not been measured in this retest.
