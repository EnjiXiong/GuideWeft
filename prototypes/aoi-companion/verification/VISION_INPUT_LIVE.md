# Human gaze check after input-contract corrections — 3 November 2026

**Outcome: valid development run, failed localization gate.** The participant
confirmed that the green dots were visible, were followed, and that the camera
did not move during this run. All 9 calibration and 5 held-out targets completed.
The installed point-gated gaze path was not enabled; the camera stopped automatically afterward.

**Scope correction after the user's clarification:** this test evaluated the old
point-localization gate, not the proposed retrospective attention heatmap plus
form-completion review. Heatmap utility remains unmeasured. See the
[updated acceptance decision](../../../docs/decisions/2026-11-03-attention-heatmap.md).

This follows the [software input audit](VISION_INPUT_AUDIT.md) and the
[previous paired development run](VISION_PAIRED_LIVE.md). The input audit's
synthetic Python/browser parity remains verified, but this human run does not
show improved held-out localization. Earlier failed/aborted records are retained.

## Frozen setup

- Desktop SAGE 0.15.0 / bridge protocol 9; host
  `host-runtime-7c6fd53243ca.mjs`; preprocessing
  `python-parity-v1-2026-11-03`.
- Pinned WebEyeTrack revision
  `75fbd2f5f784f2eb3a39675a8dcbf1b01c697f1c`; unchanged pretrained weights.
  Personalization remains a fitted output affine map, without neural adaptation.
- Real webcam 640 × 480; work viewport **2494 × 1321 CSS pixels**. Test Chrome
  used the existing dedicated empty profile and a local synthetic form. The
  normal signed-in Chrome was not controlled. No LLM guidance was requested.
- Original 9-fit / 5-held-out target sequence and
  `held-out-v2-frozen-2026-11-03` validation set. Stable-sampling policy unchanged:
  1,200 ms settling, at least 8 distinct recent frames, at least 650 ms span,
  250 ms maximum gap, 300 ms latest-sample age and 10 s per-target timeout.
- Targets used paint-opportunity acknowledgement and explicit viewport CSS
  pixels. The participant's confirmation concerns this run; matching physical
  pose, lighting and camera placement across earlier runs was not established.

## Acquisition and timing

The target procedure lasted **37.813 s**. The application counted **344 / 344**
usable calibration-period frames after frame-pairing/freshness acceptance. Each
of the 14 targets contributed 8 selected frames, spanning **763–776 ms**. These
112 selected frames are correlated within targets, not 112 independent trials.
There was no target timeout or missing target.

The independent private driver observed 348 result messages around the procedure,
including boundary messages beyond the application's exact counting interval:
**9.11 processed frames/s**, canvas-readout-to-result median **45 ms**, p90
**50 ms**. The app's whole-camera-session ledger includes earlier warm-up time:
704 paired results, 0 mismatches, 1 rejected stale result, 0 wall-clock
discontinuities; median **45.5 ms**, p90 **53 ms**, 703 latency samples. The one
stale result cannot be assigned to a particular phase from these aggregates.

Neither interval measures physical camera exposure-to-result latency. Source
exposure time remains unknown. Eye-detection/usable-frame flags establish input
availability, not accuracy, reading, comprehension or emotion.

## Localization results

The unchanged provisional gate is **338.67 CSS px** (12% of the viewport diagonal).
The conservative radius is the maximum of the worst target-median error and the
worst within-target frame p90. With eight selected frames per held-out target,
that empirical frame p90 selects the largest error in that small target sample;
it is not a population p90. The compatibility JSON field is `p90ErrorCssPx`.

| Prespecified diagnostic | Median target error (CSS px) | Worst target-median error (CSS px) | Conservative radius (CSS px) | Training RMS (CSS px) | Pass |
| --- | ---: | ---: | ---: | ---: | --- |
| Legacy filtered, 650 ms / 4 frames | 481.3 | 928.8 | 1173.1 | 574.1 | No |
| Settled filtered v2 — default | 498.0 | 1467.6 | 1593.3 | 522.7 | No |
| Settled unfiltered v2 — diagnostic only | 446.8 | 1421.8 | 1506.9 | 509.4 | No |

Default affine condition number: **1.152**, consistent with a numerically
well-conditioned fit. Maximum mapped training-target sample spread was **408.4
CSS px**, also above the gate. Removing the temporal filter also
failed to produce a pass. All three branches share one capture
session; they are not independent replications. No best branch was selected,
no gate was relaxed and no model weights were updated after seeing these results.

## Comparison with the prior run

| Default settled-filtered measurement | Prior paired run | Corrected-input run |
| --- | ---: | ---: |
| Calibration-period usable frames | 337 / 337 | 344 / 344 |
| Duration (s) | 38.118 | 37.813 |
| Median held-out target error (CSS px) | 473.7 | 498.0 |
| Conservative radius (CSS px) | 770.1 | 1593.3 |
| Training RMS (CSS px) | 738.0 | 522.7 |
| Affine condition number | 1.168 | 1.152 |
| Procedure readout latency median / p90 (ms) | 34 / 39 | 45 / 50 |

Training residual improved, while held-out point error did not. Training fit,
face detection and synthetic parity do not establish point-localization accuracy
or the usefulness of a separate aggregate-coverage application. This is one participant's sequential development check, with no
randomization or controlled across-run physical setup; it does not establish
that the input correction causally worsens population accuracy.

## Interpretation and next work

The confirmed input discrepancies were real software issues, but correcting
them was insufficient to pass the provisional point-localization gate in this run. Missing/invalid eye
samples and poor affine numerical conditioning do not explain the observed
failure by themselves. Disabling the filter also did not pass the gate. Physical
capture-time alignment, model/weight provenance and generalization, personal
adaptation, and camera/head/lighting effects are not isolated by this test.

Do not request another unchanged dot run merely to seek a pass. The user's
clarified priority is now aggregate content-region attention coverage combined
with actual form evidence. Implement and evaluate that use case directly; its
acceptance must include deliberately skipped regions and reminder burden, not
just a point-error threshold. Preserve this historical diagnostic without
relabeling it as a pass or automatically disabling all aggregate applications.

Pretrained-weight/output verification and a personal-adaptation comparison remain
conditional diagnostics if region-level performance is insufficient. WebEyeTrack's
full published method includes personal network adaptation; SAGE's current frozen
model plus affine fit is a different method. This is a fidelity gap, not a proven
cause, guaranteed remedy or prerequisite for the heatmap use case.

Camera-free page/omission checks, speech/text and pointer fallback remain
available. The broader gaze and task-efficiency requirements stay open.

## Retention and cleanup

The private numerical record, condition confirmation, source hashes and cleanup
record are under the desktop's ignored
`runtime/dsh-home/vision-input-live-20261103/` directory. Private result SHA-256:
`a27e0b990304e86ab6522418a2848037f9f4085f3bdbb8af0e8d2cfcbe2e9133`.
No raw face video, face landmarks, per-frame gaze trace or audio was saved by this
test. No API key, bridge capability or private browser data belongs in Git.

The owned test browser/server are closed; original browser connection settings
and the prior paused/automatic preferences are restored. Camera is off and input
source is pointer. No code or document commit/push was performed in this run.
