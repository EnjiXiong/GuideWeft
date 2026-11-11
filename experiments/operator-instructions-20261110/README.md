# Explicit opening instruction guard

assessOpenInstruction(instruction, targetLabel) is a pure, conservative language
check. Both inputs are text: the visible instruction and the current visible
control label. It returns {allowed, reason} and performs no action.

Use it only to replace the blanket negation check inside an operator's existing
closed-combobox opening branch. Preserve all existing cue, DOM, target,
availability, action, completion, and scoring checks. Do not require a product
implementation marker such as choiceDisclosure. This helper is not permission
to open a control, change a value, select an option, save, or submit.

The supported affirmative syntax is deliberately narrow: an imperative
打开/展开 or open/expand, followed directly by the exact current label,
optionally quoted, with a small set of polite prefixes and option-reading tails.\nThe explicit accessible-name form 框中的选择控件（辅助名称为「label」）\nis also supported when label exactly matches the supplied current target.
Negations of other actions (不要选择, do not submit) can coexist with an
explicit opening command. A prohibition of opening, expanding, or clicking
anywhere in its clause causes refusal, including coordinated prohibitions.
A comma without a new explicit 请/please command does not end a prohibition;
an explicit contrast or sentence boundary can do so.

Conditional, hypothetical, quoted-example, questioning, mixed-target, and
unrecognized command forms are conservatively refused. A prohibition about
opening another control is also refused rather than attempting to resolve its
target. This is not a general natural-language-understanding claim. Exact target
matching is case-sensitive before command parsing; partial target names do not
qualify. All remaining clauses must match a small auxiliary grammar: a quoted static\nChinese section prefix (在「section」中), inspect options,\nretain the existing selection, prohibit selection/save/submission, or report\ncompletion. Unknown trailing prose is refused, rather than assumed harmless.\nIt can reject valid paraphrases. Quoted whole commands, unmatched/nested\nquotations, and recognized authorization conditions (including trailing ones)\nare refused. A short quoted reporting utterance after a clear command does not\ncreate or remove opening permission.

All examples are newly invented generic text. No task fixtures, answers, or
execution traces were consulted. Tests exercise only this pure helper:

    node --test experiments/operator-instructions-20261110/open-instruction.test.mjs

Adopting this helper requires a separately versioned operator protocol and
mechanical audit that the replaced negation guard is the only behavioral change.
Original attempts and scores must remain unchanged. These tests provide no
workflow completion or user-satisfaction evidence and make no model calls.
