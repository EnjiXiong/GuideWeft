# Attempt 01 — 0.24.0-dev.1

This is a failed/incomplete development attempt, retained in full. The obsolete English guide condition stopped after four normal actions and one neutral reread: the model split the supplied output note into `valueParts`, and the renderer changed the supplied comma into a semicolon. The strict scorer refused to fill a different literal value; a neutral continuation repeated the same issue. No later stage was reached in that condition.

The aligned Chinese guide condition supplied the original note correctly, reached the synthetic file selection as its sixth action, then the bridge reported `MODEL_ERROR` / HTTP 502 while asking for continuation. This is an infrastructure/model-call interruption, not a terminal workflow pass or a measured final-review failure. `failure-terminal.jsonl` retains a final read of the resulting public fixture state. The run did not retry or fill missing values silently.

The old case, goal, expected values, fixture, and frozen scorer remained unchanged. No production tab or process was used. Each condition retained the user's prechecked choice and issued zero submissions. The launcher exited and cleaned up its owned Harness and Chrome processes. The next candidate will preserve contiguous exact source phrases when `valueParts` merely splits existing supplied text; the scorer will not be loosened.

Recompute: `node replay.mjs attempt-01` from the parent experiment directory.
