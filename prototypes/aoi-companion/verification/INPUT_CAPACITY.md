# Task input capacity

Goals accept up to 1000 UTF-16 code units after trimming outer whitespace. Messages accept 1200, leaving room to state a full goal with an explicit change prefix. JavaScript and native Python use the same count; an emoji outside the BMP occupies two units. Inputs are validated, never sliced to fit. A general initial question longer than the goal limit remains a complete question and is not promoted to a partial inferred goal.

The start, goal editor, literal change, interpreted exact goal quote, task-package goal and task-package speech prompt (the package’s one-sentence task hint, also limited to 1000 units) preserve the accepted goal. Intent classification has a 2400-token output budget to accommodate the existing exact goalQuote schema for longer Chinese text. Provider selection, permissions and retry policy are unchanged. Ordinary clarification answers (240) and user facts (400) retain their independent limits.

Only POST /api/task/start has a 32 KiB JSON body cap: a 1000-unit Chinese goal, 3000-unit guide, 120-unit title and roughly 2000-unit Chinese URL can require more than the former 16 KiB. The guide/title/guide-evidence bounds remain unchanged. Other ordinary JSON routes retain 16 KiB, and audio retains its separate existing cap. These byte caps remain additional admission limits, including for escaped JSON; no route accepts an unbounded body.

Invalid goal edits are checked before resetting the current task. Native editors retain their drafts when validation or a request fails, and overlong input remains editable instead of being silently clipped. A valid replacement still intentionally resets old task identities and derived progress. Source, mode, final-review and submission guards are unchanged.
