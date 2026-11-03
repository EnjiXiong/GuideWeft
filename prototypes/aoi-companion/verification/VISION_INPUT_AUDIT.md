# Vision input, timing and coordinate audit — 3 November 2026

**Result:** confirmed and corrected browser/Python preprocessing discrepancies;
verified frame/result pairing and target rendering acknowledgement without using
a physical camera. This is a software-parity result, not a successful human gaze
calibration. The previous failed human runs remain valid historical evidence.

Desktop checkout: `sage/prototypes/vision-lab` and `sage/prototypes/aoi-companion`.
Installed development version: **0.15.0 / protocol 9**, host generation
`host-runtime-7c6fd53243ca.mjs`, preprocessing `python-parity-v1-2026-11-03`.
No model weights, affine acceptance threshold, target set, main HUD or speech
interaction were changed in this audit. Source and documents remain uncommitted.

## Research and implementation comparison

The requested [sci-brain survey](../../../.knowledge/NOTES.md) retained all three
themes: input/coordinate conventions, personal adaptation, and timing/validation
boundaries. It contains 18 deduplicated, metadata-verified references, BibTeX,
source records and an index. arXiv and Crossref supplied authoritative metadata;
Semantic Scholar returned a rate limit. Crossref search candidates were accepted
only after exact DOI matching; similarly titled preprints were not substituted
for the selected journal papers.

The useful engineering comparison is:

| Method/source | What it contributes | Consequence for SAGE |
| --- | --- | --- |
| [Pinned WebEyeTrack Python/JS](https://github.com/RedForestAI/WebEyeTrack/tree/75fbd2f5f784f2eb3a39675a8dcbf1b01c697f1c) | Actual input, crop, head-vector and face-origin functions; training crop code | Differential fixtures and checked adapter corrections. |
| [MediaPipe 0.10.18](https://github.com/google-ai-edge/mediapipe/blob/v0.10.18/mediapipe/framework/formats/matrix_data.proto) | Column-major matrix serialization; the JS converter forwards packed data | Decode column-major; test asymmetric rotation and translation. |
| [MPIIGaze normalization](https://doi.org/10.1145/3204493.3204548), [ETH-XGaze](https://github.com/xucong-zhang/ETH-XGaze), [GazeCapture](https://github.com/CSAILVision/GazeCapture) | Camera/image/label conventions and dataset differences | Keep RGB, camera units, screen coordinates and CSS pixels explicit. Do not swap another model's normalization into frozen weights. |
| [FAZE](https://github.com/NVlabs/few_shot_gaze), [WebEyeTrack paper](https://arxiv.org/abs/2508.19544), [WebGazer](https://github.com/brownhci/WebGazer) | Learned personalization and regression alternatives | SAGE's frozen model plus output affine fit is not the full WebEyeTrack adaptation method. Published accuracy cannot be inherited. |
| [Capture-clock study](https://arxiv.org/abs/2608.11566), [online validation](https://doi.org/10.1162/opmi_a_00171) | Timestamp provenance and task-dependent failure limits | Label readout latency honestly; preserve abstention and independently held-out validation. |

## Confirmed corrections

Checked build-time transformations leave all 13 pinned upstream files and model
weights byte-identical. Patches stop the build if expected source anchors change.

- Decode the MediaPipe face transform from **column-major** packed values. The
  old decoder transposed a nonidentity transform and changed head-vector signs.
- Preserve each landmark's `z`; the old JS path passed only `(x,y)` and replaced
  every depth with one constant before nose centering.
- Match the Python inverse-rotation, rotation-scale and integer projection
  conventions. Use normalized float coordinates for the cached face-width ratio,
  as the pinned Python tracker does, and retain floating pixel positions for the
  crop. This follows the reference contract rather than claiming a new physical
  camera model.
- Match the crop's float32 corner convention, OpenCV-style linear warp with zero
  border, truncated vertical crop limits and pixel-centre resize. RGB order and
  the 512 × 128 × 3 neural input remain unchanged; CSS preview mirroring never
  reaches model input. Minor integer interpolation rounding is bounded below.
- Compute eye aspect ratio in camera pixel coordinates, matching the Python
  tracker; normalized x/y have different physical scales on a nonsquare frame.
- Mark the intrinsics cache initialized. Stream/resolution changes still stop
  capture and require fresh preprocessing/calibration.

The pinned `ml-matrix` SVD homography was tested with identity/affine/projective
corners and **passed**. It was not replaced. Source differences that happen to
cancel in one special pose were tested with multiple asymmetric transforms.

## Deterministic reference results

Four procedural 478-point arrays, asymmetric transforms and RGB gradients/checkers
cover 640 × 480, 1280 × 720 and portrait 480 × 640 frames, with nonzero depth,
rotation, translation and a scaled transform. They contain no photographed face
or user landmarks. Expected values are produced by the pinned upstream Python
functions, with Git-blob verification before execution. Tests invoke the patched
browser tracker's actual `prepareInput`, not a duplicate of the new implementation.

| Discrepancy against Python reference | Previous adapter | Corrected adapter |
| --- | ---: | ---: |
| Eye-patch RGB mean absolute difference, uint8 levels (range across 4 cases) | 21.63–26.82 | 0.0627–0.0759 |
| Eye-patch maximum absolute difference, uint8 levels | 255 | 1 |
| Maximum head-vector component difference | 0.6564 | 2.8 × 10⁻¹⁷ |
| Maximum face-origin component difference, model centimetres | 2.8072 | 3.3 × 10⁻⁶ |
| Homography corner reprojection difference | < 1.7 × 10⁻¹⁰ | unchanged |

These are **implementation discrepancies on synthetic inputs**, not reductions
in human gaze error. Desktop reference environment: NumPy 2.2.6 and
opencv-python-headless 4.12.0.88 (OpenCV reports 4.12.0), isolated outside Git.
A preparation run with NumPy 2.4.1/OpenCV 4.13.0 produced identical RGB bytes and
face-origin differences below 10⁻¹⁴. The committed-candidate fixture metadata uses
the desktop environment. No TensorFlow training environment was installed.

An interleaved desktop Node 24 CPU microbenchmark used one procedural 640 × 480
case, 10 warm-ups and 60 measured repetitions per variant. Preprocessing median /
p90 was **5.76 / 6.00 ms** before and **13.96 / 14.67 ms** after correction. The
extra work principally comes from image interpolation. This excludes camera,
face detection, neural inference and UI transport, and does not establish live
end-to-end latency or a population-level performance claim.

## Timing and coordinates

Every submitted frame now carries a monotonic sequence, main-thread readout time,
media position and video-frame counter. The worker echoes the same record.
Results with a mismatched/duplicate frame, stale delay or wall-clock discontinuity
cannot enter target samples as fresh observations. Exported summaries contain
bounded timing aggregates, not raw per-frame gaze or images.

The measured interval is explicitly **canvas-readout-to-result**. Its statistics
cover the camera session since Start, including frames outside target intervals.
The earlier 34 ms median / 39 ms p90 was also a canvas-readout measurement;
physical camera exposure time was never measured. Adding `requestVideoFrameCallback`
source timestamps would require exact frame-copy pairing and foreground/background
validation; no unsupported exposure timestamp was invented in this change.

A target acknowledgement now waits for two animation-frame opportunities, checks
ownership, focus, visibility and the actual CSS centre, and fails on a bounded
rendering timeout. The stable sampling interval starts after that acknowledgement
returns. This is a browser paint opportunity, not a photometric display measurement.
A scrolled DPR=2 regression exposed a further mismatch: percentage-based fixed
positioning used the scrollbar-reduced containing width, while calibration used
`innerWidth`. Targets now use explicit CSS pixels computed from the calibrated
viewport, in both the work page and provider lab. Off-centre fixtures cover this. Camera pose
changes remain unobservable from window geometry alone.

## Verification and reproducibility

- 41 distinct vision unit tests passed across the suite and affected reruns;
  12 companion vision/bridge tests and 8 affected browser/carrier tests passed.
- Python parity covers four full crops, head vectors and origins. A separate
  eye-state test crosses the threshold only after correct pixel-aspect handling.
- Installed isolated Chromium smoke loads real local models on WebGL; checks
  model-only loading, missing-camera fallback, synthetic media release, geometry
  invalidation, cancellation, blank-frame abstention, target ownership/paint,
  scrolled DPR=2 geometry and rendering-timeout abstention. Physical devices and
  the user's signed-in Chrome are not used by this test.
- Upstream integrity verified: 13 files, 4,567,338 bytes, unchanged.

From `prototypes/vision-lab`, use Node 24:

```sh
node --test test/*.test.mjs
node scripts/build.mjs --integrated
SAGE_TEST_CHROMIUM=/usr/bin/google-chrome node scripts/browser-smoke.mjs ../aoi-companion/.runtime/bridge.json
```

The normal tests use checked-in procedural fixtures and need no Python or camera.
To regenerate fixtures, obtain the four Python files listed in
`test/fixtures/preprocessing/python-reference-lock.json` from the pinned upstream
revision, keep them in a private working directory, and run:

```sh
python scripts/generate-preprocessing-reference.py /path/to/pinned-python test/fixtures/preprocessing test/fixtures/preprocessing/python-reference-lock.json
```

The generator requires NumPy/OpenCV, verifies the pinned Git blobs, and exports
only procedural data. Detailed commands, before/after numerical results and
temporary environment remain in the desktop's ignored private runtime audit
directory. No API key, bridge capability, raw human face, audio or user task record
was added to the repository. No Git commit or push was performed.

## Next human check

Software evidence now justifies a new fixed-camera development run. Preserve the
existing 9-fit + 5-held-out target protocol, settling policy, all failed/aborted
attempts and the conservative uncertainty gate. Record this preprocessing revision
and the readout-clock basis. Do not silently reuse earlier affine parameters or
enable gaze solely because model loading succeeds.

Accuracy, calibration burden, background throughput and incremental task benefit
remain unverified. Neural personalization is a separate later comparison, not an
assumed cure. Camera-free omission checks, speech/text and pointer fallback remain
usable while gaze stays off. The user should confirm readiness before the next
camera/green-dot run.


## Follow-up result — 3 November 2026

The [fresh human development check](VISION_INPUT_LIVE.md) has now completed with
participant-confirmed target following and a stationary camera. All 14 targets
finished, but every prespecified branch failed. Default held-out median error was
498.0 CSS px and the conservative radius 1593.3 CSS px, above the unchanged
338.7 CSS px gate. Input parity has not translated into demonstrated live accuracy.
Keep gaze disabled and investigate model/output provenance and personal adaptation
before another unchanged human dot run.
