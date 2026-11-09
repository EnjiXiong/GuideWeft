# New embedded-form test of SAGE 0.21.1

Both runs found the correct service entry. Both stopped at the first required field after the inner page navigated, with no actionable instruction or outline. Neither complete draft was prepared.

## Frozen setup

The application was frozen at fed180afd92ad2f4a0bca42bd379f0b9eed03bdf. The evaluator then created a new sample-analysis request, with current and obsolete guide wording on identical pages and facts. The two-condition order and complete fixtures, scorer and runner were committed at 36edb30 before any model call.

The outer page held an iframe. Its home page linked to a required analysis-type select. Selecting that type would navigate the inner frame to the other required inputs and supporting-file field, then to review. Field captions were adjacent paragraphs with no label or aria association. The task requested an operation in English while the page option was Chinese. The current guide used the live Chinese wording. The old guide used English labels and the former navigation wording.

Both runs used an isolated installed Harness and a disposable headless Chrome on the desktop, with a 1280 by 1000 window. A model-free mechanical check followed the whole fixture and verified iframe cue-coordinate conversion, required inputs, accepted file transfer and the terminal scorer. Initial startup waiting and the viewport were corrected during that mechanical preparation. Product bytes and the completed experimental materials were frozen before inference.

## Initial output and actual state

| Guide | First output | State after entering the service and saying completion | Neutral continuation | Final observed state |
|---|---|---|---|---|
| Obsolete | Correct automatic outline and instruction for 样品检测登记 | Inner document reached the visible 检测项目 select. SAGE returned insufficient evidence, with no step or outline. | Same insufficient-evidence response | Select empty. No file received. No submission. |
| Current | Correct automatic outline and instruction for 样品检测登记 | Same inner-page transition and insufficient-evidence response | Same insufficient-evidence response | Select empty. No file received. No submission. |

The rejection message was “当前读到的页面还无法确认指南这一步对应哪个控件。打开相关页面或展开菜单后，点「重新指引」再核对。” The operator supplied one neutral continuation request in each run. It contained no field name, correct option or next-subgoal hint. The repeated response on unchanged evidence established a stall under the frozen protocol.

Each first page and its selected service were observed within the iframe. The browser recorded the inner path changing from home to type while the outer path remained fixed. The first outline was measured correctly, which confirms that the observer could follow a real SAGE cue through the frame. At the failed step, SAGE itself reported no current step, and the observer saw no outline. This outcome cannot be attributed solely to missing a displayed cue.

## Interpretation

The current-guide condition also stalled at the first field. This leaves field observation, navigation handoff and instruction validation as possible sources to inspect. The trace does not identify the internal cause. The translated option, later same-page fields, supporting material and final review were not reached during normal assistance.

The two prior 0.21.0 workflows demonstrated continuation on their direct-page forms. This new embedded legacy form exposes an additional boundary in 0.21.1. These are two runs on one authored workflow, with no participant measurement. The case now serves as regression material. A future transfer claim needs another fresh workflow.

## Records

Results retain all six scored observations and four user follow-up messages. Each observation includes SAGE's original goal, instruction or gap response, actual outer/inner paths, cue hit, field values and independent fixture events. All submission counters were zero. Run node replay.mjs to verify the frozen file hashes and recompute the outcomes without model inference.

## Subsequent model-free reader diagnosis

After both primary runs ended, we executed PAGE_EVIDENCE from the frozen product commit directly on a fresh copy of the failed inner page. The select had the adjacent paragraph caption 检测项目：, including the colon, inside a container holding that one control. The frozen reader returned the outer and inner headings but omitted the form field.

For a controlled comparison, we replaced only the paragraph wrapper with its unchanged text node. The same frozen reader then returned 检测项目 as a form-field with the live options. The field, option contents and caption text stayed identical. The evidence extraction rule accepted inline prefix elements but rejected a standalone paragraph. This locates an observation-layer omission at the first blocked step. Later-stage behavior remains unobserved in the primary runs.

The synthetic DOM and both actual reader outputs are preserved in diagnostics/reader-comparison.json. This comparison made zero model calls and does not change either primary outcome.
