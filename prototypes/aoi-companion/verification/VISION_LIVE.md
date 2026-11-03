# Live camera and gaze pilot — 3 November 2026

## Outcome

Camera capture and the local face/eye pipeline work on the Ubuntu desktop. **Gaze localization did not pass the existing provisional gate in any of the three fully recorded calibrations.** Gaze assistance remains disabled. The camera-free task checker does not depend on this result.

This is a single-user development pilot, not a controlled user study, an accuracy benchmark or evidence of task-efficiency improvement. The user reported following the first sequence, then a camera fall/repositioning; later the user confirmed stable placement and visible eyes, and subsequently tried another camera angle because of suspected spectacle reflections. Those setup changes are retained as separate conditions. The data do not establish reflections as the cause.

The subsequent [camera-free software diagnosis](VISION_DIAGNOSTICS.md) adds corrected sampling, conditioned fitting and conservative frame-level uncertainty. It does not change or rescore the live results below.

## Procedure and measurement boundary

- Desktop SAGE 0.15.0, protocol 9, pinned WebEyeTrack `75fbd2f5f784f2eb3a39675a8dcbf1b01c697f1c`, WebGL gaze inference and CPU face preprocessing. Model weights were not trained or changed.
- The system enumerated the PC CAMERA device. A direct 640 × 480 capture obtained 12 frames into a null sink. The browser then used video only after the user allowed camera access.
- A dedicated empty Chrome profile displayed an invented form. The original browser profile was not used for camera capture. Original SAGE attachment configuration and ordinary idle state were restored after testing.
- Nine fixed targets fit the existing affine mapping; five different targets validate it. The pre-existing acceptance rule is empirical p90 error ≤ 12% of the viewport diagonal. For 2494 × 1321 CSS px this is approximately **338.7 CSS px**. With only five validation targets, this implementation's empirical p90 is the largest error. It does not estimate a population p90 reliably.
- Sampling, target order, affine fitting and the acceptance threshold remained unchanged across the fully recorded attempts. Repeated validation targets make these development cases; a future formal comparison needs newly frozen evaluation targets.
- Frame usability means the pipeline reports an open gaze state, a detected face and finite unclipped normalized predictions. It is not proof of correct gaze direction. No emotion or understanding was inferred.
- Capture-to-worker-result latency and processed-frame rate were observed locally. They exclude later AOI mapping, reminder delivery and user response time. No live AOI accuracy is claimed because no calibration qualified for enabling assistance.

## All attempts retained

| Attempt | Setup | Fit / validation targets completed | Calibration time | Usable frames during calibration | Median validation error | Empirical p90 / max error | Result |
|---|---|---:|---:|---:|---:|---:|---|
| Initial sequence | Initial placement; the user later reported a camera fall/repositioning | 14 targets displayed; result not reliably recorded | Not scored | Not scored | Unavailable | Unavailable | Unscored; reporting defect, no pass claimed |
| A1 | Repositioned camera | 9 / 5 | 24.701 s | 225 / 225 | 246.0 CSS px | 347.9 CSS px | Failed gate |
| A2 | Requested same-setting repeat; acquisition failed | 0 / 0 | 10.876 s | 0 / 99 | Unavailable | Unavailable | Aborted at first target; not scored as localization error |
| A3 | User confirmed fixed camera and visible eyes; 19/19 recent usable frames before start | 9 / 5 | 24.688 s | 225 / 225 | 521.6 CSS px | 988.7 CSS px | Failed gate |
| B1 | User moved camera to a different angle; 19/19 recent usable frames before start | 9 / 5 | 24.647 s | 225 / 225 | 576.3 CSS px | 1016.5 CSS px | Failed gate |

Near completion of A1, A3 and B1, processed throughput was approximately 9.1 frames/s. Median capture-to-worker-result latency was 35, 33 and 35 ms respectively; empirical p90 was 41, 37 and 40 ms. These diagnostic windows extend slightly beyond the exact calibration interval. Uncontrolled preview/adjustment frames are not pooled into the table's usability figures or localization scores.

Moving the camera to the tested new angle did not produce a passing calibration. The three completed runs show that valid eye samples and low processing latency are insufficient to establish usable spatial localization. No gaze-based omission reminder was enabled, and no save/submit action was performed. The synthetic task's initial LLM guidance returned `MODEL_ERROR`; local camera/calibration operation continued independently. That pre-existing guidance error is not claimed fixed by this increment.

## Software fixes made during the pilot

The initial run exposed two reporting problems: work-page validation results were not available through the existing numerical export, and changes in the provider panel's geometry could clear shared samples or overwrite work-page status even though that panel was not the calibrated viewport.

The provider now preserves work-page samples when its own panel geometry changes. Actual work-page geometry checks remain in place. Successful and failed work calibrations both produce a bounded numerical summary containing target counts, elapsed time, viewport, median/max error, frame usability and failure reason. The existing Export action exposes that same report; Stop retains it. The normal task HUD has no additional controls. No raw frames, landmarks, per-frame coordinates or fitted matrices are included in the export.

Fourteen vision-component tests passed, including a new failure-report regression. The updated installed provider also passed its isolated browser smoke check: actual model loading, missing-camera handling, synthetic media release, loading cancellation, Host Stop, no-face abstention, editable-value exclusion, overlay ownership and layout invalidation. These software checks do not change the failed human localization result.

## Calibration validity and next experiment

A physical camera move invalidates the prior mapping. Current page/window guards cannot reliably detect such a move when browser geometry is unchanged. Stable placement within the same work-page session may reuse an accepted mapping; cross-session or moved-camera reuse is not validated. A product workflow should evaluate quick revalidation and setup reuse rather than assume repeated full calibration is free. Count all setup time, retries and failures when assessing efficiency.

Inspection found that the pinned upstream model applies a Kalman filter before exposing gaze predictions. An isolated numerical step test of that unchanged filter overshot its synthetic target by about 14–16% at steps 6–8. At the observed processing rate, this overlaps the current 650 ms settling period followed by four usable samples. **This is a hypothesis for a controlled follow-up, not an established explanation for the human errors.** Camera pose, sample variability, affine conditioning and model generalization remain unresolved.

Before more human retries:

1. Record per-target sample dispersion, affine conditioning and training residuals, with no camera images saved. Separate detector validity, prediction clipping, mapping error and source loss.
2. Compare paired raw/filtered predictions and predeclared settling/sample windows using the same frames. Retain the current policy as a baseline; do not relax the acceptance threshold to obtain a pass.
3. Freeze new validation targets before testing a changed policy. Count failed calibration episodes and abstention, then assess coarse AOI agreement on separate instructed targets before enabling any task reminder.
4. Measure camera/posture drift and quick revalidation cost. Keep gaze optional unless its incremental benefit over page checks is demonstrated.

Private capability endpoints, camera permissions, session state and numerical run logs remain outside Git. No camera video or face screenshots were saved. The camera is off and ordinary page review remains available. Source and documentation are not yet committed or pushed.
