# Live region-attention development check — 4 November 2026

**Outcome:** the recorded gaze did not distinguish user-reviewed left/right
sections from the intentionally unreviewed middle section. This is a failure of
the intended aggregate application in these observations, not a failure against
the old pixel-error gate. Camera-free required-field checking remained useful.
The intended all-reviewed control was **not completed** and remains untested.

## Setup and evidence boundaries

The tested desktop was SAGE 0.16.0, protocol 9, host
`host-runtime-7a06f4f268db.mjs`, preprocessing `python-parity-v1-2026-11-03`.
The existing model weights and aggregate policy were unchanged throughout capture.
Six reference targets established an affine map in **17.150 seconds**, without
held-out point-error acceptance. The participant confirmed following all six
targets with the camera stationary. Application setup counts: 156 frames,
99.36% usable. The separate driver counted 165 messages around setup; its interval
is not identical. Video input was 640 × 480.

An owned test Chrome profile displayed an invented, already filled native form
with three fieldsets: project / contact / schedule. All were exposed. Coordinates
and labels came from the actual DOM, not estimated screenshot boxes. Their y
bounds were 132–490 CSS px; the policy's 24 px tolerance extended this to 108–514.

`region-dwell-v1` was frozen before capture: 1,500 ms measured exposure, 750 ms
region dwell, 600 ms maximum interval, 300 ms maximum contribution per interval,
24 CSS px tolerance and at least 60% region visibility. One sample can contribute
to at most one region. No threshold, mapping or model was adjusted after results.

Each recording used a fixed 30-second window and was paused before explicit
review. Task aggregates were reset between conditions while retaining the same
camera session/map; no second six-point setup was needed. A private driver syntax
error prevented the first B launch before any capture began. It was corrected
and the actual start announced; no prediction or scoring parameter changed.

## Participant-confirmed conditions and results

| Record | Actual participant report | Duration | Accepted / submitted samples | Measured exposure per region | Dwell left / middle / right | Original statuses |
| --- | --- | ---: | ---: | ---: | --- | --- |
| A | Left and right reviewed; middle deliberately skipped; camera stationary | 30.057 s | 51 / 52 | 9.3 s | 0 / 0 / 0 ms | limited / limited / limited |
| B | Only left and right reviewed; middle not reviewed | 30.056 s | 34 / 65 | 6.3 s | 0 / 0 / 0 ms | limited / limited / limited |

B was intended to cover all three regions. The participant explicitly reported
not completing that instruction and then clarified that only left/right were
reviewed. B is therefore another left/right-only observation, **not** an
all-reviewed control. Camera/posture stability was not separately reconfirmed
for B. No score for successful full coverage is available.

Exposure is usable-measurement time while the region was visible, not attention
or elapsed task time. Both explicit reviews produced three optional gaze
suggestions. The left/right suggestions were unnecessary relative to the user's
report in each record. The middle suggestion alone is not evidence of useful
discrimination because all three regions received the same result. These are
correlated observations from one person and one setup, not population error rates.

## Diagnostic information

The face pipeline processed about 9.12 and 9.13 frames/s in A and B. Driver
canvas-readout-to-result median/p90 was 45/49 ms and 44/48 ms, respectively;
physical camera exposure latency is not measured. Face/eye flags do not establish
region accuracy. B had 31 rejected submissions labeled `unusable-frame` by the
aggregate bridge; that generic label does not distinguish eye rejection from
projection/freshness failure and must not be called 31 failed eye detections.

B-only bounded diagnostics observed **35 valid outbound coordinates**, including
a boundary submission beyond the 34 accepted records. None entered any content
region, even with the declared tolerance; **all 35 were below the content regions**.
Their aggregate y range was **528.53–1298.75 CSS px**. No per-frame coordinates
were retained. This directly explains the absence of region dwell for those
outbound samples. It suggests a mapping/geometry or model-transfer problem but
does not identify its cause or justify subtracting a fitted constant offset.

Of 34 intervals between these submissions, 13 exceeded 600 ms; the largest was
1,640 ms. Serial context/form/geometry reads reduce the effective accumulation
rate relative to the model's frame rate. This also reduces measured exposure;
it cannot by itself explain why every diagnosed coordinate was off-content.

Each condition made **zero additional LLM calls during recording**. Starting the
two task contexts used one guidance call each. Model-call-free review should not
be confused with model-call-free task setup.

## Required-empty control

After the gaze records, the driver cleared only the invented project-name field.
The supported page checker returned `required_empty` for 项目名称 with the camera
still active but gaze paused, and again with the camera stopped. Both results
matched, added no LLM calls and did not mark task completion. This verifies the
page-check independence; it is not a gaze success.

## Consequences and next check

- Retain the original zero dwell, limited statuses and extra suggestions above.
  Do not retroactively rescore this run as a success after software changes.
- Avoid gaze-only review suggestions when no content region has a sustained
  recorded hit. Such a safeguard is an anti-nuisance fallback, not proof that
  mapping works. Preserve measured heat and the ordinary page checker.
- Audit model output → affine map → viewport CSS mapping and setup/runtime
  geometry. The broad y range does not establish a fixed correctable offset.
- Measure and reduce repeated serial browser reads while preserving fresh
  document/layout binding. Do not treat worker latency as full ingestion latency.
- The next human control should finish when the participant confirms completion,
  subject to a safety timeout, rather than assuming a 30-second cutoff means all
  content was reviewed. No additional human run was requested here.

## Post-test safeguard — desktop 0.16.1

After preserving the above results, a separate anti-nuisance patch was installed:
gaze-only suggestions require at least one region with sustained recorded dwell
(the existing `covered` status). If no region has it, the heatmap legend says
“区域记录不足” and optional gaze suggestions are suppressed. Actual field problems
and documentary review candidates remain available.

The patch does **not** alter the measured ledger, region thresholds, model,
affine map or color intensity. For example, 500 ms of recorded dwell still shows
its original intensity even though it is below the 750 ms threshold. It cannot
detect a shifted map that wrongly hits another region, and does not establish
human accuracy or turn the historical results above into passes.

The three new regressions cover all-off-content records without nuisance advice,
retained nonzero subthreshold heat and ordinary field/guide problems, and valid
left/right coverage still supporting a middle-section review suggestion.
All **127 companion tests** and affected Chromium DOM/overlay checks passed.
Desktop package: **0.16.1**, protocol **9**, host
`host-runtime-f7a13487a1ab.mjs`. No new human run was used to claim this patch fixed
the mapping.

## Retention and cleanup

Private setup/record/condition/control summaries, source hashes and cleanup data
remain under the desktop runtime's `attention-live-20261104/` directory, outside
Git. No raw camera video, audio, facial landmarks or per-frame gaze trace was saved.
The camera is stopped, invented task cleared, owned test browser/server closed,
original browser configuration and paused/automatic preferences restored. The
normal signed-in Chrome was not used. No source/document commit or push occurred.
