# Aggregate attention heatmap — 4 November 2026

SAGE 0.16.0 implements the user's [region-coverage decision](../../../docs/decisions/2026-11-03-attention-heatmap.md).
The optional channel accumulates estimated attention for supported form regions,
then joins it with fresh form evidence. It does not use the old point-localization
pass gate. Human region utility and task benefit have not yet been measured.

## Behavior and scope

- More → 关注热图 shows a retrospective, click-through region heatmap over the
  current work page. A fixed teal intensity represents accumulated dwell; dashed
  regions have insufficient measurement. It follows scrolling, closes with Esc
  or the same menu item, and expires after 30 seconds. It is not a fixation map.
- A fieldset is one coarse content region; controls outside fieldsets use their
  own bounds. The current supported scope is the same unambiguous native form
  as the page checker, not arbitrary website text, embedded frames or custom widgets.
- Regions bind to task, document epoch, form/node identity and a content version.
  Filling does not erase attention already accumulated during that activity.
  Replaced nodes/changed instructions discard the affected aggregate; page
  transitions keep up to six separate document records, never one screen bitmap.
- Six reference positions establish a session-only affine coordinate mapping.
  There is no held-out point pass/fail requirement for this aggregate path.
  Numeric degeneracy, stale/missing eye input and invalid geometry still abstain.
  Mapping preparation does not enable recording; the user explicitly starts it.
- Window/viewport geometry changes require new setup. Physical camera movement
  and posture drift are not automatically detected; repeat setup when moved.
  Cross-session mapping reuse and automatic quick checks remain open.
- Samples use a separate coverage transport. They cannot select an execution
  target, change the guidance referent, start an LLM call or submit a form.
  The old point-attribution transport and its stricter gate remain separate.

## Declared engineering defaults

`region-dwell-v1` uses 1,500 ms measured exposure and 750 ms accumulated region
dwell to distinguish sufficient versus limited records. At least 60% of a region
must be exposed for this region-level accounting. These are development settings,
not validated reading thresholds or accuracy claims; very large sections can
remain unknown and may need subdivision after actual task observations.

The point-to-region tolerance is 24 CSS px, independent of the old error radius.
An ambiguous boundary abstains; one sample contributes to at most one region.
Only consecutive hits to the same region add dwell. Gaps above 600 ms add nothing;
each interval contributes at most 300 ms. Missing/stale frames break continuity.
Colors use a fixed 1,500 ms scale rather than rescaling each view to its maximum.
Display intensity never grants extra coverage or represents a reading probability.

Fresh required-empty/invalid observations retain priority regardless of gaze.
Filled, sufficiently covered regions create no new reminder. Filled regions
with limited measurements can appear as optional review suggestions **only on an
explicit review request**. Dismissal suppresses the suggestion until relevant
edits. Unknown attention never becomes a missing-field error. File selection,
successful upload and semantic correctness remain separate facts.

## Software verification

- Companion suite: 123 tests initially passed; the additional task-flow heatmap
  test and affected regressions subsequently passed (124 distinct companion tests).
- Vision suite: 42 tests passed, including the six-anchor aggregate path,
  separate transport, retained old point-gate failures and geometry fallback.
- Synthetic records exercise attended versus deliberately skipped regions,
  all-region coverage, ambiguous boundaries, partial exposure, gaps/replays,
  scroll rebinding, edits versus replacement, per-document isolation, joint
  review, missing-field priority and optional-suggestion dismissal.
- Actual Chromium DOM checks verify aggregate overlay rendering, scroll binding,
  toggle/Esc close, click-through behavior, no self-induced layout invalidation,
  no form events, and the existing exclusion of values/file names/credentials.
- GTK checks pass 26 named behaviors, including the heatmap menu action and
  its disabled idle state. No permanent main-panel text or button group was added.
- Input/Python parity and prior failed human point measurements are retained.
  These software checks do not turn those failures into passes.

The initial browser smoke selector expected the former English idle wording;
it was updated to check UI readiness independently of that wording. Media in the
installed smoke check is mocked with missing-device responses and canvas streams,
not a real camera. No new human gaze recording is part of this increment.

## Next content-level development check

Use the [three-section invented form](../fixtures/attention/index.html). This is
a single-user development check, not a controlled efficiency study or a population
accuracy result. Do not tune thresholds from this check and report it as held-out
performance; use fresh tasks for subsequent evaluation.

1. With the camera stationary, establish the six-position map once. Start a fresh
   aggregate record. Review the project and schedule sections naturally, deliberately
   leaving the contact section unreviewed. No prescribed fixation or dwell command.
2. Stop capture and inspect the retrospective heatmap and explicit review. Record
   whether the attended sections have stronger coverage and whether the skipped
   section is falsely marked sufficiently covered. Keep unknown distinct from limited.
3. Start a separate fresh record and review all three sections. Check missed coverage
   and that complete form evidence plus sufficient coverage adds no gaze-only prompt.
4. Clear one required field in a separate control and request review. It must be
   reported independently of that region's gaze status. Repeat with camera off to
   retain the useful page-check baseline.

Retain all attempts, setup time, unknown/false-covered/missed-covered regions and
unnecessary reminders. No raw images are needed. Model adaptation becomes a
conditional investigation only if these region-level observations justify it.

## Data and deployment

Camera frames/landmarks and the fitted map stay in provider memory. Coordinates
cross only the authenticated loopback bridge; the Host retains bounded region
times, not a per-frame trace. No new upload, persistence or model prompt was added.
Stop releases capture while keeping this task's aggregates for retrospective
viewing; new camera setup/session or task reset clears them. Ending the Host clears
memory. Private runtime markers, logs and previews remain outside Git.

Desktop package: **0.16.0**, protocol **9**, host **host-runtime-7a06f4f268db.mjs**.
Installed through the official Harness plugin manager; the owned idle service was
restarted to load the immutable host. No commit or push is part of this increment.

Installed smoke passed with the real local model and mocked media; all three served assets matched the build. The final host also clarifies coverage-ready status and removes overlapping heatmap badges; affected bridge and browser checks passed again. New coverage routes reject unauthenticated and missing-session requests. Final state: camera off, pointer input, no task/execution, prior paused/automatic preferences restored.
