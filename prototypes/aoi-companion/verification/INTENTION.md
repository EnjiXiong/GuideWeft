# SAGE 0.11.0 task-intention verification

Development record for the task-change interpreter following published 0.10.0.
See the [decision](../../../docs/decisions/2026-11-01-task-intention.md) for its bounded
scope, data flow and additional model-call cost.

Verified on the Ubuntu desktop on 1 November 2026. This 0.11.0 increment is installed
and its source and verification documents are published together. It follows 0.10.0
at `b583f479d0d5724239401ddbb2674e6fa0dcbb15`. All new model cases use invented state,
pages and guide text. Real microphone testing remains deferred.

## Software and native checks

- 95 Node tests pass, including task-message routing, literal goal attribution,
  pending-question preservation, stale identities, timeout, Stop and late replies.
- 17 Python tests pass: 12 HUD presentation checks and 5 existing audio-state checks.
- 18 native GTK scenarios pass using mocked commands. These exercise the actual
  widget tree, including goal-change clarification, answer-only content, and an
  explanation displayed alongside the still-unanswered choices. They do not record
  audio or assess microphone/speaker quality.
- Host build and native Python compilation pass. The installed entry is
  `host-runtime-0af196e5f7f2.mjs`. Installed runtime source matches this build.
- Package dry-run includes 112 files and only that current Host bundle, with no
  private runtime paths. All 11 checked installed runtime artifacts match source.
  The running native HUD loaded state and continued polling without new error-log
  bytes; the synthetic task was stopped and recording/TTS remained idle.

The new interpreter has no tools. Tests assert that a changed goal replaces task
identity and clears old facts/derived progress, while explanation requests retain
the goal. Ambiguity and errors hold old controls. A classifier result never grants
navigation, form-write or completion authority. Answer-only handling removes any
model-generated next-step target and preserves an existing unanswered question.

## Actual configured-model development check

The installed official Harness used its configured `deepseek-flash` model against
the invented resource portal and guide. The eight handwritten cases in
`fixtures/task-intent/cases.json` are a development set, not a held-out evaluation
or a human study. The first full run passed 6/8:

- A quoted-text explanation returned an unwanted next-step suggestion. The fix
  introduced explicit answer-only classification, prompt instructions, and hard
  next-step suppression in validation and task state. The native card now renders
  the explanation while retaining any pending choices.
- The reported-completion case returned `MODEL_ERROR` from the model-call path.
  Its underlying provider/call failure was not diagnosed. No automatic retry was
  added; one later successful run does not establish provider reliability.

After the policy fix, a fresh full sequence passed 8/8 on each case's first request:

| Case | Expected and observed result | Request time |
| --- | --- | ---: |
| Meaning of application purpose | Answer only; goal retained; no next step | 3.221 s |
| Hypothetical future record query | Answer only; goal retained; no next step | 2.368 s |
| Explanation of quoted page text | Answer only; goal retained; no next step | 2.435 s |
| Change from new application to status query | Literal new goal; fresh `/records` target; no old project-brief requirement | 3.959 s |
| Ambiguous “change it” | One clarification; old actions held | 0.890 s |
| Answer with a new application goal | Literal new goal; old facts cleared; new guidance | 3.101 s |
| Report “done” | Continue with the statement; no completion inferred | 3.285 s |
| Explicit Stop | Local fast path; assistance stopped; no model call | 0.006 s |

Every case checked that sending the message did not change the browser URL, did
not add a completed step, and left recording and playback off. Replacement cases
also checked task identity, verbatim attribution and cleared facts. The query case
checked the observed destination and absence of an irrelevant application material.
Manual review found that the explanation answers followed the invented guide's
purpose/unknown-value rules and distinguished status lookup from a new application.
No real form was filled or submitted. The private Chrome configuration was restored
byte-for-byte after each run; the synthetic task was stopped afterward.

Times include interpretation plus subsequent guidance where applicable and exclude
the test's 3.1-second between-case pacing for the existing guidance cooldown. These
single observations are not latency percentiles or evidence of improved human
efficiency. Most free-text turns add a model call; task starts, page transitions,
ordinary buttons and explicit choice answers do not. The classifier is limited to
600 output tokens and 25 seconds, with no automatic retry.

Raw responses, runtime snapshots, endpoints and credentials remain in ignored local
runtime storage. This document records only synthetic cases and aggregate results.

## Remaining work

General semantic intention accuracy, selective natural-language fact correction or
deletion, broader recovery, full document retrieval, independently verified form
completion and matched human-efficiency evaluation remain open. A literal goal
quote proves attribution, not a correct interpretation. Actual microphone and
speaker tests wait until the microphone is connected.
