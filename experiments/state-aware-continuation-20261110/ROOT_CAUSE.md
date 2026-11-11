# Read-only terminal-guidance diagnosis

This appendix was written after collection, without changing product code, test definitions or outcomes, and without any further model run. Source references below refer to tested product commit 98787651223cb262578935b12061c1bd5a5a73fd. The saved records contain post-validation guidance, not the provider's original response; causal conclusions are limited accordingly.

## What is established

**Obsolete-guide heading instruction is produced by the form-grounding renderer.** The saved step targets the h2 heading 数字化委托核对. In lib/form-guidance.mjs, line 141 maps read to 查看; lines 184–185 build the short instruction from the selected page label; lines 188–189 replace both the instruction and, ordinarily, the summary. A separate explanatory summary survives only for a follow_up turn without competing direction language. A normal completion_report does not meet that exception.

The saved final step also retains expectedObservation listing the requested fields, accepted file and pickup arrangement, and preconditions stating that the review page is open and the confirmation is checked. This supports a read/review interpretation of the model-selected step. It does **not** prove that the raw model response contained a safe stop instruction which the renderer removed. It does establish that the displayed heading-only wording is normalized product output, so attributing its brevity entirely to the model would be unsupported.

**Current-guide terminal text is the generic formGap(..., unseen) output.** The observed reply exactly matches lib/form-guidance.mjs lines 12–19 with an empty guide term. Grounding can generate this gap when the raw result explicitly reports an unseen/ambiguous control (line 88), when a no-step summary contains action words (line 91), when target metadata or citations fail (line 103), or when the requested action cannot apply (line 146), among other checks. Several branches share the same public message. The saved final state has no step or cue, so it cannot identify which branch fired.

**The visible gap is not the coverage guard's direct message.** guardFormCompletion (lines 56–82) returns a remaining-field reminder, an incomplete-observation replan, or 请核对当前字段内容和所需材料是否符合办理要求。 Its direct output is different from the current-guide terminal gap. task-flow.mjs lines 171–185 can re-observe and replan following an incomplete-observation result, so a coverage intervention earlier in the same turn cannot be ruled out from final snapshots alone.

**This custom panel is not a direct unsupportedGroups probe.** chrome-observer.mjs lines 147–155 recognize that counter through a visible table row containing hidden backing input, a picker and display text, with no supported field in the row. The fixture instead uses a div group with visible text and a native confirmation checkbox. The independent scorer verifies its text and confirmation event; that does not establish that the product's unsupportedGroups detector was exercised or caused the terminal behavior.

## What cannot be concluded

The records cannot distinguish “the model never produced an appropriate stopping response” from “a model stopping response was replaced or rejected by a later grounding branch” in the current-guide run. They also do not prove the obsolete-guide normal path is permanently stuck: its last cue could be a legitimate read action, but the pre-registered runner then used a neutral request rather than performing that read and reporting completion. No additional run was made to resolve that branch.

One static edge case merits review: directions in form-guidance.mjs line 10 matches action words even inside a negative instruction. The no-step check at line 91 could therefore reject a harmless stop-only summary containing 不要点击提交. This is a code-path possibility, not an observed reconstruction of this model response.

## Suggested changes to consider later

1. Give a requested review boundary a bounded stopping response which preserves the no-submit instruction and attributes completion reports to the user, without claiming that every business requirement or value has been independently verified. Keep the missing-field and unknown-scope protections intact.
2. Preserve relevant comparison and stopping language when normalizing a read/review action; a target label alone can erase the purpose of the step. Apply the same caution to confirmation checkboxes so selecting “reviewed” is not treated as proof of reading.
3. Handle negative action language clause by clause in no-step safety checks. A prohibition on clicking Submit should not itself require an actionable target.
4. Retain compact reason identifiers for grounding rejection and completion-guard replan in future sanitized test traces. That would distinguish coverage, missing target, unsupported action and explicit model uiGap without storing private page values or host logs.

These are recommendations only. No implementation change or follow-up inference is part of this experiment.
