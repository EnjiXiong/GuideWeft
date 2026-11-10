# Task input capacity

Goals accept up to 1000 UTF-16 code units after trimming outer whitespace. Messages accept 1200, leaving room to state a full goal with an explicit change prefix. JavaScript and native Python use the same count; an emoji outside the BMP occupies two units. Inputs are validated, never sliced to fit. A general initial question longer than the goal limit remains a complete question and is not promoted to a partial inferred goal.

The start, goal editor, literal change, interpreted exact goal quote, task-package goal and task-package speech prompt (the package’s one-sentence task hint, also limited to 1000 units) preserve the accepted goal. Intent classification has a 2400-token output budget to accommodate the existing exact goalQuote schema for longer Chinese text. Provider selection, permissions and retry policy are unchanged. Ordinary clarification answers (240) and user facts (400) retain their independent limits.

Only POST /api/task/start has a 32 KiB JSON body cap: a 1000-unit Chinese goal, 3000-unit guide, 120-unit title and roughly 2000-unit Chinese URL can require more than the former 16 KiB. The guide/title/guide-evidence bounds remain unchanged. Other ordinary JSON routes retain 16 KiB, and audio retains its separate existing cap. These byte caps remain additional admission limits, including for escaped JSON; no route accepts an unbounded body.

Invalid goal edits are checked before resetting the current task. Native editors retain their drafts when validation or a request fails, and overlong input remains editable instead of being silently clipped. A valid replacement still intentionally resets old task identities and derived progress. Source, mode, final-review and submission guards are unchanged.

## Verification and limits

Source 6c9470c66c473be1150ac3086d4f7f6b3fe30410 passed 410/410 JavaScript checks with zero skips, including the same 410 checks from the immutable release source. Python checks passed 45/45, including 16 HUD checks. Independent review reran 98 JavaScript and 21 Python checks and separately exercised command failure/Stop callback ordering through the actual methods with test substitutes. The UI author is distinct from that reviewer.

These are software and method-level checks. This increment has not had visible GTK interaction on the locked desktop, nor Windows compilation/runtime verification. The packaged native input helper is present. A frozen complete workflow and real PBMS continuation remain separately reported; no task/guide was shortened to make an admission failure disappear.
