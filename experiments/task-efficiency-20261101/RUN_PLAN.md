# Run conditions and prospective replication decision

The routing and guidance tracks were independently frozen before their first test
requests. While those tracks ran, public model/package downloads were still active
on the desktop. The first routing attempt is retained in full; it is not silently
discarded or treated as a quiet-network latency benchmark.

Before inspecting per-arm latency, the decision was made to repeat the *entire*
frozen routing schedule once after downloads/installations finish, with unchanged
prompts, scoring, cases and order. This replication is the primary routing latency
table. Report first-attempt accuracy/calls alongside it; do not select the faster
trial or pool repeated requests as new independent contexts. There is no further
optional repetition based on either result.

The grounding track starts only after its separate smoke inputs and environment
pass setup checks. Its primary run uses the same quiet-network condition and a
resident local model. The guidance track primarily measures first-request contract
coverage; its under-download latency is descriptive and not compared to grounding.

First guidance attempt: 22/24 strict contract cases passed. Manual review of all
24 responses found two structured `missing` omissions (`g16`, `g22`): both answers
explicitly instructed leaving the unknown date blank, but returned `missing:[]`.
The original strict failures remain failures. They are not recoded as successes.
All four route-query cases omitted the new-application material requirement, and
all eight missing/conflicting-rule cases withheld a route decision. This review is
the implementing agent's fixture-based assessment, not an independent blinded human evaluation.

The first routing errors were confined to two pending-question deferrals: the
model-only arm treated “不知道” as a new clarification and “暂不回答” as Stop, on
each repeat. The hybrid's exact deferral path preserved the intended distinction.
These observations do not authorize changing the frozen model prompt or test set.
