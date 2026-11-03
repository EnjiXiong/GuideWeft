# Paired human calibration diagnostic — 3 November 2026

## Outcome

One complete human acquisition tested the [frozen revised protocol](VISION_DIAGNOSTICS.md). **All three diagnostic variants failed.** The predeclared default was not changed and gaze assistance was never enabled. The camera stopped automatically after the report was captured.

The user confirmed that all targets were visible and followed, and that the camera did not move. This supports treating the episode as a valid development observation. It remains one user, one setup and one acquisition, not three independent trials or a formal accuracy comparison. No new camera images, video, eye patches or per-frame gaze coordinates were saved.

## Procedure

- Desktop SAGE 0.15.0, pinned WebEyeTrack revision `75fbd2f5f784f2eb3a39675a8dcbf1b01c697f1c`; unchanged neural weights and Kalman parameters. The installed sampler, QR solver, error-radius guards and fresh held-out target set were unchanged from the preceding camera-free diagnosis.
- An empty dedicated Chrome profile opened an invented form through SAGE's model-free browser carrier. No task guidance was requested. The new local connection required Chrome camera permission; the user explicitly allowed it and confirmed a normal preview.
- The 640 × 480 input supplied 90/90 usable preflight frames. The run then reset counters and presented nine calibration plus five new held-out targets in a 2494 × 1321 CSS-pixel viewport.
- The run took **38.118 seconds** and processed **337/337 usable frames**. Usability denotes detected face/open eyes and finite, unclipped filtered predictions; it does not establish accurate gaze direction.
- Each revised target selected eight frames spanning 761–773 ms. Recorded collection waits were 2.129–2.398 seconds per target, excluding some browser transport overhead. Acquisition and rejection accounting were retained for all 14 targets.
- Near-completion processing throughput was 8.84 frames/s. Capture-to-worker-result median latency was 34 ms and empirical p90 39 ms over 339 frames; this window extends slightly past the exact calibration interval. It excludes AOI mapping, reminders and user response time.

## Paired results

The acceptance limit was **338.7 CSS px**, or 12% of the viewport diagonal. The compatibility field named `p90ErrorCssPx` contains the conservative engineering radius defined in the prior diagnostic: the larger of worst target-median error and worst within-target empirical frame p90. With eight selected validation frames per target, the latter is the largest individual-frame error across the five held-out targets. It is not a population percentile or a calibrated confidence bound.

| Variant | Median target error | Maximum target-median error | Conservative radius | Training RMS residual | Normalized design condition | Result |
|---|---:|---:|---:|---:|---:|---|
| Early filtered window: 650 ms / ≥4 frames | 533.5 px | 986.0 px | 1,018.3 px | 737.3 px | 1.782 | Failed |
| **Predeclared default:** settled filtered window | 473.7 px | 740.7 px | 770.1 px | 738.0 px | 1.168 | Failed |
| Settled unfiltered window, diagnostic only | 439.7 px | 817.5 px | 942.6 px | 753.9 px | 1.120 | Failed |

Maximum within-calibration target spread after mapping was 387.2, 437.5 and 364.0 CSS px respectively, so all three also failed the dispersion guard. All variants use the same QR solver and error definition. The settled filtered/unfiltered branches share the exact selected frames. The early-window branch comes from the same longer target dwell and is not an exact replay of the historical shorter protocol.

## Interpretation and limits

The settled filtered default reduced the conservative radius relative to the early-window observation within this episode, but the remaining error was more than twice the acceptance limit. Removing the filter reduced median error while increasing the conservative radius relative to the default. **This run does not support removing the filter as a sufficient fix.**

The normalized design conditions were small, so numerical ill-conditioning was not observed in these fits. Large training residuals remained even in the unfiltered branch. The data therefore point beyond a solver-stability problem, but do not identify a single cause: prediction/target timing, preprocessing and coordinate conventions, non-affine behavior, model generalization and optical/setup effects remain candidates. Valid eye frames do not rule out eyeglass reflections or poor gaze features. No blame is assigned to the user's tracking.

The previous human results used a different validation set and a median-only uncertainty metric. Do not pool these runs or interpret the numerical differences as a controlled before/after effect. No live AOI accuracy, omission-reminder benefit or efficiency gain has been established.

## State and next step

The camera is off, gaze assistance remains disabled, the dedicated test browser/server have been closed, and original browser configuration and prior idle preferences were restored. The runtime carrier was reset so it does not retain the closed test-browser connection. The normal task HUD was not redesigned.

Before another human run, inspect the model input/preprocessing and prediction-to-target timing/coordinate contract, using deterministic fixtures or other non-camera checks where possible. Any further algorithm change needs a newly declared evaluation plan; do not choose a passing branch after seeing this episode, relax the gate or ask for repeated calibration without a specific diagnostic purpose. Stable local-origin handling is also a product-friction follow-up because reconnecting this test required another browser camera permission.

Private connection capabilities, profile permissions, full numerical summaries and source hashes remain outside Git. This report contains aggregate results only. Code is unchanged by the live run; documentation is saved on the desktop and has not been committed or pushed.
