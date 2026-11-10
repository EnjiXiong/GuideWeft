# Recovering a failed guidance response

Creation was already tested and its result is retained. Current real acceptance starts at the existing BR detail; software checks and disclosed synthetic runs do not establish that the subsequent real PBMS workflow is complete.

## Preserved failure and attribution limit

The sole formal 0.24.6 run under actor v3 stopped after two navigation actions with HTTP 502 / MODEL_ERROR. It recorded three guidance calls, one existing format-repair call and no fact checks. There was no read or field write and no final summary. Two recorded decisions were partially audited; complete replay remained unavailable.

The counter sequence establishes that the last guidance candidate triggered a typed GUIDANCE_* rejection and the existing repair path. It does not identify that first sub-code. Final MODEL_ERROR can arise from a provider finish error/abort or from other native exceptions, including session handling, validation and target revalidation. The frozen bridge retained only the API code, and the available records do not identify the final branch. The original report is experiments/workflow-actor-v3-20261110/REPORT-0246-V3-ATTEMPT-01.md.

Independent pure probes found four JSON type holes: missing:[null], and object values with toString:null in targetId, uiAction or valueText. They could raise a native TypeError instead of a typed guidance rejection. This is a verified software defect, not proof of the cause of the historical run.

## Behavior and diagnostics

The affected JSON fields now reject invalid types before coercion/property access. Source, quote, option, target and final preparation checks remain unchanged. The existing one-repair arrangement, provider choice and token budget are unchanged.

Final typed guidance rejection and MODEL_ERROR reuse the existing continuation hold. The task, guide and pending completion are retained; the current stale step/cue is cleared and ordinary continuation observes the page afresh. A failure is not converted into a missing-user-fact conclusion, an accepted step or a completed task.

A bounded 64-event in-memory ring distinguishes preparation, provider dispatch/stream completion, local session recording/flush, validation/repair, fact checking and target revalidation. Its fixed metadata excludes raw responses, message text, arbitrary key/error/provider strings and private page facts. Diagnostics are optional: their formatter cannot change the guidance outcome. The ring has host-session scope; request ID and attempt distinguish old/new work, and a late cancelled result cannot modify the new task.

Diagnostic events and local prechecks are not model calls or model-output failures. Only actual dispatch increments the existing counters. A known safe stage can localize a later failure without retroactively explaining the earlier uninstrumented run.

## Software verification

Frozen source: 9bff92885b06c95b2738cb631ad36089e1b6bc4c. The immutable 0.24.7 build passed 394 software checks; 16 HUD checks passed on that source. Independent review passed 104 targeted JavaScript checks and 16 HUD checks, and reran all four original type probes. Pure host stubs verify stage/counter wiring; cancellation, task replacement, retained completion and the normal continue action are covered.

These are software results. Complete-model, held-out and real-desktop results remain separate, and none of these counts establishes subjective satisfaction.
