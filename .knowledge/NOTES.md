# SAGE webcam gaze: implementation evidence and evaluation boundaries

Built on 2026-11-03 using `sci-brain:survey`; the user selected methods, lineage,
failures and benchmarks, and retained all three themes below. This knowledge base
supports an engineering diagnosis, not a claim of a new gaze-estimation method.
The 18 references were deduplicated by arXiv ID, DOI and title. Metadata came from
arXiv export and exact-DOI-matched Crossref records. Semantic Scholar was queried
but rate-limited; no missing bibliographic fields were filled from memory.
The years for Saxena and Van der Cruyssen follow Crossref's 2023 online publication
dates; their journal volumes appeared in 2024. Raw provider records are retained.

## Field landscape

### 1. Inputs, geometry and coordinate conventions

The model-based normalization lineage runs from synthesis and canonical geometry
[@sugano_2014_learning], through MPIIGaze and full-face representations
[@zhang_2015_appearance; @zhang_2016_it], to explicit normalization analysis
[@zhang_2018_revisiting] and wide head-pose benchmarks [@zhang_2020_eth].
These studies motivate testing the exact image warp, camera geometry and label
conventions expected by fixed weights. Their formulas are not interchangeable
preprocessing replacements for a pretrained model.

GazeCapture [@krafka_2016_eye] exposes a useful distinction between screen-pixel
labels and camera-relative physical coordinates. Its mobile data do not directly
establish desktop CSS-pixel accuracy. L2CS-Net [@abdelrahman_2022_l] predicts gaze
direction; using it for a webpage still requires a screen mapping and calibration.
PARKS-Gaze [@d_2023_towards] broadens appearance/head-pose conditions and is a
potential later robustness benchmark, not a substitute for source-level tests.

Implementation references inspected:

| Reference | Relevant implementation | SAGE decision |
| --- | --- | --- |
| [WebEyeTrack pinned Python](https://github.com/RedForestAI/WebEyeTrack/tree/75fbd2f5f784f2eb3a39675a8dcbf1b01c697f1c/python) | `model_based.py`, `utilities.py`, tracker and training preprocessing | Use procedural fixtures from these functions to check the browser adapter. |
| [MediaPipe 0.10.18 matrix contract](https://github.com/google-ai-edge/mediapipe/blob/v0.10.18/mediapipe/framework/formats/matrix_data.proto) | Packed matrices are column-major; the JS face-landmarker forwards packed values. | Correct matrix decoding; test a nonidentity rotation with translation. |
| [ETH-XGaze normalization example](https://github.com/xucong-zhang/ETH-XGaze/blob/master/normalization_example.py) | Explicit image/geometry normalization | Compare conventions; do not transplant another model's transform. |
| [GazeCapture data](https://github.com/CSAILVision/GazeCapture) | Screen vs camera coordinates, subject eye naming, target timing | Keep CSS viewport, device pixels and camera units separate. |

### 2. Personal calibration and adaptation

WebEyeTrack [@davalos_2025_webeyetrack] combines a representation with personal
gaze-network adaptation. FAZE [@park_2019_few] and on-device personalization
[@he_2019_device] offer alternative adaptation designs. Their learned adaptation
is different from SAGE's current affine fit of a frozen model's two outputs.
SAGE therefore cannot inherit their reported accuracy. Input-parity corrections
come first; neural adaptation remains a separate experimental arm.

The [official FAZE implementation](https://github.com/NVlabs/few_shot_gaze) exposes
camera calibration, preprocessing and fine-tuning. The [official WebGazer
implementation](https://github.com/brownhci/WebGazer), associated with the
[IJCAI 2016 paper](https://ijcai.org/proceedings/2016/540), offers a regression-based
browser comparator. Neither should silently replace a failed SAGE session or
select a winner using the same held-out targets used for acceptance.

### 3. Timing, independent validation and failure boundaries

Saxena et al. [@saxena_2023_deep] provide tasks and data for fixation, regions,
pursuit and blinking; their offline video processing is distinct from live browser
latency. Their earlier calibration study [@saxena_2022_towards] is relevant to
calibration burden. Direct comparisons [@slim_2024_webcams] and replication work
[@cruyssen_2023_validation] show that recoverable effects depend on task scale and
precision requirements. Text-rationale work [@brandl_2024_evaluating] provides a
particularly relevant warning against treating webcam gaze as fine text attention.

The capture-clock methodology [@chen_2026_measuring] separates source-frame time,
inference and result emission. Its small empirical sample does not establish a
universal latency/accuracy ranking. SAGE now explicitly labels its measured clock
as canvas-readout-to-result; physical exposure time is still unavailable. The
[browser video-frame API](https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback)
is a future route to source-time metadata, subject to hidden-tab and exact-copy
pairing validation. No capture timestamp is fabricated when metadata is absent.

The 2026 WebGazer evaluation [@psarra_2026_systematic] varies point configurations
and target duration. Those results motivate reporting conditions and exclusions,
not copying a numerical threshold into SAGE. The current SAGE gate is an explicitly
provisional engineering gate, not a literature-validated guarantee.

## Key open problems

- Does the corrected input contract improve this user's independently held-out
  gaze accuracy? Synthetic parity cannot answer this; a new human run is needed.
- Can a frozen model plus affine correction support broad task-relevant regions,
  or is personal gaze-network adaptation required? Compare fixed-weight output,
  affine calibration and neural adaptation under a frozen protocol with equal
  support/query data and separate calibration/inference costs.
- Can source-frame timestamps be paired reliably when the provider window is in
  the background? Keep readout latency separate from exposure-to-result latency.
- How large must an AOI be relative to validated uncertainty, and when should the
  agent abstain? Eye detection alone is not evidence of accurate gaze, reading,
  comprehension, emotion, or task omission.
- Do camera relocation, glasses, lighting and head movement cause additional
  failures after input parity is restored? The existing recordings cannot isolate
  those causes, and no raw human frames were retained for replay.

## Key bottlenecks

- Confirmed adapter discrepancies: row-major matrix decoding, dropped landmark
  depth, pixel rounding, eye-image interpolation/resize conventions, face-width
  units and rotation/projection details. Controlled Python/browser comparisons
  now cover these paths. The unchanged SVD implementation passes corner tests.
- Missing neural personalization is a method-fidelity difference, not a proven
  explanation of the previous failed human calibrations.
- Eye/face validity and a well-conditioned affine solver do not certify useful
  model features or correct target labels. Retain training residual, held-out
  error, within-target dispersion, invalid frames and all failed/aborted runs.
- Efficient assistance remains the product objective. Camera-free omission checks
  stay available. Gaze only prioritizes unresolved candidates after independent
  validation; it does not authorize submission or add mandatory UI steps.

See `prototypes/aoi-companion/verification/VISION_INPUT_AUDIT.md` for the executed
software comparisons, exact changes and remaining retest boundary.


### Development follow-up — 3 November 2026

The corrected-input human run completed all 9 fitting and 5 held-out targets; the
participant confirmed following and no camera movement. Default median error was
498.0 CSS px and conservative radius 1593.3 CSS px (gate 338.7); the raw-output
branch also failed. This one sequential development run did not show improved
held-out accuracy. It is not a controlled causal comparison of preprocessing.
The synthetic parity result remains valid, while useful gaze and the value of
personal neural adaptation remain unresolved. See the
[retained live result](../prototypes/aoi-companion/verification/VISION_INPUT_LIVE.md).
