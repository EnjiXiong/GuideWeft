# Recovering a rejected factual check

Creation has already been tested and its result is retained. This change supports continuation from the existing BR detail and does not establish completion of the remaining real financial workflow.

## Observed failure

The disclosed synthetic workflow on 0.24.5, using review-progress protocol v2, stopped with FACT_CHECK_SCHEMA after its third action when the ordinary completion message was sent. There had been four guidance calls and one fact-check call, and no read action. The new read-repeat rule had not intervened. No final summary was produced; three recorded decisions were partially rescored, not represented as a complete replay.

That run retained no raw checker response, finish kind or schema sub-issue. Its cause cannot be narrowed to JSON formatting, length, source or target validity. The incomplete prompt contract is independently reproducible but is not proven to be the cause of that run. The original failure remains in experiments/workflow-actor-v2-20261110/REPORT-0245-V2-ATTEMPT-01.md.

## Changed behavior

The prompt now states the exact response contract. Every assessment still undergoes exact source, quote, target and native-field validation. After one rejected assessment, one fresh tool-free call may reassess the same frozen input and fixed issue. Invalid raw output is never reused as a fact or candidate value. Source substitutions, fuzzy quotation and voting are not permitted.

If the second assessment is rejected, continuation is explicitly held with the task, guide and pending completion report preserved. The stale cue and step are cleared. The existing interface offers a usable continuation action that observes the page afresh; automatic observation does not keep retrying the held check. A hold is neither a missing-user-fact conclusion nor an accepted completion.

Each actual dispatch counts as a fact-check call in the session total. Bounded, value-free diagnostic receipts separately identify check and attempt. They contain only fixed issues, allowlisted finish/shape metadata and counts, with no raw output, private values, arbitrary key names or parser/provider messages. The scope is the host session; reset or a new task does not relabel an old late receipt as a new result.

## Verification and limits

The frozen source is 6a49b11bff0f86ba85570b638679f687497293bc. The immutable 0.24.6 build passed 385 software checks; 16 HUD checks passed on that source. Independent review passed 100 targeted JavaScript checks, 16 HUD checks and an additional interleaved old/new-call probe. Source/quote/target guards and final preparation guards remain intact.

These checks cover recovery, cancellation, reset/new-task isolation, native missing-state rechecking, counters and the visible continuation entry. They are not evidence that a real model always returns a correct assessment, that a human can finish PBMS, or that users are satisfied. Complete-model workflow results and the real-desktop state are recorded separately; this document does not convert installation or software tests into real acceptance.
