# Camera-free calibration diagnosis — 3 November 2026

## Outcome and boundary

The identified sampling, numerical-fitting, uncertainty and lifecycle defects have been corrected and installed in the desktop's unpublished SAGE 0.15.0 increment. **Human gaze accuracy remains unqualified.** The camera stayed off throughout this increment; browser checks used an empty headless profile and synthetic media. The failed [earlier live pilot](VISION_LIVE.md) has not been rescored, and its cause is not established.

The next useful step is one paired human calibration, with the revised policy and evaluation targets frozen below. It is a development diagnostic, not a completed accuracy experiment or evidence of task-efficiency improvement. Gaze remains optional; ordinary page-state checks are independent.

The subsequent [paired human run](VISION_PAIRED_LIVE.md) completed all 14 targets in 38.118 seconds; all three variants failed. The frozen protocol and synthetic evidence below remain unchanged.

## Findings and changes

1. **The previous `raw` history was already filtered and clipped.** A checked build-time patch now exposes separate pre-filter and pre-clipping predictions alongside the original clipped output. The 13 pinned upstream files, neural weights, preprocessing and Kalman parameters remain unchanged. The stages stay in provider memory; the report exports only bounded numerical aggregates, not camera frames, landmarks, fitted matrices or per-frame coordinates. Invalid samples distinguish no face, closed eyes, nonfinite output and clipped predictions.
2. **Four old samples could satisfy collection without a current continuous fixation.** The new sampler requires recent, distinct samples with a minimum time span. Invalid frames and long gaps break continuity. A separate early-window observation retains the old 650 ms/four-frame/upper-median convention for comparison. It shares the longer target dwell and current solver; it is not an exact replay of the old end-to-end protocol.
3. **Uncentered normal equations could be numerically unreliable and did not expose near-collinearity.** Fitting now uses centered/scaled, reorthogonalized QR, reports normalized design conditioning and training residuals, and rejects a normalized condition number above 1,000. Tests recover coupled/inverted axes in a 2494 × 1321 CSS viewport and small full-rank prediction ranges; they reject nearly collinear ranges. No device-pixel scaling or mirror-direction defect was reproduced in this path.
4. **Target medians understated uncertainty for individual-frame tracking.** The former validation could report essentially zero error while individual predictions jittered substantially. The revised engineering radius is the larger of the worst validation-target median error and the worst target's within-target empirical frame p90. With the usual eight frames per target, that frame p90 is the maximum. The numerical limit remains 12% of the viewport diagonal; the additional checks are stricter. Calibration-sample dispersion after mapping must also stay within that limit. These are provisional engineering guards, not calibrated coverage probabilities. The old target-median metric remains separately reported. The compatibility field `p90ErrorCssPx` and bridge `p90CssPx` now carry this conservative radius; they are not a population p90 estimate.
5. **Input geometry and asynchronous cancellation needed separate guards.** A changed camera stream or frame resolution now stops capture and invalidates calibration, even while work-page calibration is active. Moving the separate provider panel remains harmless to the work map. Stop prevents delayed context/enable callbacks from restarting work, and a failed pointer transition now leaves a recorded failure instead of a stuck calibration. Physical camera movement and posture drift remain undetected when stream/window geometry is unchanged; these require invalidation/revalidation by the user.

No main HUD controls were added. Existing numerical export exposes the new diagnostics. No action clicks, field edits, save/submit operations or LLM calls were involved.

## Frozen next-run protocol

- Default: `settled-filtered-v2`. Wait 1,200 ms after target acknowledgement, then require at least eight distinct usable frames spanning at least 650 ms. Samples must be within 1,200 ms of collection, adjacent usable samples at most 250 ms apart, and the latest sample at most 300 ms old. Faster streams may use more than eight frames to cover the span. Abort after 10 seconds at a target; do not count stale samples to obtain a pass.
- Keep the nine calibration points at normalized viewport coordinates 0.12, 0.50 and 0.88 along each axis. Five new validation points, in centered coordinates, are `[-.31,-.17]`, `[.22,-.29]`, `[-.19,.27]`, `[.33,.19]`, `[-.04,.11]`. They were chosen before any human run of the revised policy and differ from the earlier development validation set.
- Fit and validate three named diagnostic variants: early-window filtered, settled filtered, and settled unfiltered. The latter two use identical frames. All use the same QR implementation and conservative radius calculation. **Do not automatically select whichever variant passes.** The unfiltered branch is diagnostic only; enabling assistance still requires the predeclared default to qualify and an explicit Enable action.
- Record all target failures, frame rejection reasons, per-target dispersion, training residuals, design conditioning, elapsed setup time, and the separate median/error-radius measures. A good fit alone does not establish gaze accuracy.
- Expect roughly 40–60 seconds of user cooperation including browser transport; this is an estimate to verify. The numerical replay below takes 29.1 simulated seconds before browser/real-person overhead. Count the extra sampling cost and any retries in later efficiency comparisons.

## Numerical replay: mixed results retained

`node scripts/diagnose-calibration.mjs` feeds synthetic predictions through the actual unchanged pinned Kalman implementation. It assumes an ideal affine raw predictor, a 200 ms transition and 9.1 frames/s, optionally adding deterministic sinusoidal jitter. It performs no neural inference. An isolated step response overshoots by 13.8% at step six and 15.9% at step eight.

| Synthetic case | Diagnostic variant | Maximum target-median error | Conservative frame-aware radius |
|---|---|---:|---:|
| Ideal affine predictor | Early filtered window | 150.0 CSS px | 180.5 CSS px |
| Ideal affine predictor | Settled filtered window | 58.0 CSS px | 188.3 CSS px |
| Ideal affine predictor | Settled unfiltered window | < 0.001 CSS px | < 0.001 CSS px |
| Deterministic jitter | Early filtered window | 154.5 CSS px | 180.9 CSS px |
| Deterministic jitter | Settled filtered window | 61.1 CSS px | 194.5 CSS px |
| Deterministic jitter | Settled unfiltered window | 8.0 CSS px | 40.0 CSS px |

The longer window improves target-median error in these constructed cases **but slightly worsens the frame-aware radius**. It is not uniformly better. Near-zero unfiltered error is expected from the constructed ideal predictor and says nothing about the actual neural model's human accuracy. Low throughput (3 frames/s) aborts at 10 simulated seconds; source loss at the third point aborts after 14.1 simulated seconds. Both failures are retained. Simulated elapsed time is not measured processing latency.

The old live runs did not retain per-target raw samples, so these changes cannot be evaluated retrospectively on them. Eyeglass reflections, model generalization and camera/posture effects remain unresolved.

## Verification and reproduction

- 31 vision-component tests passed under desktop Node.js 24.22.1, including stale/duplicate/gapped sampling, paired-stage summaries, ill-conditioned mapping, individual-frame uncertainty, and cancellation.
- 12 existing companion vision/bridge tests passed, covering session validity, source priority, passive review and authenticated endpoints.
- The integrated build passed. All 13 upstream files matched the pinned Git blob hashes.
- The installed-provider headless smoke passed: actual WebGL model load with camera off, no-device handling, synthetic track release, camera-resolution invalidation, loading cancellation, Host Stop, no-face abstention, CSS target position, overlay ownership, editable-value exclusion and layout invalidation.

From `prototypes/vision-lab`, with the locked dependencies and upstream assets already installed:

```sh
npm test
node scripts/diagnose-calibration.mjs
npm run build:plugin
SAGE_TEST_CHROMIUM=/path/to/chromium node scripts/browser-smoke.mjs \
  /absolute/path/to/aoi-companion/.runtime/bridge.json
```

Use the installed bridge only while its vision provider is idle. The marker is private and must not be displayed or committed. Synthetic diagnostic output goes to ignored `artifacts/calibration-diagnostics.json`; private session logs stay outside Git. The camera is off, the source is pointer, no work-page calibration is active, and the user's prior paused state is preserved. Source and documents are saved on the desktop but not committed or pushed.
