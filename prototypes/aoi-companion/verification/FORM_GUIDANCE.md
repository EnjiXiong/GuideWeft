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

Run npm test, scripts/check-portal-reader.mjs with SAGE_TEST_CHROMIUM set, and scripts/check-form-guidance-installed.mjs with an isolated idle test bridge. The last check uses the actual model and measures the fixture overlay. Keep formal study cases separate. Live PBMS terminology and whether users can follow the revised guidance still need a collaborator session. See issue #7.
